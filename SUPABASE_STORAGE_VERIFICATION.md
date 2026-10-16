# Sputnik Centinela — Private Supabase Storage Integration Verification

**Project**: Sputnik Centinela
**Target Environment**: Supabase Storage (`gdmohgadvznlvywtnsnv.supabase.co`)
**Bucket Name**: `centinela-private-uploads`
**Assessment Date**: 2026-10-16
**Status**: Live Storage Integration & Least-Privilege Verification Completed
**Recommendation**: **`READY FOR RENDER CONFIGURATION`**

---

## Executive Summary

A comprehensive verification of the private Supabase Storage integration was conducted for Sputnik Centinela. The application architecture designates FastAPI as the sole authoritative gateway: clients interact with storage exclusively through backend `/api/v1/...` endpoints. Direct client access to private buckets using anonymous or publishable API keys must be strictly denied.

The verification confirmed that:
1. The bucket `centinela-private-uploads` exists, is strictly private (`public = False`), and enforces a 25 MB limit (`26,214,400` bytes).
2. The server-side integration uses `requests` directly against the Supabase Storage REST API v1 using the new `sb_secret_...` key format, which is fully compatible and authenticated.
3. Live integration tests confirmed successful upload, private server-side download, access denial to publishable/anonymous clients, and verified cleanup.
4. Existing unit tests (23 tests) verify directory traversal prevention, cross-tenant isolation, upload size enforcement, and worker processing.

---

## 1. Files & Code Paths Inspected

### 1.1. Storage Adapter ([`src/centinela/services/storage_service.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/services/storage_service.py))
- **Key Regex & Traversal Protection**:
  ```python
  STORAGE_KEY_REGEX = re.compile(r"^org_[a-zA-Z0-9_\-]+/sc_[a-zA-Z0-9_\-]+/[a-zA-Z0-9_\.\-]+$")
  ```
  `validate_storage_key()` rejects traversal characters (`..`, `\`, `%2e`, `\0`) and enforces strict format adherence.
- **Key Generation**:
  `generate_storage_key(org_id, spacecraft_id, original_filename)` deterministically formats keys as `org_{org_id}/sc_{spacecraft_id}/{uuid}.{ext}`, preventing multi-tenant collisions and path spoofing.
- **REST Endpoints Used**:
  - Upload: `POST {SUPABASE_URL}/storage/v1/object/{bucket}/{storage_key}`
  - Download: `GET {SUPABASE_URL}/storage/v1/object/authenticated/{bucket}/{storage_key}`
  - Signed URL: `POST {SUPABASE_URL}/storage/v1/object/sign/{bucket}/{storage_key}`
  - Delete: `DELETE {SUPABASE_URL}/storage/v1/object/{bucket}`

### 1.2. Configuration ([`src/centinela/config.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/config.py))
- `SUPABASE_URL`: Target project URL (`gdmohgadvznlvywtnsnv.supabase.co`).
- `SUPABASE_KEY`: Publishable key (`sb_publish...`).
- `SUPABASE_SERVICE_ROLE_KEY`: Server-side secret key (`sb_secret_...`).
- `SUPABASE_STORAGE_BUCKET`: `centinela-private-uploads`.
- `STORAGE_BACKEND`: `supabase` (or `auto`).
- `MAX_UPLOAD_SIZE_BYTES`: `26,214,400` bytes (25 MB).

