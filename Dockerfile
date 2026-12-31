FROM node:22-bookworm-slim AS build
WORKDIR /opt/nereid
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm test && npm prune --omit=dev --no-audit
FROM node:22-bookworm-slim
# Runtime uses node directly. Leave the build-only npm dependency tree out of the service.
RUN rm -r /usr/local/lib/node_modules/npm && rm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /opt/nereid
COPY --from=build /opt/nereid/node_modules node_modules
COPY --from=build /opt/nereid/dist dist
COPY --from=build /opt/nereid/public public
COPY data data
COPY ops/schema.sql ops/
ARG RELEASE_ID=local
ENV HOST=0.0.0.0 RELEASE_ID=$RELEASE_ID
LABEL org.opencontainers.image.revision=$RELEASE_ID
USER node
EXPOSE 3000
CMD ["node","dist/main.js"]
