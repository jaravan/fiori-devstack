# Fiori DevStack

[![e2e](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml)
[![odata-server tests](https://github.com/jaravan/fiori-devstack/actions/workflows/odata-server-tests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/odata-server-tests.yml)
[![manifests](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

![make start-compose starts the OData server, serving a folder that holds a metadata.xml and two CSV files, and two Fiori Elements apps; the V2 app lists the purchase orders and opens one with its items, then the V4 app opens the same purchase order from the same data](img/hero.gif)

A Fiori development environment that runs locally: a mock OData backend and two Fiori Elements apps against it, one on OData V2 and one on V4, as containers on Docker Compose or Kubernetes. Bring your own service and your own app. No SAP system, no BTP account, no VPN.

- **Your service, from its metadata.** Drop in its `metadata.xml` (V2 or V4) and some CSV files, and the server serves it as both V2 and V4, from the same data. No project or code around it. Its tests load the metadata of Northwind and TripPin unmodified.
- **Your app, pointed at it.** Change your Fiori app's OData proxy to the server, and it runs against your mock service instead of the real one.

Not affiliated with or endorsed by SAP.

## What you can use it for

- **Build the UI before the backend exists.**
- **Test in CI.** Run your app's OPA or e2e tests against the mock service, as this repo's own CI does.
- **Move an app from V2 to V4.** The same service is served both ways, from the same data, so you can build the V4 app next to the V2 one and compare. The two sample apps do exactly that.
- **Demo or teach** with the same data every time, and reset it with a restart.

## Quick start

Needs Docker and `make` (see [Requirements](#requirements)).

```sh
make start-compose
```

This starts the OData server with the sample purchase order service, and two Fiori Elements apps for it, one on OData V2 and one on V4:

| What         | URL                                              |
| ------------ | ------------------------------------------------ |
| Fiori app V2 | http://localhost:8080/index.html                 |
| Fiori app V4 | http://localhost:8081/index.html                 |
| OData V2     | http://localhost:3000/odata/v2/PurchaseOrderSrv/ |
| OData V4     | http://localhost:3000/odata/v4/PurchaseOrderSrv/ |

`make stop-compose` stops it.

### Only the server

`make odata-up` starts just the OData server (`make odata-down` stops it):

```sh
curl "http://localhost:3000/odata/v2/PurchaseOrderSrv/PurchaseOrderSet('4500000001')?\$expand=Items"
curl "http://localhost:3000/odata/v4/PurchaseOrderSrv/PurchaseOrderSet('4500000001')?\$expand=Items(\$select=ItemPosition,Material)"
```

Without Docker: `cd odata-server && yarn install && yarn start`.

## Requirements

| What                                                                                                                                   | Needed for                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [Docker](https://docs.docker.com/get-started/get-docker/): Engine 25 or later with Compose 2.20.2 or later (any recent Docker Desktop) | Running the stack, on Compose or Kubernetes                                    |
| `make`                                                                                                                                 | The one-command targets (`make start-compose`, `make odata-up`, `make k8s-up`) |
| Internet access                                                                                                                        | The Fiori apps, which load UI5 from SAP's CDN. The OData server works offline. |
| Free ports 3000, 8080 and 8081                                                                                                         | The OData server, the V2 app and the V4 app                                    |
| [`kubectl`](https://kubernetes.io/docs/tasks/tools/) and [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation)          | Only for [Kubernetes](#on-kubernetes)                                          |
| Node.js 22 with Corepack                                                                                                               | Only to run the server or the apps without Docker                              |

On macOS and Linux that's all. On Windows, use WSL: the Makefile needs a POSIX shell.

## Use your own service

Add a folder under `models/`:

```
models/YourSrv/
  metadata.xml         # the service's $metadata, V2 or V4
  data/                # optional, one file per entity set
    YourEntitySet.csv  # header row, ; or , separated (JSON also works)
```

```sh
make odata-up MODEL=YourSrv
```

The folder name is the service name: `/odata/v2/YourSrv/` and `/odata/v4/YourSrv/`. Entity sets without a data file start empty. Writes are kept in memory, and a restart resets the data to the files.

`models/` has two examples: [PurchaseOrderSrv](models/PurchaseOrderSrv/) (a V2 document) and [Northwind](models/Northwind/) (a V4 document, try `MODEL=Northwind`). Northwind: metadata from [OData.org](https://services.odata.org), sample data © Microsoft, MIT License.

Navigations the server can't join are disabled and logged at startup, and the rest of the service still works.

## Use your own app

Start the server with your service (`make odata-up MODEL=YourSrv`), and point your app's backend at it. In a Fiori tools app, that's the `fiori-tools-proxy` backend in `ui5.yaml`. `pathReplace` maps the path your app requests to the server's, so the app itself doesn't change:

```yaml
backend:
  - path: /sap/opu/odata/sap/YourSrv
    pathReplace: /odata/v2/YourSrv
    url: http://localhost:3000
```

Use `/odata/v4/YourSrv` for a V4 app. [frontend/poapp](frontend/poapp/ui5.yaml) is set up this way, without the `pathReplace`, since it already requests `/odata/...`. The server also sends CORS headers, so an app that calls it directly works too.

The server serves the service and its `$metadata`, nothing else from the SAP system. Annotations your app loads from the system's catalog service (an `IWFND/CATALOGSERVICE` data source in `manifest.json`) aren't there; annotation files in the app itself work as usual.

## What the server supports

Reads and writes, and `$filter`, `$orderby`, `$top`, `$skip`, `$select`, `$expand` (with nested V4 options), `$count`, `$search` and `$batch` with changesets, on both protocols. Complex types, enums, collections and inheritance, with V2 equivalents where V2 has no such thing.

Not yet: function imports (V2) and actions and functions (V4), drafts, ETags, `$apply` and server-driven paging. The details and the architecture are in the [odata-server README](odata-server/README.md).

## Why not the fe-mockserver or CAP?

- **[fe-mockserver](https://github.com/SAP/open-ux-odata)** is built to run as middleware inside `ui5 serve`, next to the app that hosts it. Its core can be mounted in your own Express server, but SAP documents it as not meant to be used directly. Here the backend is its own container that any app, pipeline, or test can share. fe-mockserver does support drafts, which this server doesn't yet.
- **[CAP](https://cap.cloud.sap/)** can mock a service too: `cds import` converts its `metadata.xml` to CDS, and `cds watch` serves it with CSV data. That means setting up a CAP project around it. Here the file is used as it is, with no project and no code, and served as V2 and V4 at once.

For quick UI work inside a single app, the fe-mockserver is still the simpler choice (`yarn start-mock` in [frontend/poapp](frontend/poapp/)).

## On Kubernetes

![make k8s-up creates a local kind cluster and deploys the OData server and both Fiori apps; kubectl shows the pods running and the NodePort Services; the V2 app on localhost:8080 and then the V4 app on localhost:8081 open the same purchase order](img/stack.gif)

The same stack runs on a local [kind](https://kind.sigs.k8s.io/) cluster.

```sh
make k8s-up     # creates the cluster (or reuses it) and deploys and make k8s-down deletes it
```

The apps are on the same URLs as with Compose, so stop one before starting the other. The OData server is reached through the apps: http://localhost:8080/odata/v2/PurchaseOrderSrv/ and http://localhost:8081/odata/v4/PurchaseOrderSrv/. Run `make k8s-up` again after a change to redeploy, and `make k8s-up MODEL=YourSrv` to serve your own model. The apps are built for `PurchaseOrderSrv`; with another model, call the OData endpoints directly or point your own app at them.

`make k8s-up GATEWAY=1` puts a Gateway API entry point in front, and the manifests are Kustomize overlays that also run on minikube or Docker Desktop. See [docs/kubernetes.md](docs/kubernetes.md).

## What's inside

- [odata-server](odata-server/README.md) - the mock OData V2/V4 server
- [models](models/) - the services the server can serve
- [frontend/poapp](frontend/poapp/README.md) - the Fiori Elements purchase order app on OData V2
- [frontend/poappv4](frontend/poappv4/README.md) - the same app on OData V4 (`sap.fe`), against the same server and data
- [k8s](k8s/) - Kustomize manifests: a base, overlays for local, NodePort, published images and a Gateway ([docs/kubernetes.md](docs/kubernetes.md))

## Tests and CI

On every push, CI runs both apps' OPA tests against `make start-compose`, and against `make k8s-deploy` on a kind cluster, where they run once through the NodePorts and once through the Gateway ([e2e.yml](.github/workflows/e2e.yml)). The manifests are checked with kubeconform and kube-linter ([manifests.yml](.github/workflows/manifests.yml)), and the server has its own test suite ([odata-server-tests.yml](.github/workflows/odata-server-tests.yml)).

To run the OPA tests locally against a running stack:

```sh
npx ui5-test-runner@5.14.1 --url http://localhost:8080/test/integration/opaTests.qunit.html --url http://localhost:8081/test/integration/opaTests.qunit.html
```

## Contributing

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
