# Packages the build that CI tested: run `pnpm nx run mcp:prune` first, then
# build from the repository root.

FROM node:24.20.0-bookworm-slim AS dependencies
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
COPY package.json /tmp/workspace-package.json
RUN corepack enable && \
  corepack prepare "$(node -p "require('/tmp/workspace-package.json').packageManager")" --activate
COPY dist/apps/mcp/package.json dist/apps/mcp/pnpm-lock.yaml ./
COPY dist/apps/mcp/workspace_modules ./workspace_modules
RUN pnpm install --prod --frozen-lockfile

FROM node:24.20.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=dependencies /app/node_modules ./node_modules
COPY dist/apps/mcp ./
USER node
EXPOSE 3100
CMD ["node", "main.js"]
