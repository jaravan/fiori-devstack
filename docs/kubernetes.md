# Kubernetes

The fastest way in is [`make k8s-up`](../README.md#on-kubernetes): it creates a local kind cluster and deploys everything. This page covers the rest.

- [On kind](#on-kind)
- [Manifests](#manifests)
- [Make targets](#make-targets)
- [On another cluster](#on-another-cluster)
- [Images from a registry](#images-from-a-registry)
- [Gateway](#gateway)
- [Large models](#large-models)
- [Troubleshooting](#troubleshooting)

## On kind

`make k8s-up` creates the kind cluster `fiori`, or reuses it, and deploys `overlays/nodeport`. [k8s/kind-config.yml](../k8s/kind-config.yml) maps the NodePorts to the same ports as Compose:

| App                 | URL                              | Its OData service, through the app               |
| ------------------- | -------------------------------- | ------------------------------------------------ |
| Purchase orders, V2 | http://localhost:8080/index.html | http://localhost:8080/odata/v2/PurchaseOrderSrv/ |
| Purchase orders, V4 | http://localhost:8081/index.html | http://localhost:8081/odata/v4/PurchaseOrderSrv/ |
| Draft sample        | http://localhost:8082/index.html | http://localhost:8082/odata/v4/BooksSrv/         |
| Analytics sample    | http://localhost:8083/index.html | http://localhost:8083/odata/v4/SalesSrv/         |

- Stop Compose first (`make stop-compose`): both use these ports.
- Rerun `make k8s-up` to redeploy after a change.
- `make k8s-up MODEL=YourSrv` serves your own model. The purchase order apps are built for `PurchaseOrderSrv`, so with another model, call the OData endpoints directly or point your own app at them. The samples keep serving `BooksSrv` and `SalesSrv` either way.
- `make k8s-down` deletes the cluster.

## Manifests

The manifests are a [Kustomize](https://kustomize.io/) base with components and overlays. `kubectl` has Kustomize built in (`-k`).

```
k8s/
  kind-config.yml      # the kind cluster of make k8s-up (and CI)
  base/                # namespace fiori
    odata-server/      # a Deployment and a Service for the OData server of MODEL (po-odata-server)
    fiori-app/         # a Deployment and a Service for the V2 app (po-fiori-app)
    fiori-app-v4/      # the same for the V4 app (po-fiori-app-v4): fiori-app with its own names and image
  components/
    draft/             # the draft sample, added by base (remove it there to deploy without it):
      books-db/        #   its PostgreSQL: a StatefulSet with a 1Gi claim, its Service and Secret
      books-odata-server/  # its OData server: odata-server with its own names and model image, 2 replicas on books-db
      books-app/       #   its app (books-fiori-app): fiori-app with its own names and image
    analytics/         # the analytics sample, added by base:
      sales-odata-server/  # its OData server: odata-server with its own names and model image
      sales-app/       #   its app (sales-fiori-app): fiori-app with its own names and image
    gateway/           # one Gateway API entry point, routed by hostname (added by the overlays below)
  overlays/
    local/             # base + the app and model images built locally (imagePullPolicy: Never); ClusterIP Services
    nodeport/          # local + the Services on NodePorts 30081 (V2), 30082 (V4), 30083 (draft), 30085 (analytics), 30080, 30084 and 30086 (OData)
    published/         # base + your own images from GHCR (see Images from a registry)
    gateway/           # local + the Gateway
    nodeport-gateway/  # nodeport + the Gateway, with Envoy on NodePort 30090 (what CI deploys on kind)
```

- Deploy an overlay, not the base.
- Everything goes into the `fiori` namespace. It enforces the [restricted Pod Security Standard](https://kubernetes.io/docs/concepts/security/pod-security-standards/#restricted): every container runs as non-root with a read-only filesystem.
- The samples are on in `components:` of `base`, and in `COMPOSE_PROFILES` in [.env](../.env), where `make` reads them. [Without a sample](template.md#without-a-sample) shows how to turn one off.
- Every overlay pulls the OData server's published image, `ghcr.io/jaravan/odata-prova`. That image has no model: an init container copies one from a model image, built from `models/`, into a shared volume. Unlike a ConfigMap, which caps at 1 MiB, this fits models of any size.

## Make targets

| Target                        | What it does                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `make k8s-up`                 | Creates the kind cluster `fiori` (or reuses it) and deploys `overlays/nodeport`             |
| `make k8s-up GATEWAY=1`       | The same, plus Envoy Gateway and `overlays/nodeport-gateway`                                |
| `make k8s-down`               | Deletes the kind cluster                                                                    |
| `make k8s-deploy`             | Builds the images into the cluster of your current `kubectl` context and deploys an overlay |
| `make k8s-clean`              | Deletes what an overlay created                                                             |
| `make k8s-gateway-controller` | Installs Envoy Gateway, once per cluster                                                    |
| `make opa`                    | Runs the apps' OPA tests against the stack (`GATEWAY=1`: through the Gateway on kind)       |

Variables:

- `OVERLAY` picks the overlay for `k8s-deploy` and `k8s-clean`. Default: `local`.
- `MODEL` picks the folder under `models/` to serve. Default: `PurchaseOrderSrv`.

## On another cluster

`make k8s-deploy` works on Docker Desktop's Kubernetes, minikube (with Docker or containerd) and kind. It builds the images into the cluster of your current `kubectl` context, applies an overlay, and restarts the Deployments, since a rebuild keeps the image tags.

```sh
make k8s-deploy                    # overlays/local: ClusterIP Services, reached with port-forward
make k8s-deploy OVERLAY=nodeport   # or on NodePorts
make k8s-clean                     # deletes the fiori namespace with everything in it
```

You need a recent [`kubectl`](https://kubernetes.io/docs/tasks/tools/) and [Docker](https://docs.docker.com/get-started/get-docker/) with Compose.

### Reaching the apps

With `overlays/local`, forward a port to each app. `make k8s-deploy` prints the commands:

```sh
kubectl -n fiori port-forward svc/po-fiori-app 8080:8080
kubectl -n fiori port-forward svc/po-fiori-app-v4 8081:8080
kubectl -n fiori port-forward svc/books-fiori-app 8082:8080
kubectl -n fiori port-forward svc/sales-fiori-app 8083:8080
kubectl -n fiori port-forward svc/po-odata-server 3000:3000   # optional: each app proxies its OData under /odata/
```

With `overlays/nodeport`, the apps are on node ports 30081 (V2), 30082 (V4), 30083 (draft) and 30085 (analytics). The OData servers are on 30080, 30084 (draft) and 30086 (analytics).

- **Docker Desktop**: http://localhost:30081/index.html, and so on.
- **minikube**: `minikube service -n fiori po-fiori-app --url`, or `po-fiori-app-v4`, `books-fiori-app`, `sales-fiori-app`.
- **kind**: only with `extraPortMappings`, like [k8s/kind-config.yml](../k8s/kind-config.yml) has.
- **Others**: the node IP plus the node port.

For one entry point routed by hostname, see [Gateway](#gateway).

### By hand

These are the steps `make k8s-deploy` runs. `overlays/local` never pulls the images this repo builds (`imagePullPolicy: Never`), so they must be in the cluster's container runtime first, not only in `docker images`:

```sh
docker compose build                                                     # the apps
docker build -t po-odata-model:1.0.0 models                              # the model images
docker build -t books-odata-model:1.0.0 --build-arg MODEL=BooksSrv models
docker build -t sales-odata-model:1.0.0 --build-arg MODEL=SalesSrv models
```

- **Docker Desktop**: nothing more to do. It shares the Docker daemon you built into.
- **minikube with Docker**: run `eval $(minikube docker-env)` first, so the builds go into minikube's daemon.
- **minikube with containerd** (its default): build inside the cluster with `minikube image build` instead (`MINIKUBE_BUILD` in the [Makefile](../Makefile) has the commands), or `minikube image load` the images you built.
- **kind**: `kind load docker-image po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0 books-odata-model:1.0.0 books-fiori-app:1.0.0 sales-odata-model:1.0.0 sales-fiori-app:1.0.0`

Then deploy and check:

```sh
kubectl apply -k k8s/overlays/local   # or k8s/overlays/nodeport
kubectl -n fiori get pods,svc
```

`kubectl delete -k k8s/overlays/local` tears it down.

## Images from a registry

The other overlays need the images built on your machine. For a cluster that can't use local images, such as a shared or cloud one, `overlays/published` pulls them from GHCR. The sample images aren't public, so publish your own:

1. In your copy of the repo, run **Actions > publish > Run workflow** ([publish.yml](../.github/workflows/publish.yml)). It builds the model image of `MODEL` in [.env](../.env), the apps, and the samples' models and apps. It pushes them as `ghcr.io/<your user or org>/<image>:<version>`.
2. New GHCR packages are private. Make them public in their package settings, or give the cluster an [imagePullSecret](https://kubernetes.io/docs/tasks/configure-pod-container/pull-image-private-registry/) for `ghcr.io`.
3. In [k8s/overlays/published/kustomization.yaml](../k8s/overlays/published/kustomization.yaml), replace `your-github-user` with your GitHub user or org, in lowercase. Set `newTag` to the version you published.
4. `kubectl apply -k k8s/overlays/published`

## Gateway

Without a Gateway, each app has its own port. A [Gateway API](https://gateway-api.sigs.k8s.io/) Gateway is one entry point that sends each request to the right app by hostname. On a laptop it adds no features. In a real cluster, it's how many services share one address, hostnames and TLS.

![make k8s-up GATEWAY=1 creates a kind cluster, installs Envoy Gateway and deploys the stack with a Gateway; kubectl shows the Gateway programmed and the routes for poapp.localhost, poappv4.localhost, booksapp.localhost, salesapp.localhost and odata.localhost; the V2 and V4 apps, the draft sample and the analytics sample open through the Gateway on port 8090](../img/gateway.gif)

| Hostname             | Goes to                                                      |
| -------------------- | ------------------------------------------------------------ |
| `poapp.localhost`    | the V2 app (`/odata` goes to the OData server)               |
| `poappv4.localhost`  | the V4 app (`/odata` goes to the OData server)               |
| `booksapp.localhost` | the draft sample (`/odata` goes to its own OData server)     |
| `salesapp.localhost` | the analytics sample (`/odata` goes to its own OData server) |
| `odata.localhost`    | the OData server                                             |

Browsers resolve `*.localhost` to your machine, so there are no hosts-file entries to add.

Kubernetes only describes the routing, in the `Gateway` and `HTTPRoute` resources of [components/gateway](../k8s/components/gateway/). A Gateway API controller does it, which brings three requirements:

- **A controller.** `make k8s-gateway-controller` installs [Envoy Gateway](https://gateway.envoyproxy.io/), once per cluster.
- **A supported Kubernetes version.** Envoy Gateway v1.9 needs Kubernetes 1.33 to 1.36 ([compatibility matrix](https://gateway.envoyproxy.io/news/releases/matrix/)). On an older cluster, its install fails.
- **A way in from your machine.** Envoy serves the Gateway through a `LoadBalancer` Service, which laptop clusters don't provide by themselves.

**On kind**, `make k8s-up GATEWAY=1` does all of this. Envoy is on NodePort 30090, mapped to host port 8090, so the apps are on http://poapp.localhost:8090/index.html, http://poappv4.localhost:8090/index.html, http://booksapp.localhost:8090/index.html and http://salesapp.localhost:8090/index.html. This is also what CI tests.

**On another cluster:**

```sh
make k8s-gateway-controller
make k8s-deploy OVERLAY=gateway
```

- **Docker Desktop**: on port 80, so http://poapp.localhost/index.html
- **minikube**: run `minikube tunnel` in another terminal. It asks for your password to use port 80. Then http://poapp.localhost/index.html
- **kind, or any cluster without a load balancer**: see [Troubleshooting](#troubleshooting).

`gatewayclass.yml` is the only file specific to Envoy Gateway. For another implementation, change its `controllerName`.

`make k8s-clean OVERLAY=gateway` also removes the cluster-wide `GatewayClass`. Envoy Gateway itself stays; `kubectl delete -f` its `install.yaml` (the URL is in `make k8s-gateway-controller`) removes it.

## Large models

The whole model and its data live in memory. The OData server's memory limit is 1Gi. Raise it for bigger models:

```sh
kubectl -n fiori set resources deployment/po-odata-server --limits=memory=2Gi
```

A `startupProbe` gives a large model up to 5 minutes to load before the liveness probe takes over.

Each entity set without a data file gets 20 generated rows ([Mock data](https://github.com/jaravan/odata-prova/blob/main/docs/mock-data.md)). The make variable `MOCK_ROWS` only applies on Docker. Here, set it on the Deployment: `kubectl -n fiori set env deployment/po-odata-server MOCK_ROWS=0` turns generation off.

To serve your own model ([Use your own service](../README.md#use-your-own-service)), run `make k8s-up MODEL=YourSrv`. On another cluster, run `make k8s-deploy MODEL=YourSrv OVERLAY=<the overlay you deployed>`. Leaving out `OVERLAY` deploys `overlays/local`, which switches NodePort Services back to ClusterIP.

## Troubleshooting

- **An app's pod restarts once after a deploy.** nginx in each app resolves its OData server's Service once, at startup, and restarts until that Service exists. The overlay creates everything at once, so this costs at most one restart.
- **A sample's port doesn't answer on kind.** kind fixes the port mappings when it creates the cluster. A cluster created before a sample or a port was added lacks it: `make k8s-down`, then `make k8s-up`.
- **`minikube image load` fails with `blob sha256:... not found`.** That's Docker's containerd image store. Stream each image in instead, e.g. `docker save po-fiori-app:1.0.0 | minikube ssh --native-ssh=false 'docker load'`. `minikube image ls | grep -E 'po-|books-|sales-'` shows what's there.
- **The Gateway shows `PROGRAMMED False` (`AddressNotAssigned`).** The cluster has no load balancer, as on kind outside `make k8s-up GATEWAY=1`. It still routes traffic. Forward a port to Envoy and add it to the URLs, e.g. http://poapp.localhost:8888/index.html:

  ```sh
  kubectl -n envoy-gateway-system port-forward service/$(kubectl -n envoy-gateway-system get service \
    -l gateway.envoyproxy.io/owning-gateway-name=fiori -o jsonpath='{.items[0].metadata.name}') 8888:80
  ```
