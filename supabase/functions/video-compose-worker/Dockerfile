# Bite Me Baby — video-compose-worker runtime (ffmpeg + ffprobe + Thai fonts + Deno).
# Build context is this directory's parent (supabase/functions):
#   docker build -f video-compose-worker/Dockerfile -t bmb-video-worker supabase/functions
# Run (container mode, polls pending jobs):
#   docker run --env-file worker.env -e SUPABASE_URL=... -e SUPABASE_SERVICE_ROLE_KEY=... bmb-video-worker
FROM denoland/deno:2.1.4

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg fonts-noto-core fonts-noto-extra ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY . .

# ffmpeg/ffprobe binaries + a Thai-capable TTF (adjust THAI_FONT_PATH to the installed font).
ENV FFMPEG_PATH=/usr/bin/ffmpeg \
    FFPROBE_PATH=/usr/bin/ffprobe \
    THAI_FONT_PATH=/usr/share/fonts/truetype/noto/NotoSansThai-Regular.ttf \
    POLL_INTERVAL_MS=5000 \
    POLL_BATCH=1 \
    COMPOSE_MAX_DURATION=15

# Pre-cache the jsr dependency so cold starts are fast.
RUN deno cache video-compose-worker/poll.ts

CMD ["deno", "run", "-A", "video-compose-worker/poll.ts"]