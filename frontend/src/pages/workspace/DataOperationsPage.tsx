import React, { useEffect, useState } from 'react';
import {
  UploadCloud,
  AlertTriangle,
  Info,
  FileText,
  ShieldAlert,
  ArrowRight,
  ServerOff,
  CheckCircle,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { api } from '../../services/api';
import { fetchRuntimeConfig } from '../../services/config';
import { Spacecraft } from '../../types/models';
import './WorkspacePages.css';

export const DataOperationsPage: React.FC = () => {
  const [spacecraftList, setSpacecraftList] = useState<Spacecraft[]>([]);
  const [selectedSpacecraftId, setSelectedSpacecraftId] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [declaredFormat, setDeclaredFormat] = useState('auto');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [workerEnabled, setWorkerEnabled] = useState<boolean>(false);

  useEffect(() => {
    fetchRuntimeConfig().then((cfg) => {
      setWorkerEnabled(cfg.worker_enabled ?? false);
    });

    api.listSpacecraft().then((list) => {
      setSpacecraftList(list);
      if (list.length > 0) {
        setSelectedSpacecraftId(list[0].id);
      }
    }).catch((err) => {
      console.warn('Failed to load spacecraft list for imports:', err);
    });
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !selectedSpacecraftId) return;

    setUploadError(null);
    setIsUploading(true);

    try {
      await api.uploadHistoricalData(selectedSpacecraftId, file, declaredFormat);
    } catch (err: any) {
      // Catch real backend response (e.g. 503 Service Unavailable)
      setUploadError(
        err?.message ||
          'HTTP 503: Background worker processing is disabled on this tier. Orbital data imports cannot be queued.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <WorkspaceShell title="Data Operations &amp; File Ingestion">
      <div className="operations-page-content">
        {/* Transparent Render Free Tier Architecture Notice */}
        <div className="tier-limitation-banner mono" role="region" aria-label="Deployment Architecture Notice">
          <div className="tier-banner-icon" aria-hidden="true">
            <ServerOff size={28} />
          </div>
          <div className="tier-banner-body">
            <div className="tier-header-row">
              <span className="tier-title">BACKGROUND WORKER STATUS: OFFLINE</span>
              <Badge variant="unsupported">RENDER FREE TIER LIMITATION</Badge>
            </div>
            <p className="tier-text">
              The live deployment runs on a single Render Free web service with <code>WORKER_ENABLED=false</code>.
              Durable background workers and queue processing for batch historical imports are unavailable on this tier.
              Public orbital exploration, precomputed catalog telemetry, and physics forecasts operate independently with full functionality.
            </p>
          </div>
        </div>

        {/* Upload Interface */}
        <div className="operations-form-card">
          <div className="form-card-header">
            <span className="section-kicker mono">EPHEMERIS UPLOAD</span>
            <h3 className="font-editorial form-card-title">Upload Spacecraft Historical Data</h3>
            <p className="mono text-muted form-card-subtitle">
              Format: Standard Two-Line Element (TLE) epoch series or CSV state vectors (max 25 MB).
            </p>
          </div>

          {uploadError && (
            <div className="upload-error-card mono" role="alert">
              <div className="error-header-row">
                <AlertTriangle size={18} className="text-danger" />
                <strong className="text-danger">Backend Error: 503 Service Unavailable</strong>
              </div>
              <p className="error-body">{uploadError}</p>
              <div className="error-resolution text-muted">
                <strong>Why did this happen?</strong> The backend API enforces strict operational constraints. Because no background worker is provisioned on the Free tier, file ingestion is safely blocked rather than queuing unprocessed data or faking progress.
              </div>
            </div>
          )}

          <form onSubmit={handleUpload} className="operations-form mono">
            <div className="form-group">
              <label className="form-label">TARGET SPACECRAFT</label>
              {spacecraftList.length === 0 ? (
                <div className="no-spacecraft-notice text-muted">
                  No proprietary spacecraft registered. Register a spacecraft in the Spacecraft tab first.
                </div>
              ) : (
                <select
                  className="form-input"
                  value={selectedSpacecraftId}
                  onChange={(e) => setSelectedSpacecraftId(e.target.value)}
                  required
                >
                  {spacecraftList.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name} ({sc.regime || 'LEO'})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">EPHEMERIS DATA FORMAT</label>
              <select
                className="form-input"
                value={declaredFormat}
                onChange={(e) => setDeclaredFormat(e.target.value)}
              >
                <option value="auto">Auto-Detect (TLE or CSV)</option>
                <option value="tle">Two-Line Element Set (TLE 3-line or 2-line)</option>
                <option value="csv">CSV Orbital Elements (date, a_km, inc_deg, ecc)</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">HISTORICAL FILE</label>
              <input
                type="file"
                className="form-file-input"
                accept=".txt,.tle,.csv"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                required
              />
              {file && (
                <span className="file-info text-muted">
                  Selected: {file.name} ({(file.size / 1024).toFixed(1)} KB)
                </span>
              )}
            </div>

            <div className="form-actions-row">
              <Button
                variant="primary"
                size="md"
                type="submit"
                isLoading={isUploading}
                disabled={!file || !selectedSpacecraftId}
                icon={<UploadCloud size={16} />}
              >
                Submit Data Import
              </Button>
            </div>
          </form>
        </div>
      </div>
    </WorkspaceShell>
  );
};
