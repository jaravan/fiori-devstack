# Fiori on Kubernetes

A SAPUI5/Fiori frontend backed by a from-scratch OData V2/V4 server, containerized and Kubernetes-ready, no SAP system required.

## Components

- [odata-server](odata-server/README.md) - the mock OData V2/V4 server

## Kubernetes

Manifests are in [k8s/](k8s/): `odata-deployment.yml` and `odata-service.yml` (currently a plain `ClusterIP` Service - `NodePort` is commented out in the manifest for now).

### Prerequisites

- [`kubectl`](https://kubernetes.io/docs/tasks/tools/)
- A local cluster: [Docker Desktop's built-in Kubernetes](https://docs.docker.com/desktop/use-desktop/kubernetes/), [minikube](https://minikube.sigs.k8s.io/docs/start/), or [kind](https://kind.sigs.k8s.io/docs/user/quick-start/)
- [Docker](https://docs.docker.com/get-started/get-docker/) with [Compose](https://docs.docker.com/compose/install/) (bundled with Docker Desktop for Mac/Windows, or as a separate plugin on plain Docker Engine)

### 1. Build

The Deployment sets `imagePullPolicy: Never` and pulls `po-odata-server:1.0.0`, so that exact image must already exist in the _cluster's_ container runtime before you apply the manifests - not just in your regular `docker images`. How to get it there depends on the cluster:

```sh
# Build the image (tag matches docker-compose.yml, k8s/odata-deployment.yml)
docker compose build po-odata-server
```

- **Docker Desktop Kubernetes**: nothing further to do - it shares the same Docker daemon you just built into.
- **minikube**: either build inside minikube's daemon (`eval $(minikube docker-env)` before the build), or load the image you already built: `minikube image load po-odata-server:1.0.0`.
- **kind**: load the image into the cluster's nodes: `kind load docker-image po-odata-server:1.0.0`.

### 2. Deploy

```sh
kubectl apply -f k8s/
kubectl get pods,svc -l app=po-odata-server
```

### 3. Access

The Service is `ClusterIP` (the default), so it's only reachable from inside the cluster unless you forward a port:

```sh
kubectl port-forward svc/po-odata-server 3000:3000
```

Then the service is at `http://localhost:3000/odata/v2/PurchaseOrderSrv/` and `http://localhost:3000/odata/v4/PurchaseOrderSrv/`, same paths as `docker compose`.

To expose it without port-forwarding, uncomment `type: NodePort` (and optionally pin `nodePort: 30080`) in `k8s/odata-service.yml`, then reach it via the cluster's node IP and assigned port - `minikube service po-odata-server --url` on minikube, or `kubectl get svc po-odata-server` for the port otherwise. On kind, NodePorts still won't reach the host unless the cluster was created with `extraPortMappings`.

### 4. Tear down

```sh
kubectl delete -f k8s/
```
