FROM node:24-bookworm-slim
WORKDIR /app
COPY --chmod=0444 server.mjs audit.mjs isolation.mjs fixture-pass.mjs fixture-fail.mjs /app/
USER 65534:65534
ENTRYPOINT ["node", "/app/server.mjs"]
