# Fiori DevStack

[![e2e](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml)
[![odata-server tests](https://github.com/jaravan/fiori-devstack/actions/workflows/odata-server-tests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/odata-server-tests.yml)
[![manifests](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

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

`make k8s-up GATEWAY=1` also puts a [Gateway](docs/kubernetes.md#gateway) in front, one entry point that routes by hostname: http://poapp.localhost:8090/index.html and http://poappv4.localhost:8090/index.html. It installs Envoy Gateway first, so it takes a minute or two longer.

Without Kubernetes, `make start-compose` runs the same stack on Docker Compose, on the same ports (stop it with `make stop-compose`). Use one or the other: both need ports 8080 and 8081.

On your own cluster (minikube, Docker Desktop, ...), see [docs/kubernetes.md](docs/kubernetes.md).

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

# Kubernetes (the make k8s-up cluster; builds the model into an image, so there is no size limit)
make k8s-up MODEL=YourSrv
```

The Fiori apps in this repo are built for `PurchaseOrderSrv`. With another model, call the OData endpoints directly or point your own app at them.

Navigations the server can't join are disabled and logged at startup, and the rest of the service still works. For large models, see [docs/kubernetes.md](docs/kubernetes.md#large-models). File naming and supported features are in the [odata-server README](odata-server/README.md).

## What's inside

- [odata-server](odata-server/README.md) - the mock OData V2/V4 server
- [frontend/poapp](frontend/poapp/README.md) - the Fiori Elements purchase order app on OData V2
- [frontend/poappv4](frontend/poappv4/README.md) - the same app on OData V4 (`sap.fe`), against the same server and data
- [models](models/) - the services the server can serve
- [k8s](k8s/) - Kustomize manifests: a base, overlays for local, NodePort, published images and a Gateway ([docs/kubernetes.md](docs/kubernetes.md))

Both apps are served by nginx, which proxies `/odata/` to the OData server and `/resources/` to the UI5 CDN.

## Tests and CI

On every push, CI runs both apps' OPA tests against `make start-compose`, and against `make k8s-deploy` on a kind cluster, where they run once through the NodePorts and once through the Gateway ([e2e.yml](.github/workflows/e2e.yml)). The manifests are checked with kubeconform and kube-linter ([manifests.yml](.github/workflows/manifests.yml)), and the server has its own test suite ([odata-server-tests.yml](.github/workflows/odata-server-tests.yml)).

To run the OPA tests locally against a running stack:

```sh
npx ui5-test-runner@5.14.1 --url http://localhost:8080/test/integration/opaTests.qunit.html --url http://localhost:8081/test/integration/opaTests.qunit.html
```

## Contributing

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
