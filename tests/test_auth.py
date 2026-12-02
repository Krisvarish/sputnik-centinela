"""
Tests for JWT verification, FastAPI authentication, and role authorization.
"""
from datetime import timedelta
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sqlalchemy.pool import StaticPool
from centinela.database import Base, get_db
from centinela.app import create_app
from centinela.models import UserProfile, Organization, OrgMembership
from centinela.auth.jwt import create_access_token, verify_supabase_jwt, TokenVerificationError


@pytest.fixture
def app_and_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine.connect() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys = ON")
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(bind=engine)

    app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    db = TestingSessionLocal()
    yield client, db
    db.close()


def test_jwt_verification_and_expiry():
    # Valid token
    token = create_access_token("user-123", email="user@test.org")
    claims = verify_supabase_jwt(token)
    assert claims["sub"] == "user-123"
    assert claims["email"] == "user@test.org"

    # Expired token
    expired_token = create_access_token("user-123", expires_delta=timedelta(seconds=-10))
    with pytest.raises(TokenVerificationError, match="expired"):
        verify_supabase_jwt(expired_token)

    # Invalid signature
    bad_token = create_access_token("user-123", secret="wrong-secret-key-abcdef1234567890")
    with pytest.raises(TokenVerificationError, match="signature"):
        verify_supabase_jwt(bad_token)

    # Missing sub claim
    no_sub = create_access_token("", secret="super-secret-jwt-token-with-at-least-32-chars-long")
    # Manually encode without sub
    import jwt as pyjwt
    token_no_sub = pyjwt.encode({"aud": "authenticated", "exp": 9999999999}, key="super-secret-jwt-token-with-at-least-32-chars-long", algorithm="HS256")
    with pytest.raises(TokenVerificationError, match="sub"):
        verify_supabase_jwt(token_no_sub)


def test_jwt_algorithm_confusion_and_forgery():
    import jwt as pyjwt

    # Algorithm "none" attack
    token_none = pyjwt.encode({"sub": "attacker", "aud": "authenticated", "exp": 9999999999}, key="", algorithm="none")
    with pytest.raises(TokenVerificationError, match="Algorithm mismatch"):
        verify_supabase_jwt(token_none)

    # Algorithm substitution (e.g. HS384 when HS256 expected)
    token_hs384 = pyjwt.encode({"sub": "attacker", "aud": "authenticated", "exp": 9999999999}, key="super-secret-jwt-token-with-at-least-32-chars-long", algorithm="HS384")
    with pytest.raises(TokenVerificationError, match="Algorithm mismatch"):
        verify_supabase_jwt(token_hs384)

    # Wrong audience
    token_bad_aud = pyjwt.encode({"sub": "user-123", "aud": "wrong-audience", "exp": 9999999999}, key="super-secret-jwt-token-with-at-least-32-chars-long", algorithm="HS256")
    with pytest.raises(TokenVerificationError, match="audience"):
        verify_supabase_jwt(token_bad_aud)

    # Completely malformed token
    with pytest.raises(TokenVerificationError, match="Malformed"):
        verify_supabase_jwt("not.a.valid.jwt.token")

    with pytest.raises(TokenVerificationError, match="missing"):
        verify_supabase_jwt("")


def test_missing_and_invalid_token_on_protected_route(app_and_db):
    client, db = app_and_db

    # Missing token
    resp = client.get("/api/v1/organizations")
    assert resp.status_code == 401
    assert "missing" in resp.json()["detail"].lower()

    # Invalid token
    resp = client.get("/api/v1/organizations", headers={"Authorization": "Bearer not-a-valid-token"})
    assert resp.status_code == 401
    assert "failed" in resp.json()["detail"].lower()


def test_authenticated_user_access_and_profile_provisioning(app_and_db):
    client, db = app_and_db

    token = create_access_token("user-abc-456", email="newuser@space.org")
    headers = {"Authorization": f"Bearer {token}"}

    # Should succeed and return empty list of orgs
    resp = client.get("/api/v1/organizations", headers=headers)
    assert resp.status_code == 200
    assert resp.json() == []

    # Profile should be auto-provisioned in database
    user = db.query(UserProfile).filter(UserProfile.id == "user-abc-456").first()
    assert user is not None
    assert user.email == "newuser@space.org"


