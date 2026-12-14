FROM node:22-bookworm-slim AS dependencies
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/

FROM dependencies AS frontend-build
COPY frontend/ frontend/
RUN npm run build

FROM dependencies
COPY backend/ backend/
COPY backend/.env.docker backend/.env
COPY --from=frontend-build /workspace/frontend/dist /workspace/frontend/dist
WORKDIR /workspace/backend
EXPOSE 8787
CMD ["sh", "./docker-entrypoint.sh"]
