import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';
import { FleetItem } from '../types/models';

const STORAGE_KEY_WATCHLIST = 'sputnik_watchlist_ids';

interface FleetContextValue {
  watchlistIds: Set<string>;
  remoteFleet: FleetItem[];
  isLoading: boolean;
  isWatchlisted: (noradId: string | number) => boolean;
  toggleWatchlist: (noradId: string | number, name?: string) => Promise<void>;
  addToWatchlist: (noradId: string | number, name?: string) => Promise<void>;
  removeFromWatchlist: (noradId: string | number) => Promise<void>;
  count: number;
}

const FleetContext = createContext<FleetContextValue | undefined>(undefined);

export const FleetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [watchlistIds, setWatchlistIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_WATCHLIST);
      if (stored) {
        return new Set(JSON.parse(stored));
      }
    } catch {
      // fallback to initial seeded notable spacecraft
    }
    return new Set(['100330', '33056']);
  });
  const [remoteFleet, setRemoteFleet] = useState<FleetItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Sync with remote API when user is authenticated
  useEffect(() => {
    if (!user) {
      setRemoteFleet([]);
      return;
    }

    let isMounted = true;
    async function loadRemoteFleet() {
      setIsLoading(true);
      try {
        const items = await api.getFleet();
        if (isMounted) {
          setRemoteFleet(items);
          const remoteIds = new Set(
            items.map((item) => String(item.catalog_satellite_id || item.satellite?.norad_id || item.id))
          );
          setWatchlistIds((prev) => new Set([...Array.from(prev), ...Array.from(remoteIds)]));
        }
      } catch (err) {
        console.warn('Failed to load remote fleet, using local state:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadRemoteFleet();

    return () => {
      isMounted = false;
    };
  }, [user]);

  // Persist local watchlist
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WATCHLIST, JSON.stringify(Array.from(watchlistIds)));
    } catch (e) {
      console.warn('LocalStorage save notice:', e);
    }
  }, [watchlistIds]);

  const isWatchlisted = useCallback(
    (noradId: string | number) => {
      return watchlistIds.has(String(noradId));
    },
    [watchlistIds]
  );

  const addToWatchlist = useCallback(
    async (noradId: string | number, name?: string) => {
      const idStr = String(noradId);
      setWatchlistIds((prev) => new Set([...Array.from(prev), idStr]));

      if (user) {
        try {
          const numericId = parseInt(idStr, 10);
          await api.addToFleet({
            norad_id: !isNaN(numericId) ? numericId : undefined,
            notes: name ? `Tracked: ${name}` : undefined,
          });
          const updated = await api.getFleet();
          setRemoteFleet(updated);
        } catch (e) {
          console.warn('Remote fleet sync error:', e);
        }
      }
    },
    [user]
  );

  const removeFromWatchlist = useCallback(
    async (noradId: string | number) => {
      const idStr = String(noradId);
      setWatchlistIds((prev) => {
        const next = new Set(prev);
        next.delete(idStr);
        return next;
      });

      if (user) {
        try {
          const item = remoteFleet.find(
            (f) => String(f.catalog_satellite_id || f.satellite?.norad_id) === idStr
          );
          if (item) {
            await api.removeFromFleet(item.id);
            setRemoteFleet((prev) => prev.filter((f) => f.id !== item.id));
          }
        } catch (e) {
          console.warn('Remote fleet removal error:', e);
        }
      }
    },
    [user, remoteFleet]
  );

  const toggleWatchlist = useCallback(
    async (noradId: string | number, name?: string) => {
      if (isWatchlisted(noradId)) {
        await removeFromWatchlist(noradId);
      } else {
        await addToWatchlist(noradId, name);
      }
    },
    [isWatchlisted, addToWatchlist, removeFromWatchlist]
  );

  return (
    <FleetContext.Provider
      value={{
        watchlistIds,
        remoteFleet,
        isLoading,
        isWatchlisted,
        toggleWatchlist,
        addToWatchlist,
        removeFromWatchlist,
        count: watchlistIds.size,
      }}
    >
      {children}
    </FleetContext.Provider>
  );
};

export function useFleet(): FleetContextValue {
  const context = useContext(FleetContext);
  if (!context) {
    throw new Error('useFleet must be used within a FleetProvider');
  }
  return context;
}