def test_role_hierarchy_restrictions(app_and_db):
    client, db = app_and_db

    # Create user 1 (owner) and user 2 (viewer)
    user_owner = UserProfile(id="u-owner", email="owner@test.org")
    user_viewer = UserProfile(id="u-viewer", email="viewer@test.org")
    db.add_all([user_owner, user_viewer])
    db.commit()

    org = Organization(name="Test Org", slug="test-org", created_by="u-owner")
    db.add(org)
    db.commit()

    db.add(OrgMembership(org_id=org.id, user_id="u-owner", role="owner"))
    db.add(OrgMembership(org_id=org.id, user_id="u-viewer", role="viewer"))
    db.commit()

    owner_token = create_access_token("u-owner", email="owner@test.org")
    viewer_token = create_access_token("u-viewer", email="viewer@test.org")

    # Viewer tries to add a member -> MUST fail 403
    resp_viewer = client.post(
        f"/api/v1/organizations/{org.id}/members",
        json={"email": "third@test.org", "role": "operator"},
        headers={"Authorization": f"Bearer {viewer_token}"},
    )
    assert resp_viewer.status_code == 403
    assert "role 'owner' required" in resp_viewer.json()["detail"]

    # Owner tries to add a member -> MUST succeed 201
    resp_owner = client.post(
        f"/api/v1/organizations/{org.id}/members",
        json={"email": "third@test.org", "role": "operator"},
        headers={"Authorization": f"Bearer {owner_token}"},
    )
    assert resp_owner.status_code == 201


def test_asymmetric_jwt_public_key_verification(monkeypatch):
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives import serialization
    from centinela.config import settings

    # Generate test RSA keypair
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    priv_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode()
    pub_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()

    # Configure asymmetric RS256 settings
    monkeypatch.setattr(settings, "SUPABASE_JWT_ALGORITHM", "RS256")
    monkeypatch.setattr(settings, "SUPABASE_JWT_PUBLIC_KEY", pub_pem)
    monkeypatch.setattr(settings, "SUPABASE_USE_JWKS", False)

    # Valid RS256 token
    token = create_access_token("user-rsa-1", email="rsa@test.org", secret=priv_pem, algorithm="RS256")
    claims = verify_supabase_jwt(token)
    assert claims["sub"] == "user-rsa-1"
    assert claims["email"] == "rsa@test.org"

    # Algorithm mismatch (e.g. HS256 token sent when RS256 expected)
    token_hs = create_access_token("user-rsa-1", secret="dummy-secret-key-at-least-32-chars-long", algorithm="HS256")
    with pytest.raises(TokenVerificationError, match="Algorithm mismatch"):
        verify_supabase_jwt(token_hs)


def test_asymmetric_jwks_verification(monkeypatch):
    from unittest.mock import patch
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives import serialization
    from jwt.algorithms import RSAAlgorithm
    from centinela.config import settings
    from centinela.auth.jwt import reset_jwks_cache

    reset_jwks_cache()

    # Generate RSA keypair
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    priv_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode()
    pub_key = private_key.public_key()
    jwk_dict = RSAAlgorithm.to_jwk(pub_key, as_dict=True)
    jwk_dict["kid"] = "supabase-key-2026"
    jwk_dict["alg"] = "RS256"
    jwk_dict["use"] = "sig"

    monkeypatch.setattr(settings, "SUPABASE_JWT_ALGORITHM", "RS256")
    monkeypatch.setattr(settings, "SUPABASE_USE_JWKS", True)
    monkeypatch.setattr(settings, "SUPABASE_JWKS_URL", "https://test.supabase.co/auth/v1/.well-known/jwks.json")

    # Valid token with matching kid
    token = create_access_token(
        "user-jwks-1",
        email="jwks@test.org",
        secret=priv_pem,
        algorithm="RS256",
        headers={"kid": "supabase-key-2026"},
    )

    with patch("jwt.PyJWKClient.fetch_data", return_value={"keys": [jwk_dict]}):
        claims = verify_supabase_jwt(token)
        assert claims["sub"] == "user-jwks-1"
        assert claims["email"] == "jwks@test.org"

    # Missing kid in token header
    token_no_kid = create_access_token(
        "user-jwks-1",
        secret=priv_pem,
        algorithm="RS256",
    )
    with pytest.raises(TokenVerificationError, match="missing 'kid'"):
        verify_supabase_jwt(token_no_kid)

    # Unknown kid in token header
    token_bad_kid = create_access_token(
        "user-jwks-1",
        secret=priv_pem,
        algorithm="RS256",
        headers={"kid": "unknown-nonexistent-key"},
    )
    with patch("jwt.PyJWKClient.fetch_data", return_value={"keys": [jwk_dict]}):
        with pytest.raises(TokenVerificationError, match="JWKS key lookup failed"):
            verify_supabase_jwt(token_bad_kid)

    # Incompatible algorithm: JWKS with HS256
    monkeypatch.setattr(settings, "SUPABASE_JWT_ALGORITHM", "HS256")
    token_hs = create_access_token("user-hs", secret="dummy-secret-key-at-least-32-chars-long", algorithm="HS256", headers={"kid": "k1"})
    with pytest.raises(TokenVerificationError, match="JWKS verification requires an asymmetric algorithm"):
        verify_supabase_jwt(token_hs)

    reset_jwks_cache()


