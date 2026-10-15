"""
Structured logging configuration and request correlation middleware.
"""
import logging
import sys
import time
import uuid
from typing import Callable
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from centinela.config import settings


def configure_logging():
    """Setup structured application logging."""
    log_format = "%(asctime)s [%(levelname)s] [%(name)s] %(message)s"
    logging.basicConfig(
        level=logging.DEBUG if settings.DEBUG else logging.INFO,
        format=log_format,
        handlers=[logging.StreamHandler(sys.stdout)],
        force=True,
    )


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = request.headers.get("x-request-id", str(uuid.uuid4()))
        request.state.request_id = request_id

        start_time = time.time()
        logger = logging.getLogger("centinela.http")

        # Sanitize path to avoid logging sensitive query tokens
        path = request.url.path

        try:
            response = await call_next(request)
            duration_ms = (time.time() - start_time) * 1000.0
            response.headers["x-request-id"] = request_id

            # Do not spam logs for /health probes
            if path not in ("/health", "/ready"):
                logger.info(
                    f"{request.method} {path} status={response.status_code} "
                    f"duration={duration_ms:.2f}ms req_id={request_id}"
                )
            return response
        except Exception as ex:
            duration_ms = (time.time() - start_time) * 1000.0
            logger.exception(
                f"{request.method} {path} UNHANDLED EXCEPTION duration={duration_ms:.2f}ms "
                f"req_id={request_id}: {ex}"
            )
            raise
