FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY web ./web
COPY vite.config.ts tsconfig.json ./
COPY local-tv ./local-tv
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production FHL_AUTH_MODE=telegram PORT=8787
COPY --from=build /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY package.json ./
COPY src ./src
USER node
EXPOSE 8787
CMD ["node", "src/server/start.ts"]
