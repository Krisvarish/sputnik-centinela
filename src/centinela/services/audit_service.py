"""
Audit service recording critical operations and events.
"""
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from centinela.models.audit import AuditRecord


class AuditService:
    @staticmethod
    def log(
        db: Session,
        action: str,
        resource_type: str,
        resource_id: str,
        org_id: Optional[str] = None,
        user_id: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
        ip_address: Optional[str] = None,
    ) -> AuditRecord:
        """Create and persist an audit record."""
        # Sanitize details (strip any passwords, tokens, or credentials)
        clean_details = dict(details or {})
        for secret_key in ("password", "token", "secret", "credentials", "api_key"):
            clean_details.pop(secret_key, None)

        record = AuditRecord(
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id),
            org_id=org_id,
            user_id=user_id,
            details_json=clean_details,
            ip_address=ip_address,
        )
        db.add(record)
        db.commit()
        return record


audit_service = AuditService()
