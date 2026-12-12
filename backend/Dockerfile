FROM node:22-bookworm-slim AS frontend-build

WORKDIR /workspace/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY packages/shared/ /workspace/packages/shared/
COPY frontend/ ./
RUN npm run build


FROM node:22-bookworm-slim

WORKDIR /workspace/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci

COPY packages/shared/ /workspace/packages/shared/
COPY backend/ ./
COPY --from=frontend-build /workspace/frontend/dist /workspace/frontend/dist

EXPOSE 8787

CMD ["sh", "./docker-entrypoint.sh"]
