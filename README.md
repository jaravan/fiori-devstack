# Fiori on Kubernetes

![make k8s-up creates a local kind cluster and deploys the OData server and both Fiori apps; kubectl shows the pods running and the NodePort Services; the V2 app on localhost:8080 and then the V4 app on localhost:8081 open the same purchase order](img/hero.gif)

A standalone Fiori development environment that runs entirely on your machine. Two Fiori Elements apps, one on OData V2 and one on V4, and the single backend that serves both run as containers on Docker Compose or Kubernetes. No SAP system, no BTP account, no VPN.

> [!NOTE]
> The one external dependency: the app loads UI5 from SAP's CDN (`ui5.sap.com`), so it needs internet access to start.

- **Backend from your metadata.** Point the OData server at a `metadata.xml` and some CSV/JSON files, and it serves them as both V2 and V4.
- **Production-shaped.** The app runs from its build output behind nginx, not from a dev server, and deploys to Kubernetes.
- **Reproducible.** Pinned images and one command to start, so a team, a CI pipeline, or an e2e suite all get the same environment.

## Why not the fe-mockserver or CAP?

Both mock a backend. Neither gives you the whole environment.

- **[fe-mockserver](https://github.com/SAP/open-ux-odata)** is built to run as middleware inside `ui5 serve`, so it mainly serves the app that hosts it. Here the backend is its own container that any app, pipeline, or test can share.
- **[CAP](https://cap.cloud.sap/)** can mock a service too: `cds import` converts its `metadata.xml` to CDS, and `cds watch` serves it with CSV data. That means setting up a CAP project around it. Here the file is used as it is, in a container with no project and no code, and served as V2 and V4 at once.

For quick UI work inside a single app, the fe-mockserver is still the simpler choice (`yarn start-mock` in [frontend/poapp](frontend/poapp/)).

## Quick start

Needs [Docker](https://docs.docker.com/get-started/get-docker/), [`kubectl`](https://kubernetes.io/docs/tasks/tools/) and [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation).

```sh
make k8s-up     # creates a local kind cluster and deploys everything to it
```

| What         | URL                                             |
| ------------ | ----------------------------------------------- |
| Fiori app V2 | http://localhost:8080/index.html                |
| Fiori app V4 | http://localhost:8081/index.html                |
| OData V2     | http://localhost:8080/odata/v2/PurchaseOrderSrv |
| OData V4     | http://localhost:8081/odata/v4/PurchaseOrderSrv |

`make k8s-down` deletes the cluster. Run `make k8s-up` again after a change: it reuses the cluster and redeploys.

`make k8s-up GATEWAY=1` also puts a [Gateway](#3-access) in front, one entry point that routes by hostname: http://poapp.localhost:8090/index.html and http://poappv4.localhost:8090/index.html. It installs Envoy Gateway first, so it takes a minute or two longer.

Without Kubernetes, `make start-compose` runs the same stack on Docker Compose, on the same ports (stop it with `make stop-compose`). Use one or the other: both need ports 8080 and 8081.

On every push, CI runs both apps' OPA tests against `make start-compose`, and against `make k8s-deploy` on a kind cluster, where they run once through the NodePorts and once through the Gateway ([e2e.yml](.github/workflows/e2e.yml)). The manifests are also checked with kubeconform and kube-linter ([manifests.yml](.github/workflows/manifests.yml)). To run the tests locally:

```sh
npx ui5-test-runner@5.14.1 --url http://localhost:8080/test/integration/opaTests.qunit.html --url http://localhost:8081/test/integration/opaTests.qunit.html
```

## Use your own service

Add a folder under `models/`:

```
models/YourSrv/
  metadata.xml         # the service's $metadata, V2 or V4
  data/                # optional, one file per entity set
    YourEntitySet.csv  # header row, ; or , separated (JSON also works)
```

The folder name is the service name: `/odata/v2/YourSrv/` and `/odata/v4/YourSrv/`. Entity sets without a data file start empty.

`models/` has two examples: [PurchaseOrderSrv](models/PurchaseOrderSrv/) (a V2 document, used by the Fiori apps) and [Northwind](models/Northwind/) (a V4 document). Try the second one with `MODEL=Northwind`. Northwind: metadata from [OData.org](https://services.odata.org), sample data © Microsoft, MIT License.

```sh
# Docker Compose
MODEL=YourSrv docker compose up -d --wait po-odata-server

# Kubernetes (builds the model into an image, so there is no size limit)
make k8s-deploy MODEL=YourSrv
```

The Fiori apps in this repo are built for `PurchaseOrderSrv`. With another model, call the OData endpoints directly or point your own app at them.

Navigations the server can't join are disabled and logged at startup, and the rest of the service still works. For large models, raise the memory limit: `kubectl -n fiori set resources deployment/po-odata-server --limits=memory=2Gi`. File naming and supported features are in the [odata-server README](odata-server/README.md).

## Components

- [odata-server](odata-server/README.md) - the mock OData V2/V4 server
- [frontend/poapp](frontend/poapp/README.md) - the Fiori Elements purchase order app on OData V2
- [frontend/poappv4](frontend/poappv4/README.md) - the same app on OData V4 (`sap.fe`), against the same server and data

Both apps are served by nginx, which proxies `/odata/` to the OData server and `/resources/` to the UI5 CDN.

## Kubernetes

The manifests are a [Kustomize](https://kustomize.io/) base with overlays. `kubectl` has Kustomize built in (`-k`).

```
k8s/
  base/                # namespace fiori, and a Deployment and a Service each for the
                       # OData server (po-odata-*), the V2 app (po-fiori-app-*) and the V4 app (po-fiori-app-v4-*)
  components/
    gateway/           # one Gateway API entry point, routed by hostname (added by the overlays below)
  overlays/
    local/             # base + images built locally (imagePullPolicy: Never); ClusterIP Services
    nodeport/          # local + the Services on NodePorts 30081 (V2), 30082 (V4), 30080 (OData)
    published/         # base + the images released to GHCR (.github/workflows/publish.yml)
    gateway/           # local + the Gateway
    nodeport-gateway/  # nodeport + the Gateway, with Envoy on NodePort 30090 (what CI deploys on kind)
```

Everything goes into the `fiori` namespace, which enforces the [restricted Pod Security Standard](https://kubernetes.io/docs/concepts/security/pod-security-standards/#restricted). Deploy an overlay, not the base.

### Prerequisites

- A recent [`kubectl`](https://kubernetes.io/docs/tasks/tools/). It bundles [Kustomize](https://kustomize.io/) (`kubectl apply -k`), so there is nothing else to install.
- A local cluster: [Docker Desktop's built-in Kubernetes](https://docs.docker.com/desktop/use-desktop/kubernetes/), [minikube](https://minikube.sigs.k8s.io/docs/start/), or [kind](https://kind.sigs.k8s.io/docs/user/quick-start/)
- [Docker](https://docs.docker.com/get-started/get-docker/) with [Compose](https://docs.docker.com/compose/install/) (bundled with Docker Desktop for Mac/Windows, or as a separate plugin on plain Docker Engine)

> [!TIP]
> `make k8s-up` (see [Quick start](#quick-start)) creates its own kind cluster from [k8s/kind-config.yml](k8s/kind-config.yml). For a cluster you already have, `make k8s-deploy` does steps 1 and 2 for the one your current `kubectl` context points at (minikube, kind, or Docker Desktop), and `make k8s-clean` does step 4. Both use `overlays/local`; pick another with `OVERLAY=nodeport`. The steps below are what they run.

### 1. Build

`overlays/local` sets `imagePullPolicy: Never`, and the Deployments use `po-odata-server:1.0.0`, `po-odata-model:1.0.0`, `po-fiori-app:1.0.0`, and `po-fiori-app-v4:1.0.0`, so those exact images must already exist in the _cluster's_ container runtime before you apply the manifests - not just in your regular `docker images`. How to get them there depends on the cluster:

```sh
# Build the images (tags match docker-compose.yml and k8s/base/*-deployment.yml)
docker compose build
# The model image: the server image has no model; an init container copies this one in
docker build -t po-odata-model:1.0.0 models
```

- **Docker Desktop Kubernetes**: nothing further to do - it shares the same Docker daemon you just built into.
- **minikube**: use one of these options:
  - Build straight into minikube's Docker daemon:

    ```sh
    eval $(minikube docker-env)
    docker compose build
    docker build -t po-odata-model:1.0.0 models
    ```

  - Load the images you already built:

    ```sh
    minikube image load po-odata-server:1.0.0 po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0
    ```

  - If `minikube image load` fails with `blob sha256:... not found` (Docker's containerd image store), stream each image in instead:

    ```sh
    docker save po-odata-server:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    docker save po-odata-model:1.0.0  | minikube ssh --native-ssh=false 'docker load'
    docker save po-fiori-app:1.0.0    | minikube ssh --native-ssh=false 'docker load'
    docker save po-fiori-app-v4:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    ```

  Check that all four images are there with `minikube image ls | grep po-`.

- **kind**: load the images into the cluster's nodes: `kind load docker-image po-odata-server:1.0.0 po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0`.

### 2. Deploy

```sh
kubectl apply -k k8s/overlays/local   # or k8s/overlays/nodeport
kubectl -n fiori get pods,svc
```

nginx in each Fiori app resolves `po-odata-server` once at startup, so an app pod restarts until that Service exists. The overlay creates everything at once, so this at most costs a restart.

### 3. Access

With `overlays/local` the Services are `ClusterIP`, so forward a port to reach them:

```sh
kubectl -n fiori port-forward svc/po-fiori-app 8080:8080
kubectl -n fiori port-forward svc/po-fiori-app-v4 8081:8080
kubectl -n fiori port-forward svc/po-odata-server 3000:3000   # optional
```

The URLs are the same as in the [Quick start](#quick-start). Each app also proxies OData under its own `/odata/`, so the OData port-forward is only for direct access.

**Without port-forwarding (NodePort):** deploy `overlays/nodeport` (`make k8s-deploy OVERLAY=nodeport`). The apps are then on node ports 30081 (V2) and 30082 (V4), and the OData server on 30080:

- **Docker Desktop**: http://localhost:30081/index.html and http://localhost:30082/index.html
- **minikube**: `minikube service -n fiori po-fiori-app --url` (or `po-fiori-app-v4`)
- **kind**: only works if the cluster was created with `extraPortMappings`, like [k8s/kind-config.yml](k8s/kind-config.yml), which CI uses to reach them on 8080/8081
- **Others**: the node IP plus the node port

**Through a Gateway:** `overlays/gateway` puts one [Gateway API](https://gateway-api.sigs.k8s.io/) entry point in front of everything, routed by hostname.

![make k8s-deploy OVERLAY=gateway on minikube; kubectl shows the Gateway programmed and the routes for poapp.localhost and poappv4.localhost; the V2 app and then the V4 app open the same purchase order through the Gateway](img/gateway.gif)

On the kind cluster of the Quick start, `make k8s-up GATEWAY=1` does all of this. On another cluster: it needs a Gateway API controller; `make k8s-gateway-controller` installs [Envoy Gateway](https://gateway.envoyproxy.io/) once per cluster. Envoy Gateway v1.9 needs Kubernetes 1.33 to 1.36 ([compatibility matrix](https://gateway.envoyproxy.io/news/releases/matrix/)); on an older cluster its install fails.

```sh
make k8s-gateway-controller
make k8s-deploy OVERLAY=gateway
```

| Hostname            | Goes to                                        |
| ------------------- | ---------------------------------------------- |
| `poapp.localhost`   | the V2 app (`/odata` goes to the OData server) |
| `poappv4.localhost` | the V4 app (`/odata` goes to the OData server) |
| `odata.localhost`   | the OData server                               |

Browsers resolve `*.localhost` to your machine. Envoy serves the Gateway through a `LoadBalancer` Service in `envoy-gateway-system`:

- **Docker Desktop**: on port 80, so http://poapp.localhost/index.html
- **minikube**: run `minikube tunnel` in another terminal
- **kind**, or any cluster without a load balancer: the Gateway reports `PROGRAMMED False` (`AddressNotAssigned`) but routes traffic. Forward a port to Envoy and add it to the URLs, e.g. http://poapp.localhost:8888/index.html:

  ```sh
  kubectl -n envoy-gateway-system port-forward service/$(kubectl -n envoy-gateway-system get service \
    -l gateway.envoyproxy.io/owning-gateway-name=fiori -o jsonpath='{.items[0].metadata.name}') 8888:80
  ```

  Or, on a kind cluster created with [k8s/kind-config.yml](k8s/kind-config.yml), deploy `OVERLAY=nodeport-gateway`: Envoy is then on NodePort 30090, mapped to host port 8090 (http://poapp.localhost:8090/index.html), with no port-forward. This is what CI tests.

`gatewayclass.yml` is the only file specific to Envoy Gateway; for another implementation, change its `controllerName`.

### 4. Tear down

```sh
kubectl delete -k k8s/overlays/local
```

This deletes the `fiori` namespace with everything in it. After `OVERLAY=gateway`, delete that overlay instead (`make k8s-clean OVERLAY=gateway`), which also removes the cluster-wide `GatewayClass`. Envoy Gateway itself stays; remove it with `kubectl delete -f https://github.com/envoyproxy/gateway/releases/download/v1.9.1/install.yaml`. Deployments from before the manifests moved into a namespace are in `default`; remove those with `kubectl delete deployment,service -l 'app in (po-odata-server,po-fiori-app,po-fiori-app-v4)'`.
