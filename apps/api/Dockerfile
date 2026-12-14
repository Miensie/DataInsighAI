# Contexte de build : racine du dépôt (le moteur est installé depuis packages/engine)
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv
COPY packages/engine /srv/packages/engine
COPY apps/api /srv/apps/api
RUN pip install --no-cache-dir /srv/packages/engine "/srv/apps/api[s3]"
WORKDIR /srv/apps/api
RUN useradd -m app && mkdir -p /data/storage && chown -R app /data /srv
USER app
EXPOSE 8000
# Migrations puis serveur
# PORT est fourni par l'hébergeur (Render) ; 8000 par défaut en local / Docker Compose
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