def test_production_jwt_secret_validation(monkeypatch):
    from centinela.config import settings

    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "SUPABASE_JWT_ALGORITHM", "HS256")
    monkeypatch.setattr(settings, "SUPABASE_USE_JWKS", False)

    # Default placeholder secret in production MUST raise error
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", "super-secret-jwt-token-with-at-least-32-chars-long")
    token = create_access_token("u1", secret="super-secret-jwt-token-with-at-least-32-chars-long")
    with pytest.raises(TokenVerificationError, match="Production environment requires a secure, non-default"):
        verify_supabase_jwt(token)

    # Secure configured secret in production MUST pass
    monkeypatch.setattr(settings, "SUPABASE_JWT_SECRET", "a-very-secure-custom-production-secret-value-12345")
    token_prod = create_access_token("u1", secret="a-very-secure-custom-production-secret-value-12345")
    claims = verify_supabase_jwt(token_prod)
    assert claims["sub"] == "u1"


def test_invited_email_placeholder_reconciled_on_supabase_login(app_and_db):
    client, db = app_and_db

    owner_token = create_access_token("supabase-owner-1", email="owner@org.io")
    owner_headers = {"Authorization": f"Bearer {owner_token}"}

    # 1. Owner creates an organization
    create_resp = client.post(
        "/api/v1/organizations",
        json={"name": "Orbital Ops", "slug": "orbital-ops"},
        headers=owner_headers,
    )
    assert create_resp.status_code == 201
    org_id = create_resp.json()["id"]

    # 2. Owner invites an unregistered email (mixed case/whitespace)
    invite_resp = client.post(
        f"/api/v1/organizations/{org_id}/members",
        json={"email": "  InvitedUser@Org.IO ", "role": "operator"},
        headers=owner_headers,
    )
    assert invite_resp.status_code == 201
    placeholder_user_id = invite_resp.json()["user_id"]
    placeholder = db.query(UserProfile).filter(UserProfile.id == placeholder_user_id).first()
    assert placeholder is not None
    assert placeholder.email == "inviteduser@org.io"
    assert placeholder.preferences.get("invited_placeholder") is True

    # 3. Invited user later signs in via Supabase with a real sub UUID
    real_sub = "supabase-real-sub-999"
    invited_token = create_access_token(real_sub, email="inviteduser@org.io")
    invited_headers = {"Authorization": f"Bearer {invited_token}"}

    orgs_resp = client.get("/api/v1/organizations", headers=invited_headers)
    assert orgs_resp.status_code == 200
    assert [o["id"] for o in orgs_resp.json()] == [org_id]

    # Placeholder row must be gone and membership migrated to real_sub
    assert db.query(UserProfile).filter(UserProfile.id == placeholder_user_id).first() is None
    migrated = db.query(UserProfile).filter(UserProfile.id == real_sub).first()
    assert migrated is not None
    assert migrated.email == "inviteduser@org.io"
    assert not (migrated.preferences or {}).get("invited_placeholder")

    # 4. A different sub with an already-bound non-placeholder email MUST be rejected (409)
    hijack_token = create_access_token("attacker-sub-777", email="inviteduser@org.io")
    hijack_resp = client.get(
        "/api/v1/organizations",
        headers={"Authorization": f"Bearer {hijack_token}"},
    )
    assert hijack_resp.status_code == 409


def test_user_profile_get_and_update_username(app_and_db):
    client, db = app_and_db

    # Unauthenticated access rejected
    assert client.get("/api/v1/users/me").status_code == 401
    assert client.patch("/api/v1/users/me", json={"display_name": "Kris"}).status_code == 401

    token = create_access_token("user-profile-1", email="kris@centinela.space")
    headers = {"Authorization": f"Bearer {token}"}

    # Initial profile defaults display_name from email prefix
    resp_get = client.get("/api/v1/users/me", headers=headers)
    assert resp_get.status_code == 200
    assert resp_get.json()["display_name"] == "kris"

    # Empty / whitespace username is rejected
    resp_empty = client.patch("/api/v1/users/me", json={"display_name": "   "}, headers=headers)
    assert resp_empty.status_code == 400

    # Overly long username is rejected
    resp_long = client.patch("/api/v1/users/me", json={"display_name": "A" * 81}, headers=headers)
    assert resp_long.status_code == 400

    # Valid update trims and persists across GET
    resp_patch = client.patch("/api/v1/users/me", json={"display_name": "  Commander Kris  "}, headers=headers)
    assert resp_patch.status_code == 200
    assert resp_patch.json()["display_name"] == "Commander Kris"

    resp_get_after = client.get("/api/v1/users/me", headers=headers)
    assert resp_get_after.status_code == 200
    assert resp_get_after.json()["display_name"] == "Commander Kris"
