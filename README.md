# Fiori on Kubernetes

A SAPUI5/Fiori frontend backed by a from-scratch OData V2/V4 server, containerized and Kubernetes-ready, no SAP system required.

## Components

- [odata-server](odata-server/README.md) - the mock OData V2/V4 server
- [frontend/poapp](frontend/poapp/README.md) - the Fiori Elements purchase order app, served by nginx, which proxies `/odata/` to the OData server and `/resources/` to the UI5 CDN

## Kubernetes

Manifests are in [k8s/](k8s/): a Deployment and a Service each for the OData server (`po-odata-*.yml`) and the Fiori app (`po-fiori-app-*.yml`). Both Services are plain `ClusterIP` - `NodePort` is commented out in the manifests for now.

### Prerequisites

- [`kubectl`](https://kubernetes.io/docs/tasks/tools/)
- A local cluster: [Docker Desktop's built-in Kubernetes](https://docs.docker.com/desktop/use-desktop/kubernetes/), [minikube](https://minikube.sigs.k8s.io/docs/start/), or [kind](https://kind.sigs.k8s.io/docs/user/quick-start/)
- [Docker](https://docs.docker.com/get-started/get-docker/) with [Compose](https://docs.docker.com/compose/install/) (bundled with Docker Desktop for Mac/Windows, or as a separate plugin on plain Docker Engine)

### 1. Build

The Deployments set `imagePullPolicy: Never` and use `po-odata-server:1.0.0` and `po-fiori-app:1.0.0`, so those exact images must already exist in the _cluster's_ container runtime before you apply the manifests - not just in your regular `docker images`. How to get them there depends on the cluster:

```sh
# Build the images (tags match docker-compose.yml and k8s/*-deployment.yml)
docker compose build
```

- **Docker Desktop Kubernetes**: nothing further to do - it shares the same Docker daemon you just built into.
- **minikube**: use one of these options:
  - Build straight into minikube's Docker daemon:

    ```sh
    eval $(minikube docker-env)
    docker compose build
    ```

  - Load the images you already built:

    ```sh
    minikube image load po-odata-server:1.0.0 po-fiori-app:1.0.0
    ```

  - If `minikube image load` fails with `blob sha256:... not found` (Docker's containerd image store), stream each image in instead:

    ```sh
    docker save po-odata-server:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    docker save po-fiori-app:1.0.0    | minikube ssh --native-ssh=false 'docker load'
    ```

  Check that both images are there with `minikube image ls | grep po-`.

- **kind**: load the images into the cluster's nodes: `kind load docker-image po-odata-server:1.0.0 po-fiori-app:1.0.0`.

### 2. Deploy

```sh
kubectl apply -f k8s/
kubectl get pods,svc -l 'app in (po-odata-server,po-fiori-app)'
```

nginx in the Fiori app resolves `po-odata-server` once at startup, so the app pod restarts until that Service exists. Applying the whole folder creates both at once, so this at most costs a restart.

### 3. Access

The Services are `ClusterIP` (the default), so they're only reachable from inside the cluster unless you forward a port:

```sh
kubectl port-forward svc/po-fiori-app 8080:8080
kubectl port-forward svc/po-odata-server 3000:3000   # optional, direct OData access
```

Then the app is at `http://localhost:8080/` and the OData service at `http://localhost:3000/odata/v2/PurchaseOrderSrv/` and `http://localhost:3000/odata/v4/PurchaseOrderSrv/`, same as `docker compose`. The app also serves OData itself under `http://localhost:8080/odata/`, so the second port-forward isn't needed to use it. The pod needs outbound internet access, because UI5 is loaded from `ui5.sap.com`.

To expose them without port-forwarding, uncomment `type: NodePort` (and optionally pin `nodePort: 30081` / `30080`) in `k8s/po-fiori-app-service.yml` / `k8s/po-odata-service.yml`, then reach them via the cluster's node IP and assigned port - `minikube service po-fiori-app --url` on minikube, or `kubectl get svc` for the ports otherwise. On kind, NodePorts still won't reach the host unless the cluster was created with `extraPortMappings`.

### 4. Tear down

```sh
kubectl delete -f k8s/
```
