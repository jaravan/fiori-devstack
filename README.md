# Fiori DevStack

[![e2e](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml)
[![manifests](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

![make start-compose starts the OData server on a folder with a metadata.xml, two CSV files and a config.json, plus the Fiori Elements apps; the V2 app opens an open purchase order and approves it, and the V4 app shows the same order as approved; the draft sample creates a book; the analytics sample shows revenue by category in a chart above a table grouped by region, then a category tree](img/hero.gif)

A local Fiori development environment: a mock OData backend and Fiori Elements apps (OData V2 and V4, a V4 app with draft, and an analytical V4 app) running as containers on Docker Compose or Kubernetes. Bring your own service and app; no SAP system, BTP account or VPN needed.

- **Your service, from its metadata.** The backend is [odata-prova](https://github.com/jaravan/odata-prova): drop in a service's `metadata.xml` (V2 or V4), and it serves it as V2 and V4 at once, with generated mock data or your own CSV files.
- **Your app, pointed at it.** Change your Fiori app's OData proxy to the server to run it against the mock instead of the real service.
- **The same stack on Compose and Kubernetes.** One command each, with the apps' OPA tests running against both in CI.

Not affiliated with or endorsed by SAP.

## What you can use it for

- **Build the UI before the backend exists.**
- **Test in CI.** Run your app's OPA or e2e tests against the mock service, as this repo's own CI does.
- **Move an app from V2 to V4.** Both protocols share one data store, so you can build the V4 app next to the V2 one and compare them, as the two purchase order apps do.
- **Build draft apps.** Create, Edit, Save and Discard work against the mock as on a CAP or RAP backend, as the draft sample shows.
- **Build analytical apps.** Charts, grouped tables with totals and tree tables get their aggregates and hierarchies from the mock, as the analytics sample shows.
- **Demo or teach** with predictable data that a restart resets.
- **Start your own project** from it: it's a GitHub template, see [below](#start-a-project-from-it).

## Quick start

Needs Docker and `make` (see [Requirements](#requirements)).

```sh
make start-compose
```

This starts the OData server with the sample purchase order service, a V2 and a V4 Fiori Elements app for it, the draft sample: a V4 app for books with its own server, on a draft-enabled CAP service ([frontend/booksapp](frontend/booksapp/README.md)), and the analytics sample: a V4 Analytical List Page and tree table for sales, also with its own server ([frontend/salesapp](frontend/salesapp/README.md)):

| What             | URL                                              |
| ---------------- | ------------------------------------------------ |
| Fiori app V2     | http://localhost:8080/index.html                 |
| Fiori app V4     | http://localhost:8081/index.html                 |
| Draft sample     | http://localhost:8082/index.html                 |
| Analytics sample | http://localhost:8083/index.html                 |
| Category tree    | http://localhost:8083/index.html#Categories      |
| OData V2         | http://localhost:3000/odata/v2/PurchaseOrderSrv/ |
| OData V4         | http://localhost:3000/odata/v4/PurchaseOrderSrv/ |
| Draft OData      | http://localhost:8082/odata/v4/BooksSrv/         |
| Analytics OData  | http://localhost:8083/odata/v4/SalesSrv/         |

`make stop-compose` stops it. The draft sample keeps its books in a PostgreSQL database, so they're still there on the next start; `make reset-books` deletes them and goes back to the sample data ([Its data](models/BooksSrv/README.md#its-data)).

### Only the server

`make odata-up` starts just the OData server (`make odata-down` stops it):

```sh
curl "http://localhost:3000/odata/v2/PurchaseOrderSrv/PurchaseOrderSet('4500000001')?\$expand=Items"
curl "http://localhost:3000/odata/v4/PurchaseOrderSrv/PurchaseOrderSet('4500000001')?\$expand=Items(\$select=ItemPosition,Material)"
```

Without Docker, `make start-odata` runs the server with `npx` (Node.js 22 or later).

## Requirements

| What                                                                                                                                   | Needed for                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [Docker](https://docs.docker.com/get-started/get-docker/): Engine 25 or later with Compose 2.20.2 or later (any recent Docker Desktop) | Running the stack, on Compose or Kubernetes                                    |
| `make`                                                                                                                                 | The one-command targets (`make start-compose`, `make odata-up`, `make k8s-up`) |
| Internet access                                                                                                                        | The Fiori apps, which load UI5 from SAP's CDN. The OData server works offline. |
| Free ports 3000, 8080, 8081, 8082 and 8083                                                                                             | The OData server, the V2 app, the V4 app, the draft sample and the analytics sample |
| [`kubectl`](https://kubernetes.io/docs/tasks/tools/) and [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation)          | Only for [Kubernetes](#on-kubernetes)                                          |
| Node.js 22 with Corepack                                                                                                               | Only to run the server or the apps without Docker                              |

That's all on macOS and Linux. On Windows, use WSL, since the Makefile needs a POSIX shell.

## Use your own service

Add a folder under `models/`:

```
models/YourSrv/
  metadata.xml         # the service's $metadata, V2 or V4
  data/                # optional, one file per entity set (the others get mock data)
    YourEntitySet.csv  # header row, ; or , separated (JSON also works)
```

```sh
make odata-up MODEL=YourSrv
```

The folder name becomes the service name: `/odata/v2/YourSrv/` and `/odata/v4/YourSrv/`. Writes are kept in memory until a restart resets them.

[models/PurchaseOrderSrv](models/PurchaseOrderSrv/), the service of the sample apps, is a working example. odata-prova's [examples](https://github.com/jaravan/odata-prova/tree/main/examples) has more, such as Northwind and TripPin: copy one into `models/` to try it.

Navigations the server can't join are disabled and logged at startup; the rest of the service still works.

### Mock data

Each entity set without a data file gets 20 generated rows, the same ones on every start. They fit the metadata, and their foreign keys point at real rows, so navigation and `$expand` work (see odata-prova's [Mock data](https://github.com/jaravan/odata-prova/blob/main/docs/mock-data.md)). This is decided per entity set, so you can write files for some sets and let the rest be generated.

`make odata-up MODEL=YourSrv MOCK_ROWS=50` changes the row count, and `MOCK_ROWS=0` turns generation off. A data file with only a header row keeps its entity set empty.

To edit the generated data, write it to files:

```sh
make odata-up MODEL=YourSrv      # look at the generated data in your app
make mock-data MODEL=YourSrv     # write it to models/YourSrv/data/
# edit the files: realistic names, the statuses you need to test, edge cases
make odata-up MODEL=YourSrv      # serves your edited files
```

`make mock-data` writes the same rows the server generates, as CSV files (JSON for complex values), and only for entity sets without a data file; it never overwrites one. From then on the server loads those files instead of generating. Delete a file to have that entity set generated again.

## Use your own app

Start the server with your service (`make odata-up MODEL=YourSrv`) and point your app's backend at it. In a Fiori tools app, that's the `fiori-tools-proxy` backend in `ui5.yaml`, where `pathReplace` maps the path your app requests to the server's, so the app itself doesn't change:

```yaml
backend:
  - path: /sap/opu/odata/sap/YourSrv
    pathReplace: /odata/v2/YourSrv
    url: http://localhost:3000
```

Use `/odata/v4/YourSrv` for a V4 app. [frontend/poapp](frontend/poapp/ui5.yaml) is set up this way, minus the `pathReplace`, since it already requests `/odata/...`. The server also sends CORS headers, so apps can call it directly.

The server serves only the service and its `$metadata`. Annotations your app loads from the system's catalog service (an `IWFND/CATALOGSERVICE` data source in `manifest.json`) aren't available; annotation files in the app work as usual.

## Start a project from it

This repo is a GitHub template: **Use this template** gives you a copy where you swap the sample service and apps for yours, and keep the Compose and Kubernetes setup and the CI that runs your app's OPA tests on both. [docs/template.md](docs/template.md) walks through it.

## The OData server

The backend is [odata-prova](https://github.com/jaravan/odata-prova), used as its published image `ghcr.io/jaravan/odata-prova` (its version is pinned in [.env](.env) and [k8s/base/kustomization.yaml](k8s/base/kustomization.yaml)). It supports reads and writes, the common query options and `$batch`, and actions and functions on both protocols. A model's `config.json` can say what an operation changes; in the sample apps, Approve sets an order's status to Approved ([config.json](models/PurchaseOrderSrv/config.json)). Draft-enabled services (`Common.DraftRoot`, from CAP or RAP) get the Fiori Elements create and edit flows, as in the draft sample ([models/BooksSrv](models/BooksSrv/README.md)). The data lives in memory, unless the server is given a database to keep it in: the draft sample's server keeps it in PostgreSQL (`books-db`), and on Kubernetes runs two replicas on it. V4's `$apply` gives Fiori Elements its aggregates (charts, and grouped tables with totals) and its tree tables' recursive hierarchies, as in the analytics sample ([models/SalesSrv](models/SalesSrv/README.md)). Entity sets with optimistic concurrency (`Core.OptimisticConcurrency`, or V2's `ConcurrencyMode="Fixed"`) get ETags, and a change sent with a stale one is rejected with a `412` (see odata-prova's [ETags](https://github.com/jaravan/odata-prova/blob/main/docs/odata-support.md#etags)).

Derived values aren't recalculated: deleting an item leaves its order's total as it was, since the server stores what it's sent and has no business logic. SAP's fe-mockserver behaves the same unless you write hooks for it.

See odata-prova's [README](https://github.com/jaravan/odata-prova#readme) for the details, and for how it compares with the fe-mockserver and CAP. For quick UI work inside a single app, the fe-mockserver is still simpler (`yarn start-mock` in [frontend/poapp](frontend/poapp/)).

## On Kubernetes

![make k8s-up creates a local kind cluster and deploys the OData servers and the Fiori apps; kubectl shows the running pods and NodePort Services; the V2 app on localhost:8080 lists the purchase orders, the V4 app on localhost:8081 opens one, the draft sample on 8082 opens a book, and the analytics sample on 8083 shows its chart and grouped table](img/stack.gif)

The stack also runs on a local [kind](https://kind.sigs.k8s.io/) cluster:

```sh
make k8s-up     # creates or reuses the cluster and deploys; make k8s-down deletes it
```

The apps use the same URLs as with Compose, so stop one before starting the other. The OData servers are reached through the apps: http://localhost:8080/odata/v2/PurchaseOrderSrv/, http://localhost:8081/odata/v4/PurchaseOrderSrv/ and, for the draft and analytics samples, http://localhost:8082/odata/v4/BooksSrv/ and http://localhost:8083/odata/v4/SalesSrv/. Rerun `make k8s-up` to redeploy after a change, or `make k8s-up MODEL=YourSrv` to serve your own model. The purchase order apps are built for `PurchaseOrderSrv`; with another model, call the OData endpoints directly or point your own app at them. The draft and analytics samples keep serving `BooksSrv` and `SalesSrv` either way. A cluster created before a sample was added has no port for it (8082 for the draft sample, 8083 for the analytics sample): `make k8s-down`, then `make k8s-up`.

`make k8s-up GATEWAY=1` adds a Gateway API entry point, and the Kustomize overlays also run on minikube or Docker Desktop. See [docs/kubernetes.md](docs/kubernetes.md).

## What's inside

- [models](models/) - the services the server can serve, and the image that brings one into Kubernetes
- [frontend/poapp](frontend/poapp/README.md) - the Fiori Elements purchase order app on OData V2
- [frontend/poappv4](frontend/poappv4/README.md) - the same app on OData V4 (`sap.fe`)
- [frontend/booksapp](frontend/booksapp/README.md) - the draft sample: a V4 app for books with Create, Edit, Save and Discard, on its own server and model ([models/BooksSrv](models/BooksSrv/README.md))
- [frontend/salesapp](frontend/salesapp/README.md) - the analytics sample: a V4 Analytical List Page (a chart and a grouped table with totals) and a tree table, on its own server and model ([models/SalesSrv](models/SalesSrv/README.md))
- [k8s](k8s/) - Kustomize manifests: a base, plus overlays for local, NodePort, your own published images and a Gateway ([docs/kubernetes.md](docs/kubernetes.md))

## Tests and CI

On every push, CI runs the apps' OPA tests (the draft sample's go through Create, Edit, Save and Discard, the analytics sample's through the chart, the grouped table and the tree table) against `make start-compose` and against `make k8s-deploy` on a kind cluster, once through the NodePorts and once through the Gateway ([e2e.yml](.github/workflows/e2e.yml)). The manifests are checked with kubeconform and kube-linter ([manifests.yml](.github/workflows/manifests.yml)). The server's own tests run in [odata-prova](https://github.com/jaravan/odata-prova).

To run the OPA tests locally against a running stack:

```sh
npx ui5-test-runner@5.14.2 --url http://localhost:8080/test/integration/opaTests.qunit.html --url http://localhost:8081/test/integration/opaTests.qunit.html --url http://localhost:8082/test/integration/opaTests.qunit.html --url http://localhost:8083/test/integration/opaTests.qunit.html
```

## Contributing

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
