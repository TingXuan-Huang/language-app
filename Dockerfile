# Runs the local app on a server, for hosting it online. See docs/hosting.md.
FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt "gunicorn>=23"
COPY imagier ./imagier

# Hosted mode: the app refuses to start without APP_PASSWORD. Words and pictures are kept in
# /data, so attach your host's persistent disk there. PORT is replaced by the host's own value.
ENV IMAGIER_HOSTED=1 \
    IMAGIER_DATA=/data \
    PORT=8321 \
    PYTHONUNBUFFERED=1

# One process with several threads: a new card can take a minute, so the timeout is generous.
CMD gunicorn --bind 0.0.0.0:${PORT} --workers 1 --threads 8 --timeout 180 imagier.server:app
