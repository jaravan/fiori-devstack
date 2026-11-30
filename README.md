# Fiori DevStack

[![e2e](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml)
[![manifests](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

![The models folder holds one folder per service, each with its metadata.xml and data; make start-compose starts the OData servers on them, the Fiori Elements apps and a launchpad with every app as a tile; from the launchpad, the V2 app finds an open purchase order, edits its quantity as a draft, saves it and approves it; the V4 app shows the same order as approved, with its new quantity; the analytics sample's chart has moved its value from Open to Approved, and its tree table expands the material groups; in the Books app, leaving a changed draft asks whether to save, keep or discard it, and the kept draft stays in the list](img/hero.gif)

A local Fiori development environment: a mock OData backend and Fiori Elements apps, running as containers on Docker Compose or Kubernetes. Bring your own service and app. No SAP system, BTP account or VPN needed.

- **Your service, from its metadata.** Drop in a service's `metadata.xml`, V2 or V4. The server, [odata-prova](https://github.com/jaravan/odata-prova), serves it as V2 and V4 at once, with generated mock data or your own CSV files.
- **Your app, pointed at it.** Change your Fiori app's OData proxy to the server. The app itself stays the same.
- **The same stack on Compose and Kubernetes.** One command each. CI runs the apps' OPA tests on both.

Not affiliated with or endorsed by SAP.

## What you can use it for

- **Build the UI before the backend exists.**
- **Test in CI.** Run your app's OPA or e2e tests against the mock, as this repo's CI does.
- **Move an app from V2 to V4.** Both protocols share one data store, so a V2 and a V4 app show the same data side by side.
- **Build draft apps.** Create, Edit, Save and Discard work as on a CAP or RAP backend.
- **Build analytical apps.** Charts and grouped tables with totals get their aggregates from the mock, and tree tables their hierarchies.
- **Demo or teach** with predictable data that a restart resets.
- **Start your own project** from it. It's a GitHub template, see [below](#start-a-project-from-it).

## Quick start

You need Docker and `make` (see [Requirements](#requirements)).

```sh
make start-compose   # make stop-compose stops it
```

| App                 | URL                                                      | What it shows                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purchase orders, V2 | http://localhost:8080/index.html                         | A draft-enabled List Report and Object Page: Create, Edit, Save and Discard, and Approve                                                                                                    |
| Purchase orders, V4 | http://localhost:8081/index.html                         | The same app on V4 (`sap.fe`), on the same data                                                                                                                                             |
| Analytics sample    | http://localhost:8082/index.html                         | An Analytical List Page on the same orders: a chart above a grouped table with totals, and a tree table of material groups at `#MaterialGroupSet` ([spendapp](frontend/spendapp/README.md)) |
| Draft sample        | http://localhost:8083/test/flpSandbox.html#booksapp-tile | Create, Edit, Save and Discard, in a sandbox launchpad so leaving an edited draft asks Save / Keep Draft / Discard Draft ([booksapp](frontend/booksapp/README.md))                          |
| Launchpad           | http://localhost:8084/                                   | Every app above as a tile, each opening the app from its own container ([Add an app](docs/adding-an-app.md#the-launchpad))                                                                  |

The purchase order apps and the analytics sample share one server, at http://localhost:3000/odata/v2/PurchaseOrderSrv/ and http://localhost:3000/odata/v4/PurchaseOrderSrv/: approve an order in the V2 app, and the V4 app shows it as approved while the analytics chart moves its value from Open to Approved. The draft sample has its own server, reached through its app: http://localhost:8083/odata/v4/BooksSrv/.

Purchase orders reset on every restart. The draft sample keeps its books in PostgreSQL, so they survive one; `make reset-books` goes back to the sample data ([Its data](models/BooksSrv/README.md#its-data)). To run without a sample, see [Without a sample](docs/template.md#without-a-sample).

### Only the server

`make odata-up` starts just the OData server, and `make odata-down` stops it:

```sh
curl "http://localhost:3000/odata/v2/PurchaseOrderSrv/PurchaseOrderSet(PurchaseOrderId='4500000001',IsActiveEntity=true)?\$expand=Items"
curl "http://localhost:3000/odata/v4/PurchaseOrderSrv/PurchaseOrderSet(PurchaseOrderId='4500000001',IsActiveEntity=true)?\$expand=Items(\$select=ItemPosition,Material)"
```

Without Docker, `make start-odata` runs the server with `npx` (Node.js 22 or later).

## Requirements

- [Docker](https://docs.docker.com/get-started/get-docker/): Engine 25 or later with Compose 2.20.2 or later. Any recent Docker Desktop has both.
- `make`. On Windows, use WSL, since the Makefile needs a POSIX shell.
- Internet access, for the apps: they load UI5 from SAP's CDN. The OData server works offline.
- Free ports 3000 and 8080 to 8084.
- For Kubernetes only: [`kubectl`](https://kubernetes.io/docs/tasks/tools/) and [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation).
- To run the server or the apps without Docker only: Node.js 22 with Corepack.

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

The folder name is the service name: `/odata/v2/YourSrv/` and `/odata/v4/YourSrv/`. Writes stay in memory until a restart.

- [models/PurchaseOrderSrv](models/PurchaseOrderSrv/) is a working example. odata-prova's [examples](https://github.com/jaravan/odata-prova/tree/main/examples) has more, such as Northwind and TripPin: copy one into `models/` to try it.
- A navigation the server can't join is disabled and logged at startup. The rest of the service still works.

### Mock data

Each entity set without a data file gets 20 generated rows, the same ones on every start. They fit the metadata, and their foreign keys point at real rows, so navigation and `$expand` work ([Mock data](https://github.com/jaravan/odata-prova/blob/main/docs/mock-data.md)).

- `MOCK_ROWS=50` changes the row count, and `MOCK_ROWS=0` turns generation off: `make odata-up MODEL=YourSrv MOCK_ROWS=50`.
- A data file with only a header row keeps its entity set empty.

To edit the generated data, write it to files:

```sh
make odata-up MODEL=YourSrv      # look at the generated data in your app
make mock-data MODEL=YourSrv     # write it to models/YourSrv/data/
# edit the files: realistic names, the statuses you need to test, edge cases
make odata-up MODEL=YourSrv      # serves your edited files
```

`make mock-data` writes the rows the server generates, as CSV (JSON for complex values). It only writes files for entity sets that don't have one, and never overwrites. Delete a file to have that entity set generated again.

## Use your own app

Start the server with your service (`make odata-up MODEL=YourSrv`) and point your app's backend at it. In a Fiori tools app, that's the `fiori-tools-proxy` backend in `ui5.yaml`. `pathReplace` maps the path your app requests to the server's, so the app stays the same:

```yaml
backend:
  - path: /sap/opu/odata/sap/YourSrv
    pathReplace: /odata/v2/YourSrv
    url: http://localhost:3000
```

- Use `/odata/v4/YourSrv` for a V4 app.
- [frontend/poapp](frontend/poapp/ui5.yaml) is set up this way, without `pathReplace`, since it already requests `/odata/...`.
- The server also sends CORS headers, so apps can call it directly.
- The server serves only the service and its `$metadata`. Annotations from the system's catalog service (an `IWFND/CATALOGSERVICE` data source in `manifest.json`) aren't available. Annotation files in the app work as usual.

## Add an app

Put a Fiori app in a folder under `frontend/`, as it is, and run:

```sh
make add-app APP=yourapp
```

It adds the app to Compose, Kubernetes, the Gateway and CI, and as a tile in the launchpad. The app needs no changes and keeps its own URL. [docs/adding-an-app.md](docs/adding-an-app.md) covers what it needs and what it changes.

## Start a project from it

This repo is a GitHub template. **Use this template** gives you a copy to swap the sample service and apps for yours. You keep the Compose and Kubernetes setup, and the CI that runs your app's OPA tests on both. [docs/template.md](docs/template.md) walks through it.

## The OData server

The backend is [odata-prova](https://github.com/jaravan/odata-prova), as its published image `ghcr.io/jaravan/odata-prova`. Its version is pinned in [.env](.env) and [k8s/base/kustomization.yaml](k8s/base/kustomization.yaml). What the sample apps use:

- Reads, writes, the common query options and `$batch`, on both protocols.
- Actions and functions. A model's `config.json` can say what one changes: in the sample, Approve sets an order's status to Approved ([config.json](models/PurchaseOrderSrv/config.json)).
- Draft, for services with `Common.DraftRoot` from CAP or RAP: the purchase orders as RAP publishes them in V2 ([metadata.xml](models/PurchaseOrderSrv/metadata.xml)), and the books as CAP does in V4 ([models/BooksSrv](models/BooksSrv/README.md)). A new order gets the next number, `4500000061` after `4500000060`.
- V4's `$apply`: aggregates for charts and grouped tables, and recursive hierarchies for tree tables, as the service declares them (`Aggregation.ApplySupported` and `RecursiveHierarchy` in [models/PurchaseOrderSrv/metadata.xml](models/PurchaseOrderSrv/metadata.xml)).
- ETags, for entity sets with optimistic concurrency (`Core.OptimisticConcurrency`, or V2's `ConcurrencyMode="Fixed"`). A change with a stale one gets a `412` ([ETags](https://github.com/jaravan/odata-prova/blob/main/docs/odata-support.md#etags)).
- Data in memory, or in a database. The draft sample's server keeps it in PostgreSQL (`books-db`), and runs two replicas on it on Kubernetes.

The server has no business logic, so derived values aren't recalculated: deleting an item leaves its order's total as it was, and a new order has no total, and no status until it's approved. SAP's fe-mockserver behaves the same unless you write hooks for it.

For quick UI work inside a single app, the fe-mockserver is still simpler (`yarn start-mock` in [frontend/poapp](frontend/poapp/)). odata-prova's [README](https://github.com/jaravan/odata-prova#readme) compares it with the fe-mockserver and CAP.

## On Kubernetes

![make k8s-up creates a local kind cluster and deploys the OData servers, the Fiori apps and the launchpad; kubectl shows the running pods and NodePort Services; the launchpad on localhost:8084 opens the V4 app and one of its orders, the analytics sample's chart and the Books app](img/stack.gif)

```sh
make k8s-up     # creates or reuses a local kind cluster and deploys; make k8s-down deletes it
```

- The apps are on the same URLs as with Compose, so stop one before starting the other.
- The OData servers are reached through the apps, e.g. http://localhost:8080/odata/v2/PurchaseOrderSrv/.
- Rerun `make k8s-up` to redeploy after a change, or `make k8s-up MODEL=YourSrv` to serve your own model.
- `make k8s-up GATEWAY=1` adds a Gateway API entry point.

[docs/kubernetes.md](docs/kubernetes.md) covers the rest: the manifests, the Gateway, minikube and Docker Desktop, and images from a registry.

## What's inside

- [models](models/) - the services the server can serve, and the image that brings one into Kubernetes
- [frontend/poapp](frontend/poapp/README.md) - the purchase order app on OData V2
- [frontend/poappv4](frontend/poappv4/README.md) - the same app on OData V4 (`sap.fe`)
- [frontend/spendapp](frontend/spendapp/README.md) - the analytics sample: an Analytical List Page on the purchase orders, on OData V4
- [frontend/booksapp](frontend/booksapp/README.md) - the draft sample, on [models/BooksSrv](models/BooksSrv/README.md)
- [frontend/launchpad](frontend/launchpad/) - the launchpad, with every app as a tile ([docs/adding-an-app.md](docs/adding-an-app.md))
- [scripts/add-app.mjs](scripts/add-app.mjs) - `make add-app`, which adds an app to the stack
- [k8s](k8s/) - Kustomize manifests: a base, the samples and the Gateway as components, and overlays ([docs/kubernetes.md](docs/kubernetes.md))

## Tests and CI

On every push, CI runs the apps' OPA tests on `make start-compose`, and on a kind cluster through the NodePorts and through the Gateway ([e2e.yml](.github/workflows/e2e.yml)). The analytics sample's tests go through the chart, the grouped table and the tree table. The draft sample's go through Create, Edit, Save and Discard. kubeconform and kube-linter check the manifests ([manifests.yml](.github/workflows/manifests.yml)). The server's own tests run in [odata-prova](https://github.com/jaravan/odata-prova).

To run the OPA tests against a running stack:

```sh
make opa           # make opa GATEWAY=1 after make k8s-up GATEWAY=1
```

## Contributing

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
