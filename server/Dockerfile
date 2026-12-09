# syntax=docker/dockerfile:1
# TaskHub realtime server (Express + Socket.io). Plain JavaScript, no build step.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev

COPY --chown=node:node . .

# Runtime hardening, the same as the web and worker images (root Dockerfile): patch the base image's OS packages,
# and remove npm, which this image never runs (the healthcheck and CMD use `node`) but whose bundled packages
# the image scan reports.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
              /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "index.js"]
