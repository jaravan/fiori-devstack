# Packages one model folder as an image. In Kubernetes an init container copies it into a
# volume the OData server reads, so models of any size work (a ConfigMap caps at 1 MiB).
#   docker build -t po-odata-model:1.0.0 --build-arg MODEL=PurchaseOrderSrv models
# Pinned by digest for reproducible builds. Update: docker buildx imagetools inspect busybox:1.37.0
ARG BUSYBOX_IMAGE=busybox:1.38.0@sha256:fd7dc98638c8e305f4dc34e979f1c0fdfdcaeb0fbf8fcff77ae834b6da3d7e6e

FROM ${BUSYBOX_IMAGE}

ARG MODEL=PurchaseOrderSrv
COPY ${MODEL} /models/${MODEL}

# The init container runs: cp -r /models/. <shared volume>
USER 65534
