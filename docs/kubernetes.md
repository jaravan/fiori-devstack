# Kubernetes

The fastest way in is [`make k8s-up`](../README.md#on-kubernetes), which creates a local kind cluster and deploys everything. This page is the reference for the rest: the manifests, the make targets, other clusters, and the Gateway.

- [Manifests](#manifests)
- [Make targets](#make-targets)
- [On your own cluster, step by step](#on-your-own-cluster-step-by-step)
- [Images from a registry](#images-from-a-registry)
- [Gateway](#gateway)
- [Large models](#large-models)

## Manifests

The manifests are a [Kustomize](https://kustomize.io/) base with overlays. `kubectl` has Kustomize built in (`-k`).

```
k8s/
  kind-config.yml      # the kind cluster of make k8s-up (and CI)
  base/                # namespace fiori
    odata-server/      # a Deployment and a Service for the OData server of MODEL (po-odata-server)
    fiori-app/         # a Deployment and a Service for the V2 app (po-fiori-app)
    fiori-app-v4/      # the same for the V4 app (po-fiori-app-v4): fiori-app with its own names and image
    books-db/          # the draft sample's PostgreSQL: a StatefulSet with a 1Gi claim, its Service and Secret
    books-odata-server/  # the draft sample's OData server: odata-server with its own names and model image, 2 replicas on books-db
    books-app/         # the draft sample's app (books-fiori-app): fiori-app with its own names and image
    sales-odata-server/  # the analytics sample's OData server: odata-server with its own names and model image
    sales-app/         # the analytics sample's app (sales-fiori-app): fiori-app with its own names and image
  components/
    gateway/           # one Gateway API entry point, routed by hostname (added by the overlays below)
  overlays/
    local/             # base + the app and model images built locally (imagePullPolicy: Never); ClusterIP Services
    nodeport/          # local + the Services on NodePorts 30081 (V2), 30082 (V4), 30083 (draft), 30085 (analytics), 30080, 30084 and 30086 (OData)
    published/         # base + your own images from GHCR (see Images from a registry)
    gateway/           # local + the Gateway
    nodeport-gateway/  # nodeport + the Gateway, with Envoy on NodePort 30090 (what CI deploys on kind)
```

Everything goes into the `fiori` namespace, which enforces the [restricted Pod Security Standard](https://kubernetes.io/docs/concepts/security/pod-security-standards/#restricted): every container runs as non-root with a read-only filesystem. Deploy an overlay, not the base.

The OData server is [odata-prova](https://github.com/jaravan/odata-prova), and every overlay pulls its published image, `ghcr.io/jaravan/odata-prova`. That image contains no model. An init container copies it from a model image built from `models/` into a shared volume, so models of any size work (a ConfigMap caps at 1 MiB).

## Make targets

| Target                        | What it does                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `make k8s-up`                 | Creates the kind cluster `fiori` (or reuses it) and deploys `overlays/nodeport`             |
| `make k8s-up GATEWAY=1`       | The same, plus Envoy Gateway and `overlays/nodeport-gateway`                                |
| `make k8s-down`               | Deletes the kind cluster                                                                    |
| `make k8s-deploy`             | Builds the images into the cluster of your current `kubectl` context and deploys an overlay |
| `make k8s-clean`              | Deletes what an overlay created                                                             |
| `make k8s-gateway-controller` | Installs Envoy Gateway, once per cluster                                                    |

Variables: `OVERLAY` (default `local`) picks the overlay for `k8s-deploy` and `k8s-clean`; `MODEL` (default `PurchaseOrderSrv`) the folder under `models/` to serve.

`make k8s-deploy` knows how to get the images it builds into Docker Desktop, minikube (with Docker or containerd) and kind. Image tags do not change on a rebuild, so it restarts the Deployments to run what it just built.

## On your own cluster, step by step

These are the steps `make k8s-deploy` (1 and 2) and `make k8s-clean` (4) run.

### Prerequisites

- A recent [`kubectl`](https://kubernetes.io/docs/tasks/tools/). It bundles [Kustomize](https://kustomize.io/) (`kubectl apply -k`), so there is nothing else to install.
- A local cluster: [Docker Desktop's built-in Kubernetes](https://docs.docker.com/desktop/use-desktop/kubernetes/), [minikube](https://minikube.sigs.k8s.io/docs/start/), or [kind](https://kind.sigs.k8s.io/docs/user/quick-start/)
- [Docker](https://docs.docker.com/get-started/get-docker/) with [Compose](https://docs.docker.com/compose/install/)

### 1. Build

`overlays/local` sets `imagePullPolicy: Never` on the images this repo builds, `po-odata-model:1.0.0`, `po-fiori-app:1.0.0`, `po-fiori-app-v4:1.0.0`, the draft sample's `books-odata-model:1.0.0` and `books-fiori-app:1.0.0`, and the analytics sample's `sales-odata-model:1.0.0` and `sales-fiori-app:1.0.0`, so those exact images must already exist in the _cluster's_ container runtime before you apply the manifests - not just in your regular `docker images`. The OData server's image is pulled from GHCR as usual. How to get the others there depends on the cluster:

```sh
# Build the app images (tags match docker-compose.yml and the Deployments in k8s/base)
docker compose build
# The model images: the server image has no model; an init container copies one in
docker build -t po-odata-model:1.0.0 models
docker build -t books-odata-model:1.0.0 --build-arg MODEL=BooksSrv models
docker build -t sales-odata-model:1.0.0 --build-arg MODEL=SalesSrv models
```

- **Docker Desktop Kubernetes**: nothing further to do - it shares the same Docker daemon you just built into.
- **minikube**: use one of these options:

  - Build straight into minikube's Docker daemon (minikube with the Docker runtime):

    ```sh
    eval $(minikube docker-env)
    docker compose build
    docker build -t po-odata-model:1.0.0 models
    docker build -t books-odata-model:1.0.0 --build-arg MODEL=BooksSrv models
    docker build -t sales-odata-model:1.0.0 --build-arg MODEL=SalesSrv models
    ```

  - Build inside the cluster (minikube with containerd, its default runtime):

    ```sh
    minikube image build -t po-fiori-app:1.0.0 frontend/poapp
    minikube image build -t po-fiori-app-v4:1.0.0 frontend/poappv4
    minikube image build -t books-fiori-app:1.0.0 frontend/booksapp
    minikube image build -t sales-fiori-app:1.0.0 frontend/salesapp
    minikube image build -t po-odata-model:1.0.0 models
    minikube image build -t books-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=BooksSrv models
    minikube image build -t sales-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=SalesSrv models
    ```

  - Load the images you already built:

    ```sh
    minikube image load po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0 books-odata-model:1.0.0 books-fiori-app:1.0.0 sales-odata-model:1.0.0 sales-fiori-app:1.0.0
    ```

  - If `minikube image load` fails with `blob sha256:... not found` (Docker's containerd image store), stream each image in instead:

    ```sh
    docker save po-odata-model:1.0.0  | minikube ssh --native-ssh=false 'docker load'
    docker save po-fiori-app:1.0.0    | minikube ssh --native-ssh=false 'docker load'
    docker save po-fiori-app-v4:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    docker save books-odata-model:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    docker save books-fiori-app:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    docker save sales-odata-model:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    docker save sales-fiori-app:1.0.0 | minikube ssh --native-ssh=false 'docker load'
    ```

  Check that all seven images are there with `minikube image ls | grep -E 'po-|books-|sales-'`.

- **kind**: load the images into the cluster's nodes: `kind load docker-image po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0 books-odata-model:1.0.0 books-fiori-app:1.0.0 sales-odata-model:1.0.0 sales-fiori-app:1.0.0`.

### 2. Deploy

```sh
kubectl apply -k k8s/overlays/local   # or k8s/overlays/nodeport
kubectl -n fiori get pods,svc
```

nginx in each Fiori app resolves its OData server's Service (`po-odata-server`, or `books-odata-server` and `sales-odata-server` for the draft and analytics samples) once at startup, so an app pod restarts until that Service exists. The overlay creates everything at once, so this at most costs a restart.

### 3. Access

With `overlays/local` the Services are `ClusterIP`, so forward a port to reach them:

```sh
kubectl -n fiori port-forward svc/po-fiori-app 8080:8080
kubectl -n fiori port-forward svc/po-fiori-app-v4 8081:8080
kubectl -n fiori port-forward svc/books-fiori-app 8082:8080
kubectl -n fiori port-forward svc/sales-fiori-app 8083:8080
kubectl -n fiori port-forward svc/po-odata-server 3000:3000   # optional
```

The URLs are the same as for [`make k8s-up`](../README.md#on-kubernetes). Each app also proxies OData under its own `/odata/`, so the OData port-forward is only for direct access.

**Without port-forwarding (NodePort):** deploy `overlays/nodeport` (`make k8s-deploy OVERLAY=nodeport`). The apps are then on node ports 30081 (V2), 30082 (V4), 30083 (the draft sample) and 30085 (the analytics sample), and the OData servers on 30080, 30084 (the draft sample's) and 30086 (the analytics sample's):

- **Docker Desktop**: http://localhost:30081/index.html, http://localhost:30082/index.html, http://localhost:30083/index.html and http://localhost:30085/index.html
- **minikube**: `minikube service -n fiori po-fiori-app --url` (or `po-fiori-app-v4`, `books-fiori-app`, `sales-fiori-app`)
- **kind**: only works if the cluster was created with `extraPortMappings`, like [k8s/kind-config.yml](../k8s/kind-config.yml), which maps them to 8080/8081/8082/8083
- **Others**: the node IP plus the node port

For one entry point routed by hostname, see [Gateway](#gateway).

### 4. Tear down

```sh
kubectl delete -k k8s/overlays/local
```

This deletes the `fiori` namespace with everything in it. After `OVERLAY=gateway`, delete that overlay instead (`make k8s-clean OVERLAY=gateway`), which also removes the cluster-wide `GatewayClass`. Envoy Gateway itself stays; remove it with `kubectl delete -f https://github.com/envoyproxy/gateway/releases/download/v1.9.1/install.yaml`. Deployments from before the manifests moved into a namespace are in `default`; remove those with `kubectl delete deployment,service -l 'app in (po-odata-server,po-fiori-app,po-fiori-app-v4)'` (the draft and analytics samples never ran there).

## Images from a registry

The other overlays need the images built on your machine. For a cluster that can't use local images, such as a shared or cloud one, `overlays/published` pulls them from GHCR. The sample images aren't public, so publish your own:

1. In your copy of the repo, run **Actions > publish > Run workflow** ([publish.yml](../.github/workflows/publish.yml)). It builds the model image (the model `MODEL` in [.env](../.env) names), the apps, and the draft and analytics samples' models and apps, and pushes them as `ghcr.io/<your user or org>/<image>:<version>`.
2. New GHCR packages are private. Make the seven public in their package settings, or give the cluster an [imagePullSecret](https://kubernetes.io/docs/tasks/configure-pod-container/pull-image-private-registry/) for `ghcr.io`.
3. In [k8s/overlays/published/kustomization.yaml](../k8s/overlays/published/kustomization.yaml), replace `your-github-user` with your GitHub user or org, in lowercase, and set `newTag` to the version you published.
4. `kubectl apply -k k8s/overlays/published`

## Gateway

Without a Gateway, each app has its own way in: a port per app. A [Gateway API](https://gateway-api.sigs.k8s.io/) Gateway is one entry point in front of everything that sends each request to the right app by hostname. On a laptop it adds no features; in a real cluster it is how many services share one address, hostnames and TLS.

![make k8s-up GATEWAY=1 creates a kind cluster, installs Envoy Gateway and deploys the stack with a Gateway; kubectl shows the Gateway programmed and the routes for poapp.localhost, poappv4.localhost, booksapp.localhost, salesapp.localhost and odata.localhost; the V2 and V4 apps, the draft sample and the analytics sample open through the Gateway on port 8090](../img/gateway.gif)

| Hostname             | Goes to                                                      |
| -------------------- | ------------------------------------------------------------ |
| `poapp.localhost`    | the V2 app (`/odata` goes to the OData server)               |
| `poappv4.localhost`  | the V4 app (`/odata` goes to the OData server)               |
| `booksapp.localhost` | the draft sample (`/odata` goes to its own OData server)     |
| `salesapp.localhost` | the analytics sample (`/odata` goes to its own OData server) |
| `odata.localhost`    | the OData server                                             |

Browsers resolve `*.localhost` to your machine, so there are no hosts-file entries to add.

Kubernetes only describes the routing (the `Gateway` and `HTTPRoute` resources in [components/gateway](../k8s/components/gateway/)); a Gateway API controller does it. That is where the extra requirements come from:

- **A controller.** `make k8s-gateway-controller` installs [Envoy Gateway](https://gateway.envoyproxy.io/), once per cluster.
- **A supported Kubernetes version.** Envoy Gateway v1.9 needs Kubernetes 1.33 to 1.36 ([compatibility matrix](https://gateway.envoyproxy.io/news/releases/matrix/)); on an older cluster its install fails.
- **A way in from your machine.** Envoy serves the Gateway through a `LoadBalancer` Service, which laptop clusters don't provide by themselves.

**On the kind cluster of `make k8s-up`**, `make k8s-up GATEWAY=1` does all of this: the apps are then on http://poapp.localhost:8090/index.html, http://poappv4.localhost:8090/index.html, http://booksapp.localhost:8090/index.html and http://salesapp.localhost:8090/index.html (Envoy on NodePort 30090, mapped to host port 8090). This is also what CI tests.

**On another cluster:**

```sh
make k8s-gateway-controller
make k8s-deploy OVERLAY=gateway
```

- **Docker Desktop**: on port 80, so http://poapp.localhost/index.html
- **minikube**: run `minikube tunnel` in another terminal (it asks for your password to use port 80); then http://poapp.localhost/index.html
- **kind**, or any cluster without a load balancer: the Gateway reports `PROGRAMMED False` (`AddressNotAssigned`) but routes traffic. Forward a port to Envoy and add it to the URLs, e.g. http://poapp.localhost:8888/index.html:

  ```sh
  kubectl -n envoy-gateway-system port-forward service/$(kubectl -n envoy-gateway-system get service \
    -l gateway.envoyproxy.io/owning-gateway-name=fiori -o jsonpath='{.items[0].metadata.name}') 8888:80
  ```

`gatewayclass.yml` is the only file specific to Envoy Gateway; for another implementation, change its `controllerName`.

## Large models

The whole model and its data live in memory. The OData server's memory limit is 1Gi; raise it for bigger models:

```sh
kubectl -n fiori set resources deployment/po-odata-server --limits=memory=2Gi
```

A `startupProbe` gives a large model up to 5 minutes to load before the liveness probe takes over.

Each entity set without a data file gets 20 generated rows ([Mock data](https://github.com/jaravan/odata-prova/blob/main/docs/mock-data.md)). The make variable `MOCK_ROWS` only applies on Docker; here, set it on the Deployment, for example `kubectl -n fiori set env deployment/po-odata-server MOCK_ROWS=0` to turn generation off. Serve your own model with `make k8s-up MODEL=YourSrv`, or `make k8s-deploy MODEL=YourSrv OVERLAY=<the overlay you deployed>` on your own cluster (see [Use your own service](../README.md#use-your-own-service)). Leaving out `OVERLAY` redeploys `overlays/local`, which switches NodePort Services back to ClusterIP.
