# Pinned by digest for reproducible builds. Update: docker buildx imagetools inspect <image>:<tag>
ARG NODE_IMAGE=node:24.22.0-alpine3.24@sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.31.7-alpine3.24@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e

# ---- builder ----
FROM ${NODE_IMAGE} AS builder

WORKDIR /app

# Use the yarn version pinned in package.json "packageManager"
RUN corepack enable

COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable

COPY ui5.yaml ./
COPY webapp ./webapp
RUN yarn build

# ---- runtime ----
FROM ${NGINX_IMAGE}

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

# nginx-unprivileged runs as uid 101 and listens on 8080
EXPOSE 8080
