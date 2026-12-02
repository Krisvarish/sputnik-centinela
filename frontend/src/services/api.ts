import {
  CatalogSatelliteSummary,
  SatelliteDetail,
  CatalogStats,
  CatalogMeta,
  AnomalyEvent,
  TleValidationResult,
  FleetItem,
  Spacecraft,
  Organization,
  DataImport,
  UserProfile,
} from '../types/models';

class ApiClient {
  private token: string | null = null;

  public setToken(token: string | null) {
    this.token = token;
  }

  public getToken(): string | null {
    return this.token;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    if (this.token && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(endpoint, {
      ...options,
      headers,
    });

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status} ${response.statusText}`;
      try {
        const errorJson = await response.json();
        if (errorJson.detail) {
          errorMessage = typeof errorJson.detail === 'string'
            ? errorJson.detail
            : JSON.stringify(errorJson.detail);
        }
      } catch {
        // use default error message if body is not JSON
      }
      const err = new Error(errorMessage) as Error & { status: number };
      err.status = response.status;
      throw err;
    }

    if (response.status === 204) {
      return null as unknown as T;
    }

    return await response.json();
  }

  // Public catalog & stats

  async fetchStats(): Promise<CatalogStats> {
    try {
      return await this.request<CatalogStats>('/api/v1/catalog/stats');
    } catch {
      return await this.request<CatalogStats>('/api/stats');
    }
  }

  async fetchMeta(): Promise<CatalogMeta> {
    try {
      return await this.request<CatalogMeta>('/api/v1/catalog/meta');
    } catch {
      return await this.request<CatalogMeta>('/api/meta');
    }
  }

  async searchSatellites(
    params: {
      q?: string;
      regime?: string;
      has_events?: boolean;
      status?: string;
      limit?: number;
      offset?: number;
      sort_by?: string;
      sort_dir?: string;
    } = {},
    requestOptions?: { signal?: AbortSignal }
  ): Promise<CatalogSatelliteSummary[]> {
    const query = new URLSearchParams();
    if (params.q) query.append('q', params.q);
    if (params.regime && params.regime !== 'ALL') query.append('regime', params.regime);
    if (params.has_events !== undefined && params.has_events !== false) query.append('has_events', 'true');
    if (params.status) query.append('status', params.status);
    if (params.limit !== undefined) query.append('limit', String(params.limit));
    if (params.offset !== undefined) query.append('offset', String(params.offset));
    if (params.sort_by) query.append('sort_by', params.sort_by);
    if (params.sort_dir) query.append('sort_dir', params.sort_dir);

    const queryString = query.toString();
    const fetchOpts: RequestInit = requestOptions?.signal ? { signal: requestOptions.signal } : {};
    const v1Path = `/api/v1/catalog/satellites${queryString ? `?${queryString}` : ''}`;
    try {
      return await this.request<CatalogSatelliteSummary[]>(v1Path, fetchOpts);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw err;
      }
      const legacyPath = `/api/search${queryString ? `?${queryString}` : ''}`;
      return await this.request<CatalogSatelliteSummary[]>(legacyPath, fetchOpts);
    }
  }

  async getSatelliteDetail(id: string): Promise<SatelliteDetail> {
    try {
      return await this.request<SatelliteDetail>(`/api/v1/satellites/${id}`);
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
        throw err;
      }
      return await this.request<SatelliteDetail>(`/api/satellite/${id}`);
    }
  }

  async getSatelliteHistory(id: string, days = 60): Promise<{
    id: string;
    name: string;
    regime: string;
    history_count: number;
    history: Array<{ date: string; a_km: number; inc_deg: number }>;
  }> {
    return await this.request(`/api/v1/satellites/${id}/history?days=${days}`);
  }

  async getSatelliteForecasts(id: string): Promise<any> {
    return await this.request(`/api/v1/satellites/${id}/forecasts`);
  }

  async getSatelliteAnomalies(id: string, windowDays = 30): Promise<{
    id: string;
    name: string;
    regime: string;
    window_days: number;
    events_count: number;
    events: AnomalyEvent[];
  }> {
    return await this.request(`/api/v1/satellites/${id}/anomalies?window_days=${windowDays}`);
  }

  async getSatelliteTrajectory(
    id: string,
    options?: { start?: string; duration_seconds?: number; samples?: number }
  ): Promise<any> {
    const params = new URLSearchParams();
    if (options?.start) params.append('start', options.start);
    if (options?.duration_seconds) params.append('duration_seconds', String(options.duration_seconds));
    if (options?.samples) params.append('samples', String(options.samples));
    const qs = params.toString();
    return await this.request(`/api/v1/satellites/${id}/trajectory${qs ? `?${qs}` : ''}`);
  }

  async getSatelliteState(id: string, at?: string): Promise<any> {
    const qs = at ? `?at=${encodeURIComponent(at)}` : '';
    return await this.request(`/api/v1/satellites/${id}/state${qs}`);
  }

  async fetchEvents(params: {
    limit?: number;
    regime?: string;
    kind?: string;
    norad_id?: string;
  } = {}): Promise<AnomalyEvent[]> {
    const query = new URLSearchParams();
    if (params.limit) query.append('limit', String(params.limit));
    if (params.regime && params.regime !== 'ALL') query.append('regime', params.regime);
    if (params.kind && params.kind !== 'ALL') query.append('kind', params.kind);
    if (params.norad_id) query.append('norad_id', params.norad_id);

    const queryString = query.toString();
    const v1Path = `/api/v1/events${queryString ? `?${queryString}` : ''}`;
    try {
      return await this.request<AnomalyEvent[]>(v1Path);
    } catch {
      const legacyPath = `/api/events${queryString ? `?${queryString}` : ''}`;
      return await this.request<AnomalyEvent[]>(legacyPath);
    }
  }

  async validateTle(line1: string, line2: string, name?: string): Promise<TleValidationResult> {
    return await this.request<TleValidationResult>('/api/validate_tle', {
      method: 'POST',
      body: JSON.stringify({ line1, line2, name }),
    });
  }

  // Authenticated workspace endpoints

  async getFleet(orgId?: string): Promise<FleetItem[]> {
    const query = orgId ? `?org_id=${encodeURIComponent(orgId)}` : '';
    return await this.request<FleetItem[]>(`/api/v1/fleet${query}`);
  }

  async addToFleet(payload: {
    catalog_satellite_id?: string;
    spacecraft_id?: string;
    norad_id?: number;
    org_id?: string;
    notes?: string;
  }): Promise<any> {
    return await this.request('/api/v1/fleet', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async removeFromFleet(itemId: string, orgId?: string): Promise<void> {
    const query = orgId ? `?org_id=${encodeURIComponent(orgId)}` : '';
    await this.request(`/api/v1/fleet/${itemId}${query}`, {
      method: 'DELETE',
    });
  }

  async exportFleetReport(orgId?: string): Promise<any> {
    const query = orgId ? `?org_id=${encodeURIComponent(orgId)}` : '';
    return await this.request(`/api/v1/fleet/export${query}`);
  }

  async listOrganizations(): Promise<Organization[]> {
    return await this.request<Organization[]>('/api/v1/organizations');
  }

  async createOrganization(name: string, slug?: string): Promise<Organization> {
    return await this.request<Organization>('/api/v1/organizations', {
      method: 'POST',
      body: JSON.stringify({ name, slug }),
    });
  }

  async listOrganizationMembers(orgId: string): Promise<Array<{
    id: string;
    org_id: string;
    user_id: string;
    role: string;
    status: string;
    joined_at?: string;
  }>> {
    return await this.request(`/api/v1/organizations/${orgId}/members`);
  }

  async listSpacecraft(orgId?: string): Promise<Spacecraft[]> {
    const query = orgId ? `?org_id=${encodeURIComponent(orgId)}` : '';
    return await this.request<Spacecraft[]>(`/api/v1/spacecraft${query}`);
  }

  async registerSpacecraft(payload: {
    org_id: string;
    name: string;
    custom_id?: string;
    norad_id?: number;
    regime?: string;
    description?: string;
  }): Promise<Spacecraft> {
    return await this.request<Spacecraft>('/api/v1/spacecraft', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateSpacecraft(id: string, payload: Partial<Spacecraft>): Promise<Spacecraft> {
    return await this.request<Spacecraft>(`/api/v1/spacecraft/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async deleteSpacecraft(id: string): Promise<void> {
    await this.request(`/api/v1/spacecraft/${id}`, {
      method: 'DELETE',
    });
  }

  async uploadHistoricalData(
    spacecraftId: string,
    file: File,
    declaredFormat = 'auto'
  ): Promise<DataImport> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('declared_format', declaredFormat);

    return await this.request<DataImport>(`/api/v1/spacecraft/${spacecraftId}/imports`, {
      method: 'POST',
      body: formData,
    });
  }

  async updateEventReview(
    eventId: string,
    reviewState: string,
    reviewNotes?: string
  ): Promise<any> {
    return await this.request(`/api/v1/events/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ review_state: reviewState, review_notes: reviewNotes }),
    });
  }

  async acknowledgeEvent(eventId: string): Promise<any> {
    return await this.request(`/api/v1/events/${eventId}/acknowledge`, {
      method: 'POST',
    });
  }

  async getMyProfile(): Promise<UserProfile> {
    return await this.request<UserProfile>('/api/v1/users/me');
  }

  async updateMyProfile(payload: {
    display_name?: string;
    avatar_url?: string;
    preferences?: Record<string, any>;
  }): Promise<UserProfile> {
    return await this.request<UserProfile>('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
}

export const api = new ApiClient();
