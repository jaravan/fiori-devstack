# The launchpad: a sandbox launchpad page with every app as a tile. No build: the apps stay in
# their own containers, and this nginx proxies them (default.conf.template).
# Pinned by digest for reproducible builds. Update: docker buildx imagetools inspect <image>:<tag>
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.31.7-alpine3.24@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e

FROM ${NGINX_IMAGE}

# At start, the image's entrypoint renders /etc/nginx/templates/default.conf.template to
# /etc/nginx/conf.d/default.conf, with NGINX_LOCAL_RESOLVERS read from /etc/resolv.conf.
# SERVICE_DOMAIN is the suffix of the other containers' names: none on Docker, the namespace's
# domain on Kubernetes (k8s/base/launchpad), whose DNS search list nginx doesn't use.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    SERVICE_DOMAIN=""

COPY default.conf.template /etc/nginx/templates/default.conf.template
# apps.json: the apps' containers, one per tile. Add an app's name there to add it.
COPY index.html apps.json /usr/share/nginx/html/
# The sandbox reads it after its own defaults: without it, SAP's demo apps are tiles too
COPY appconfig /usr/share/nginx/html/appconfig

# nginx-unprivileged runs as uid 101 and listens on 8080
EXPOSE 8080
