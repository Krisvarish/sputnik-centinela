import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  UploadCloud,
  AlertTriangle,
  CheckCircle,
  Plus,
  LogIn,
  ArrowRight,
  Download,
  Compass,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { fetchRuntimeConfig } from '../../services/config';
import { Spacecraft } from '../../types/models';
import './WorkspacePages.css';

const SAMPLE_TLE_CONTENT = [
  '1 25544U 98067A   24001.50000000  .00008412  00000-0  59124-3 0  9991',
  '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537',
  '1 25544U 98067A   24002.50000000  .00008412  00000-0  59124-3 0  9992',
  '2 25544  51.6416 248.0000 0006703 131.0000 325.0288 15.72125391563536',
  '1 25544U 98067A   24003.50000000  .00008412  00000-0  59124-3 0  9993',
  '2 25544  51.6416 248.5000 0006703 131.5000 325.0288 15.72125391563536',
].join('\n');

const SAMPLE_CSV_CONTENT = [
  'datetime,inclination,raan,eccentricity,arg_perigee,mean_anomaly,mean_motion',
  '2026-01-01 12:00:00,51.6416,247.4627,0.0006703,130.5360,325.0288,15.721254',
  '2026-01-02 12:00:00,51.6416,248.0000,0.0006703,131.0000,325.0288,15.721254',
  '2026-01-03 12:00:00,51.6416,248.5000,0.0006703,131.5000,325.0288,15.721254',
].join('\n');

function downloadSampleFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const DataOperationsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedSpacecraftId = searchParams.get('spacecraft') || '';

  const [spacecraftList, setSpacecraftList] = useState<Spacecraft[]>([]);
  const [selectedSpacecraftId, setSelectedSpacecraftId] = useState<string>(preselectedSpacecraftId);
  const [file, setFile] = useState<File | null>(null);
  const [declaredFormat, setDeclaredFormat] = useState('auto');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [lastUploadedSpacecraftId, setLastUploadedSpacecraftId] = useState<string | null>(null);
  const [workerEnabled, setWorkerEnabled] = useState<boolean>(false);

  const userKey = user?.id ?? (user ? 'signed-in' : 'anon');

  useEffect(() => {
    let isMounted = true;

    fetchRuntimeConfig().then((cfg) => {
      if (isMounted) setWorkerEnabled(cfg.worker_enabled ?? false);
    });

    if (!user) {
      setSpacecraftList([]);
      setSelectedSpacecraftId('');
      return;
    }

    api
      .listSpacecraft()
      .then((list) => {
        if (!isMounted) return;
        setSpacecraftList(list);
        if (list.length > 0) {
          const preferred = list.find((s) => s.id === preselectedSpacecraftId) || list[0];
          setSelectedSpacecraftId(preferred.id);
        }
      })
      .catch((err) => {
        console.warn('Failed to load spacecraft list for imports:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [userKey, preselectedSpacecraftId]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !selectedSpacecraftId) return;

    setUploadError(null);
    setUploadSuccess(null);
    setLastUploadedSpacecraftId(null);
    setIsUploading(true);

    try {
      const result = await api.uploadHistoricalData(selectedSpacecraftId, file, declaredFormat);
      if (result.status === 'failed') {
        setUploadError(
          result.error_message ||
            'Could not parse valid orbital records from the uploaded file.'
        );
      } else if (result.status === 'pending' || result.status === 'processing') {
        setUploadSuccess(`Import queued (${result.id}) for ${file.name}.`);
        setLastUploadedSpacecraftId(selectedSpacecraftId);
        setFile(null);
      } else {
        const validCount = result.validation_summary?.valid_records;
        const countLabel = typeof validCount === 'number' ? ` (${validCount} valid records ingested)` : '';
        setUploadSuccess(`Import ${result.status.replace('_', ' ')} for ${file.name}${countLabel}.`);
        setLastUploadedSpacecraftId(selectedSpacecraftId);
        setFile(null);
      }
    } catch (err: any) {
      setUploadError(
        err?.message ||
          'Failed to process orbital data import. Verify your file format and permissions.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <WorkspaceShell title="Data Operations &amp; Ingestion">
      <div className="operations-page-content">
        {/* Ingestion Mode Notice */}
        <div
          className="tier-limitation-banner is-ok mono"
          role="region"
          aria-label="Deployment Architecture Notice"
        >
          <div className="tier-banner-icon" aria-hidden="true">
            <CheckCircle size={22} />
          </div>
          <div className="tier-banner-body">
            <div className="tier-header-row">
              <span className="tier-title">
                INGESTION ENGINE: {workerEnabled ? 'BACKGROUND WORKER ONLINE' : 'INLINE SYNCHRONOUS MODE'}
              </span>
              <Badge variant="ok">
                {workerEnabled ? 'QUEUE ENABLED' : 'DIRECT INGESTION ACTIVE'}
              </Badge>
            </div>
            <p className="tier-text">
              {workerEnabled
                ? 'Durable background workers are online and ready to process TLE and CSV ephemeris batch uploads.'
                : 'Uploads are validated, parsed into daily orbital elements, checked for maneuvers, and forecasted inline during your request—no separate background worker required.'}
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

          {uploadSuccess && (
            <div className="workspace-inline-alert is-ok mono" role="status">
              <CheckCircle size={16} />
              <span>{uploadSuccess}</span>
              {lastUploadedSpacecraftId && (
                <Link to={`/satellite/${lastUploadedSpacecraftId}`} className="sc-utility-link">
                  View Spacecraft Dossier <ArrowRight size={13} />
                </Link>
              )}
            </div>
          )}

          {uploadError && (
            <div className="upload-error-card mono" role="alert">
              <div className="error-header-row">
                <AlertTriangle size={18} className="text-danger" />
                <strong className="text-danger">Import Processing Failed</strong>
              </div>
              <p className="error-body">{uploadError}</p>
              <div className="error-resolution text-muted">
                {uploadError.includes('69 characters') || uploadError.toLowerCase().includes('tle') ? (
                  <>
                    Each TLE record requires full 69-character fixed-width Line 1 and Line 2 strings
                    with valid Modulo-10 checksums (not abbreviated or truncated snippets). You can
                    test individual TLE pairs in the{' '}
                    <Link to="/science" className="sc-utility-link">
                      Science Validator
                    </Link>{' '}
                    or download the sample TLE file below.
                  </>
                ) : (
                  <>
                    Verify your file contains valid 69-character TLE pairs or CSV columns
                    (<code>datetime, inclination, eccentricity, mean_motion</code>).
                  </>
                )}
              </div>
            </div>
          )}

          {!user ? (
            <div className="panel-empty-state mono">
              <p>Sign in to upload historical TLE or CSV ephemeris files for your proprietary spacecraft.</p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/signin')}
                icon={<LogIn size={14} />}
              >
                Sign In to Continue
              </Button>
            </div>
          ) : (
            <form onSubmit={handleUpload} className="operations-form mono">
              <div className="form-group">
                <label className="form-label">TARGET SPACECRAFT</label>
                {spacecraftList.length === 0 ? (
                  <div className="ops-missing-sc">
                    <span className="text-muted">No proprietary spacecraft registered yet.</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate('/workspace/spacecraft')}
                      icon={<Plus size={14} />}
                    >
                      Register Spacecraft
                    </Button>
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
                        {sc.name} ({sc.regime || 'UNSET'})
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
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadSampleFile('sample_orbit_history.tle', SAMPLE_TLE_CONTENT, 'text/plain')}
                  icon={<Download size={14} />}
                >
                  Sample TLE
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadSampleFile('sample_orbit_history.csv', SAMPLE_CSV_CONTENT, 'text/csv')}
                  icon={<Download size={14} />}
                >
                  Sample CSV
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Immediate Tools Available Without Background Worker */}
        <section className="overview-section-panel" aria-label="Available Data Tools">
          <header className="panel-header-bar">
            <div className="panel-title-group">
              <span className="panel-eyebrow mono">ACTIVE SYNCHRONOUS TOOLS</span>
              <h3 className="panel-title font-editorial">Available Without Background Queue</h3>
            </div>
          </header>

          <div className="panel-body-list">
            <Link to="/science" className="fleet-overview-row">
              <div className="fo-main">
                <div className="fo-name-line">
                  <Compass size={15} className="text-cyan" />
                  <span className="fo-name font-editorial">Validate Single TLE &amp; Compute Orbit</span>
                </div>
                <span className="fo-meta mono text-muted">
                  Instant WGS-72 element checksum, semi-major axis, and orbital regime classification
                </span>
              </div>
              <div className="fo-right mono">
                <span>Open Validator</span>
                <ArrowRight size={14} />
              </div>
            </Link>

            <Link to="/workspace/fleet" className="fleet-overview-row">
              <div className="fo-main">
                <div className="fo-name-line">
                  <Download size={15} className="text-cyan" />
                  <span className="fo-name font-editorial">Export Tracked Fleet Dossier (JSON)</span>
                </div>
                <span className="fo-meta mono text-muted">
                  Download orbital parameters and maneuver history for your fleet watchlist
                </span>
              </div>
              <div className="fo-right mono">
                <span>Go to My Fleet</span>
                <ArrowRight size={14} />
              </div>
            </Link>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
};
