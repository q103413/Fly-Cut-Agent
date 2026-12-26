FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ffmpeg ca-certificates fonts-noto-cjk && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/app
ENV NODE_ENV=production FLYCUT_DATA=/data
COPY --chown=1000:1000 package.json server.mjs director.mjs model.mjs health.mjs ./
COPY --chown=1000:1000 core ./core
COPY --chown=1000:1000 vendor ./vendor
COPY --chown=1000:1000 models ./models
COPY --chown=1000:1000 public ./public
COPY --chown=1000:1000 style ./style
COPY --chown=1000:1000 reel ./reel
COPY --chown=1000:1000 render ./render
COPY --chown=1000:1000 speech ./speech
COPY --chown=1000:1000 tests ./tests
USER 1000:1000
RUN node --input-type=module -e "import { precomputeReferences } from './director.mjs'; await precomputeReferences()"
HEALTHCHECK --interval=15s --timeout=6s --start-period=12s --retries=3 CMD ["node","health.mjs"]
CMD ["node", "server.mjs"]
