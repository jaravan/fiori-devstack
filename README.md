# Fiori on Kubernetes

![make k8s-deploy builds the images and deploys both pods to minikube, a port-forward exposes the app, and the Fiori Elements List Report opens a purchase order served by the in-cluster OData server](img/hero.gif)

A standalone Fiori development environment that runs entirely on your machine. A Fiori Elements app and its OData V2/V4 backend run as containers on Docker Compose or Kubernetes. No SAP system, no BTP account, no VPN.

> [!NOTE]
> The one external dependency: the app loads UI5 from SAP's CDN (`ui5.sap.com`), so it needs internet access to start.

- **Backend from your metadata.** Point the OData server at a `metadata.xml` and some CSV/JSON files, and it serves them as both V2 and V4.
- **Production-shaped.** The app runs from its build output behind nginx, not from a dev server, and deploys to Kubernetes.
- **Reproducible.** Pinned images and one command to start, so a team, a CI pipeline, or an e2e suite all get the same environment.

## Why not the fe-mockserver or CAP?

Both mock a backend. Neither gives you the whole environment.

- **[fe-mockserver](https://github.com/SAP/open-ux-odata)** is built to run as middleware inside `ui5 serve`, so it mainly serves the app that hosts it. Here the backend is its own container that any app, pipeline, or test can share.
- **[CAP](https://cap.cloud.sap/)** needs the model written in CDS. Here you use the `metadata.xml` you already have, for example one downloaded from the real Gateway service.

For quick UI work inside a single app, the fe-mockserver is still the simpler choice (`yarn start-mock` in [frontend/poapp](frontend/poapp/)).

## Quick start

Needs [Docker](https://docs.docker.com/get-started/get-docker/) with Compose.

```sh
make start-compose   # or: docker compose up -d --build --wait
```

| What      | URL                                             |
| --------- | ----------------------------------------------- |
| Fiori app | http://localhost:8080/index.html                |
| OData V2  | http://localhost:3000/odata/v2/PurchaseOrderSrv |
| OData V4  | http://localhost:3000/odata/v4/PurchaseOrderSrv |

Stop it with `make stop-compose` (or `docker compose down`).

## Components

- [odata-server](odata-server/README.md) - the mock OData V2/V4 server
- [frontend/poapp](frontend/poapp/README.md) - the Fiori Elements purchase order app, served by nginx, which proxies `/odata/` to the OData server and `/resources/` to the UI5 CDN

## Kubernetes

Manifests are in [k8s/](k8s/): a Deployment and a Service each for the OData server (`po-odata-*.yml`) and the Fiori app (`po-fiori-app-*.yml`). Both Services are plain `ClusterIP` - `NodePort` is commented out in the manifests for now.

### Prerequisites

- [`kubectl`](https://kubernetes.io/docs/tasks/tools/)
- A local cluster: [Docker Desktop's built-in Kubernetes](https://docs.docker.com/desktop/use-desktop/kubernetes/), [minikube](https://minikube.sigs.k8s.io/docs/start/), or [kind](https://kind.sigs.k8s.io/docs/user/quick-start/)
- [Docker](https://docs.docker.com/get-started/get-docker/) with [Compose](https://docs.docker.com/compose/install/) (bundled with Docker Desktop for Mac/Windows, or as a separate plugin on plain Docker Engine)

> [!TIP]
> `make k8s-deploy` does steps 1 and 2 for the cluster your current `kubectl` context points at (minikube, kind, or Docker Desktop), and `make k8s-undeploy` does step 4. The steps below are what they run.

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

The Services are `ClusterIP`, so forward a port to reach them:

```sh
kubectl port-forward svc/po-fiori-app 8080:8080
kubectl port-forward svc/po-odata-server 3000:3000   # optional
```

The URLs are the same as in the [Quick start](#quick-start). The app also proxies OData under `http://localhost:8080/odata/`, so the second port-forward is only for direct OData access.

**Without port-forwarding (NodePort):**

1. Uncomment `type: NodePort` in [po-fiori-app-service.yml](k8s/po-fiori-app-service.yml) and [po-odata-service.yml](k8s/po-odata-service.yml). Optionally pin `nodePort: 30081` / `30080`.
2. Find the address:
   - **minikube**: `minikube service po-fiori-app --url`
   - **Others**: the node IP plus the port from `kubectl get svc`
   - **kind**: only works if the cluster was created with `extraPortMappings`

### 4. Tear down

```sh
kubectl delete -f k8s/
```
