import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import './ErrorState.css';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Telemetry Stream Interrupted',
  message,
  onRetry,
}) => {
  return (
    <div className="error-state-card" role="alert">
      <div className="error-state-icon" aria-hidden="true">
        <AlertTriangle size={28} />
      </div>
      <div className="error-state-body">
        <h4 className="error-state-title">{title}</h4>
        <p className="error-state-message mono">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} icon={<RefreshCw size={14} />}>
          Retry Query
        </Button>
      )}
    </div>
  );
};
