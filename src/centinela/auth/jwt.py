"""
Supabase JWT verification and test token utilities.
"""
import os
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, Optional
import jwt
from jwt import PyJWKClient, PyJWKClientError, PyJWKSetError
from centinela.config import settings


class TokenVerificationError(Exception):
    """Exception raised when JWT token verification fails."""
    pass


_jwks_clients: Dict[str, PyJWKClient] = {}


def get_jwks_client(jwks_url: str) -> PyJWKClient:
    """Returns a cached PyJWKClient instance for the specified JWKS endpoint."""
    if jwks_url not in _jwks_clients:
        _jwks_clients[jwks_url] = PyJWKClient(
            jwks_url,
            cache_jwk_set=True,
            lifespan=300.0,  # Cache JWK set for 5 minutes
            timeout=10.0,    # 10s request timeout
        )
    return _jwks_clients[jwks_url]


def reset_jwks_cache() -> None:
    """Clear cached JWKS client instances (useful in tests and key rotation)."""
    global _jwks_clients
    _jwks_clients.clear()


def verify_supabase_jwt(token: str) -> Dict[str, Any]:
    """
    Verify Supabase Auth JWT token signature, audience, expiry, issuer, and subject.
    Strictly enforces configured algorithm and rejects algorithm header injection.
    Supports:
      1. Asymmetric JWKS endpoint verification (preferred for Supabase RS256/ES256)
      2. Asymmetric static public key (PEM string or file)
      3. Symmetric shared secret (legacy HS256 mode)
    Never derives allowed algorithm from the untrusted token header.
    Returns the decoded token claims dictionary.
    """
    if not token or not isinstance(token, str):
        raise TokenVerificationError("Token missing or not a string")

    token = token.strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    expected_alg = settings.SUPABASE_JWT_ALGORITHM or "HS256"

    try:
        header = jwt.get_unverified_header(token)
    except Exception as e:
        raise TokenVerificationError(f"Malformed JWT header: {str(e)}")

    token_alg = header.get("alg")
    if token_alg != expected_alg:
        raise TokenVerificationError(
            f"Algorithm mismatch: token specifies '{token_alg}', expected '{expected_alg}'"
        )

    is_asymmetric = expected_alg.startswith(("RS", "ES", "PS", "Ed"))
    use_jwks = getattr(settings, "SUPABASE_USE_JWKS", False) or bool(getattr(settings, "SUPABASE_JWKS_URL", ""))

    if use_jwks:
        if not is_asymmetric:
            raise TokenVerificationError(
                f"JWKS verification requires an asymmetric algorithm (e.g. RS256, ES256), but algorithm is '{expected_alg}'"
            )
        kid = header.get("kid")
        if not kid or not isinstance(kid, str) or not kid.strip():
            raise TokenVerificationError("Token header missing 'kid' required for JWKS verification")

        jwks_url = getattr(settings, "SUPABASE_JWKS_URL", "")
        if not jwks_url and getattr(settings, "SUPABASE_URL", ""):
            jwks_url = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/.well-known/jwks.json"

        if not jwks_url:
            raise TokenVerificationError(
                "JWKS verification is enabled but neither SUPABASE_JWKS_URL nor SUPABASE_URL is configured"
            )

        try:
            client = get_jwks_client(jwks_url)
            signing_key = client.get_signing_key(kid)
            verification_key = signing_key.key
        except (PyJWKClientError, PyJWKSetError) as e:
            raise TokenVerificationError(f"JWKS key lookup failed for kid '{kid}': {str(e)}")
        except Exception as e:
            raise TokenVerificationError(f"JWKS retrieval error: {str(e)}")

    elif is_asymmetric:
        verification_key = getattr(settings, "SUPABASE_JWT_PUBLIC_KEY", "")
        if not verification_key:
            raise TokenVerificationError(
                f"Asymmetric algorithm {expected_alg} configured but neither SUPABASE_JWT_PUBLIC_KEY nor SUPABASE_JWKS_URL is set"
            )
        if isinstance(verification_key, str) and (verification_key.startswith("/") or verification_key.startswith("./")) and os.path.exists(verification_key):
            try:
                with open(verification_key, "r") as f:
                    verification_key = f.read()
            except Exception as e:
                raise TokenVerificationError(f"Failed to read public key file: {str(e)}")

    else:
        # Legacy symmetric HS256 mode
        verification_key = getattr(settings, "SUPABASE_JWT_SECRET", "")
        if getattr(settings, "ENVIRONMENT", "development") == "production":
            if not verification_key or verification_key == "super-secret-jwt-token-with-at-least-32-chars-long":
                raise TokenVerificationError(
                    "Production environment requires a secure, non-default SUPABASE_JWT_SECRET"
                )
        if not verification_key:
            raise TokenVerificationError("Supabase JWT secret is not configured")

    try:
        # Decode options
        options = {
            "verify_signature": True,
            "verify_exp": True,
            "verify_aud": bool(settings.SUPABASE_JWT_AUDIENCE),
            "require": ["sub", "exp"],
        }
        if settings.SUPABASE_JWT_AUDIENCE:
            options["require"].append("aud")

        decode_kwargs: Dict[str, Any] = {
            "algorithms": [expected_alg],
            "options": options,
        }

        if settings.SUPABASE_JWT_AUDIENCE:
            decode_kwargs["audience"] = settings.SUPABASE_JWT_AUDIENCE

        if settings.SUPABASE_JWT_ISSUER:
            decode_kwargs["issuer"] = settings.SUPABASE_JWT_ISSUER
            options["verify_iss"] = True

        payload = jwt.decode(
            token,
            key=verification_key,
            **decode_kwargs
        )

        user_id = payload.get("sub")
        if not user_id or not isinstance(user_id, str) or not user_id.strip():
            raise TokenVerificationError("Token missing valid 'sub' claim")

        return payload

    except TokenVerificationError:
        raise
    except jwt.ExpiredSignatureError:
        raise TokenVerificationError("Token has expired")
    except jwt.InvalidAudienceError:
        raise TokenVerificationError("Token audience mismatch")
    except jwt.InvalidIssuerError:
        raise TokenVerificationError("Token issuer mismatch")
    except jwt.InvalidSignatureError:
        raise TokenVerificationError("Invalid token signature")
    except jwt.DecodeError as e:
        raise TokenVerificationError(f"Malformed JWT token: {str(e)}")
    except Exception as e:
        raise TokenVerificationError(f"Token validation failed: {str(e)}")


def create_access_token(
    user_id: str,
    email: Optional[str] = None,
    expires_delta: Optional[timedelta] = None,
    audience: Optional[str] = None,
    secret: Optional[str] = None,
    algorithm: Optional[str] = None,
    issuer: Optional[str] = None,
    headers: Optional[Dict[str, Any]] = None,
    extra_claims: Optional[Dict[str, Any]] = None,
) -> str:
    """
    Utility for generating signed JWT access tokens (used in testing and local dev).
    """
    now = datetime.now(timezone.utc)
    exp = now + (expires_delta or timedelta(hours=24))

    claims = {
        "sub": user_id,
        "email": email or f"{user_id}@centinela.internal",
        "aud": audience if audience is not None else settings.SUPABASE_JWT_AUDIENCE,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "role": "authenticated",
    }

    if issuer or settings.SUPABASE_JWT_ISSUER:
        claims["iss"] = issuer or settings.SUPABASE_JWT_ISSUER

    if extra_claims:
        claims.update(extra_claims)

    alg = algorithm or settings.SUPABASE_JWT_ALGORITHM or "HS256"
    key = secret or settings.SUPABASE_JWT_SECRET
    return jwt.encode(claims, key, algorithm=alg, headers=headers)