### 1.3. Upload Endpoint ([`src/centinela/api/v1/spacecraft.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/api/v1/spacecraft.py#L146-L215))
- Authenticates caller via [`get_current_user`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/auth/dependencies.py#L26-L66).
- Enforces role authorization via `require_spacecraft_access(id, min_role="operator", ...)`.
- Rejects empty files (400 Bad Request) and files exceeding 25 MB (413 Payload Too Large).
- Uploads file bytes via `storage_service.upload_file_bytes`.
- Persists `DataImport` record and enqueues background processing job into `monitoring_jobs`.
- Emits tamper-evident security audit log via `audit_service.log()`.

### 1.4. Download Endpoint ([`src/centinela/api/v1/storage.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/api/v1/storage.py#L16-L70))
- Authenticates caller via `get_current_user`.
- Validates storage key against path traversal and strict regex.
- Extracts `target_org_id` from prefix and queries `OrgMembership` to verify active organization membership. Non-members receive `403 Forbidden`.
- Streams file bytes via `storage_service.download_file_bytes`.

### 1.5. Worker Download Flow ([`src/centinela/workers/handlers.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/workers/handlers.py#L29-L61))
- Asynchronous worker retrieves `DataImport` record from PostgreSQL.
- Calls `storage_service.download_file_bytes(data_import.storage_key)` using identical server-side credentials.
- Parses orbital formats (TLE, OEM, SP3, CSV), executes Keplerian filtering, and generates forecasts.

---

## 2. Sanitized Live Bucket Configuration

Metadata was retrieved directly from the live Supabase Storage API (`GET /storage/v1/bucket/centinela-private-uploads`):

| Property | Value | Evaluation |
| :--- | :--- | :---: |
| **Bucket ID** | `centinela-private-uploads` | **MATCH** |
| **Bucket Name** | `centinela-private-uploads` | **MATCH** |
| **Public Status** | `False` | **SECURE (Private)** |
| **File Size Limit** | `26,214,400` bytes (25 MB) | **MATCH** |
| **Allowed MIME Types** | `None` (All formats permitted) | **MATCH** |
| **Project Host** | `gdmohgadvznlvywtnsnv.supabase.co` | **VERIFIED** |
| **Bucket Count in Project** | Exactly 1 bucket | **ISOLATED** |
| **Initial Object Count** | `0` existing objects | **CLEAN** |

> [!NOTE]
> No storage policies or bucket configurations were created, altered, or deleted during this verification.

---

## 3. SDK & Key Compatibility Finding

1. **SDK Dependency**:
   - The application does not use the `supabase-py` or `storage3` client library packages.
   - It interfaces with Supabase Storage via `requests` directly against the REST endpoints.
2. **Key Format Compatibility**:
   - The environment provides `SUPABASE_SERVICE_ROLE_KEY` using Supabase's new secret key format (`sb_secret_...`).
   - The publishable key uses the new format (`sb_publishable_...`).
   - **Empirical Compatibility Finding**: The Supabase Storage v1 API fully supports the `sb_secret_...` format when passed in both `apikey` and `Authorization: Bearer <key>` headers. All bucket metadata queries, file uploads, downloads, object listings, and deletions succeeded without requiring legacy JWT secret formats.

---

## 4. Live Integration Test Results

A live integration test was executed using a temporary, isolated object path ([`test_storage_integration.py`](file:///home/krisvarish/.gemini/antigravity-cli/brain/c2637ebe-f5ae-43f2-acf0-ed90ccab97b0/scratch/test_storage_integration.py)):

- **Test Object Key**: `org_test_org_836b87ab/sc_test_sc_836b87ab/86dd622f-40ab-4c7d-8aa8-af607b974359.txt`
- **Test Content**: Harmless 45-byte fixed marker (`b"CENTINELA_STORAGE_VERIFICATION_MARKER_TEST_OK"`).

### 4.1. Execution Log

```
Generated test storage key: org_test_org_836b87ab/sc_test_sc_836b87ab/86dd622f-40ab-4c7d-8aa8-af607b974359.txt

--- Step 1: Uploading temporary marker via storage_service ---
Upload call completed successfully.
Supabase object list in test prefix: 1 object(s) confirmed in Supabase bucket.

--- Step 2: Downloading temporary marker via storage_service ---
Removed local fallback copy to guarantee download hits Supabase Storage.
Download verified: 45 bytes match uploaded marker exactly.

--- Step 3: Testing anonymous / publishable-key access denial ---
Direct public endpoint status: 400 (Expected 400/403/404)
Direct authenticated endpoint with publishable key status: 400 (Expected 400/401/403/404)
=> Access denial confirmed: Neither public nor publishable-key clients can access private object.

--- Step 5: Cleaning up temporary test object ---
Supabase verification: Object confirmed deleted (0 objects remaining in test prefix).

========================================================
ALL STORAGE INTEGRATION TESTS PASSED PERFECTLY!
========================================================
```

### 4.2. Access Denial Verification
- Direct query to `GET /storage/v1/object/public/centinela-private-uploads/...`: **Returned HTTP 400** (Bucket is not public). No payload data returned.
- Direct query to `GET /storage/v1/object/authenticated/centinela-private-uploads/...` using only the publishable key without user JWT: **Returned HTTP 400** (Access Denied). No payload data returned.
- **Final Bucket State**: `0` objects remaining. Total cleanup confirmed.

---

## 5. Existing Unit & Security Test Results

The full suite of relevant unit and integration tests was executed against the application:

```
============================= test session starts ==============================
platform linux -- Python 3.13.13, pytest-9.1.1, pluggy-1.6.0
collected 23 items

tests/test_spacecraft_upload.py ..                                       [  8%]
tests/test_tenant_isolation.py .......                                   [ 39%]
tests/test_auth.py ........                                              [ 73%]
tests/test_worker_queue.py ......                                        [100%]

======================== 23 passed, 1 warning in 12.52s ========================
```

### Verified Protections:
- `test_storage_path_traversal_blocked`: Verifies that `..`, `%2e%2e`, and absolute paths `/etc/passwd` return `400 Bad Request`.
- `test_cross_tenant_file_download_blocked`: Verifies that User B cannot download Org A's uploaded files (`403 Forbidden`).
- `test_spacecraft_file_upload_and_worker_processing_e2e`: Verifies file ingestion, 25 MB limits, worker job queueing, and trajectory processing.
- `test_cross_tenant_spacecraft_read_blocked` & `update_and_delete_blocked`: Verifies tenant boundary defense.

---

## 6. Blockers & Residual Risks

### 6.1. Blockers
- **None**. Live private Supabase Storage functions correctly with the configured project credentials.

### 6.2. Operational Considerations for Render Deployment
1. **Environment Variables**:
   Ensure the following environment variables are configured in the Render Web Service and Render Background Worker:
   - `SUPABASE_URL`: `https://gdmohgadvznlvywtnsnv.supabase.co`
   - `SUPABASE_KEY`: Publishable key (`sb_publishable_...`)
   - `SUPABASE_SERVICE_ROLE_KEY`: Secret service key (`sb_secret_...`)
   - `SUPABASE_STORAGE_BUCKET`: `centinela-private-uploads`
   - `STORAGE_BACKEND`: `supabase`
2. **Local Fallback Behavior**:
   In [`storage_service.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/services/storage_service.py#L74-L75), network failures fall back to local disk. Setting `STORAGE_BACKEND=supabase` ensures the service targets Supabase Storage explicitly in cloud environments.

---

## 7. Recommendation

### **`READY FOR RENDER CONFIGURATION`**

The private bucket `centinela-private-uploads` is properly isolated, strictly private, enforces the 25 MB limit, and integrates seamlessly with the backend's server-side authentication and tenant authorization layer. No code or configuration changes are required prior to Render environment configuration.
