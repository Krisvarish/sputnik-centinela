# Multi-stage Dockerfile for Sputnik Centinela
# Stage 1: Build React SPA Frontend
FROM node:20-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --prefer-offline --no-audit
COPY frontend/ ./
RUN npm run build

# Stage 2: Production Python Runtime
FROM python:3.11-slim AS runner
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY src ./src
COPY deploy ./deploy
# Copy fresh frontend build into deploy/static
COPY --from=frontend-builder /app/deploy/static ./deploy/static

ENV PORT=7860
ENV PYTHONPATH="src:deploy"
EXPOSE 7860

CMD ["sh", "-c", "uvicorn deploy.app:app --host 0.0.0.0 --port ${PORT}"]
