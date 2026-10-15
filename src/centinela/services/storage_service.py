"""
Private object storage service for customer uploads.
Supports Supabase Storage with graceful fallback to secure local filesystem.
"""
import os
import re
import uuid
from pathlib import Path
from typing import Optional, Tuple
import requests

from centinela.config import settings

STORAGE_KEY_REGEX = re.compile(r"^org_[a-zA-Z0-9_\-]+/sc_[a-zA-Z0-9_\-]+/[a-zA-Z0-9_\.\-]+$")


class StorageService:
    def __init__(self):
        self.bucket = settings.SUPABASE_STORAGE_BUCKET
        self.supabase_url = settings.SUPABASE_URL.rstrip("/")
        self.service_key = settings.SUPABASE_SERVICE_ROLE_KEY or settings.SUPABASE_KEY
        self.local_dir = settings.STORAGE_LOCAL_DIR.resolve()
        self.local_dir.mkdir(parents=True, exist_ok=True)

    def validate_storage_key(self, storage_key: str) -> None:
        """Validate key format and reject traversal characters."""
        if not storage_key or not isinstance(storage_key, str):
            raise ValueError("Storage key missing or not a string")
        if ".." in storage_key or "\\" in storage_key or "\0" in storage_key:
            raise ValueError("Storage key contains forbidden traversal characters")
        if not STORAGE_KEY_REGEX.match(storage_key):
            raise ValueError("Invalid storage key format")

    def resolve_safe_local_path(self, storage_key: str) -> Path:
        """Resolve path and verify it stays strictly inside the canonical storage directory."""
        self.validate_storage_key(storage_key)
        canonical_root = self.local_dir.resolve()
        target_path = (self.local_dir / storage_key).resolve()
        if not target_path.is_relative_to(canonical_root):
            raise ValueError("Storage key resolves outside canonical storage root")
        return target_path

    def generate_storage_key(self, org_id: str, spacecraft_id: str, original_filename: str) -> str:
        """Generate an isolated, safe storage key preventing directory traversal."""
        safe_ext = "".join(c for c in Path(original_filename).suffix if c.isalnum() or c == ".")
        random_id = str(uuid.uuid4())
        return f"org_{org_id}/sc_{spacecraft_id}/{random_id}{safe_ext}"

    def upload_file_bytes(
        self,
        storage_key: str,
        data: bytes,
        content_type: str = "text/plain"
    ) -> str:
        """
        Upload bytes to private storage.
        Uses Supabase Storage if configured; otherwise writes to secure local directory.
        Returns the confirmed storage key.
        """
        self.validate_storage_key(storage_key)

        if settings.STORAGE_BACKEND == "supabase" or (settings.STORAGE_BACKEND == "auto" and self.supabase_url and self.service_key):
            url = f"{self.supabase_url}/storage/v1/object/{self.bucket}/{storage_key}"
            headers = {
                "Authorization": f"Bearer {self.service_key}",
                "apikey": self.service_key,
                "Content-Type": content_type,
                "x-upsert": "true",
            }
            try:
                resp = requests.post(url, headers=headers, data=data, timeout=30)
                if resp.status_code in (200, 201):
                    return storage_key
            except Exception:
                pass  # Fall back to local storage on network/config failure

        # Secure local file fallback
        local_path = self.resolve_safe_local_path(storage_key)
        local_path.parent.mkdir(parents=True, exist_ok=True)
        with open(local_path, "wb") as f:
            f.write(data)

        return storage_key

    def download_file_bytes(self, storage_key: str) -> bytes:
        """Download raw file bytes from private storage."""
        self.validate_storage_key(storage_key)

        if settings.STORAGE_BACKEND == "supabase" or (settings.STORAGE_BACKEND == "auto" and self.supabase_url and self.service_key):
            url = f"{self.supabase_url}/storage/v1/object/authenticated/{self.bucket}/{storage_key}"
            headers = {
                "Authorization": f"Bearer {self.service_key}",
                "apikey": self.service_key,
            }
            try:
                resp = requests.get(url, headers=headers, timeout=30)
                if resp.status_code == 200:
                    return resp.content
            except Exception:
                pass

        # Try local fallback
        local_path = self.resolve_safe_local_path(storage_key)
        if local_path.exists():
            with open(local_path, "rb") as f:
                return f.read()

        raise FileNotFoundError(f"Storage key '{storage_key}' not found")

    def create_signed_download_url(self, storage_key: str, expires_in_seconds: int = 3600) -> str:
        """
        Create a time-bounded signed download URL.
        Only called AFTER backend has verified tenant authorization.
        """
        self.validate_storage_key(storage_key)

        if self.supabase_url and self.service_key:
            url = f"{self.supabase_url}/storage/v1/object/sign/{self.bucket}/{storage_key}"
            headers = {
                "Authorization": f"Bearer {self.service_key}",
                "apikey": self.service_key,
                "Content-Type": "application/json",
            }
            try:
                resp = requests.post(url, headers=headers, json={"expiresIn": expires_in_seconds}, timeout=15)
                if resp.status_code == 200:
                    signed_path = resp.json().get("signedURL")
                    if signed_path:
                        return f"{self.supabase_url}/storage/v1{signed_path}"
            except Exception:
                pass

        # Return internal download route when using local fallback
        return f"{settings.PUBLIC_URL}/api/v1/storage/download?key={storage_key}"

    def delete_file(self, storage_key: str) -> bool:
        """Delete file from private storage."""
        self.validate_storage_key(storage_key)
        deleted = False
        if self.supabase_url and self.service_key:
            url = f"{self.supabase_url}/storage/v1/object/{self.bucket}"
            headers = {
                "Authorization": f"Bearer {self.service_key}",
                "apikey": self.service_key,
            }
            try:
                requests.delete(url, headers=headers, json={"prefixes": [storage_key]}, timeout=15)
                deleted = True
            except Exception:
                pass

        local_path = self.resolve_safe_local_path(storage_key)
        if local_path.exists():
            local_path.unlink()
            deleted = True

        return deleted


storage_service = StorageService()
