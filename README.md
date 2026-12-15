# Fiori DevStack

[![e2e](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml)
[![manifests](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

![The models folder holds one folder per service, each with its metadata.xml and data; make start-compose starts the OData servers on them, the Fiori Elements apps and a launchpad with every app as a tile; from the launchpad, the V2 app finds an open purchase order, edits its quantity as a draft, saves it and approves it; the V4 app shows the same order as approved, with its new quantity; the analytics sample's chart has moved its value from Open to Approved, and its tree table expands the material groups; in the Books app, leaving a changed draft asks whether to save, keep or discard it, and a kept draft stays in PostgreSQL, marked as a draft in the list](img/hero.gif)

Your own little Fiori landscape, right on your laptop. A mock OData backend, Fiori Elements apps and a launchpad, all in containers on Docker Compose or Kubernetes. No SAP system, no BTP account, no VPN.

- **Bring your service.** Drop in its `metadata.xml`, V2 or V4, and [odata-prova](https://github.com/jaravan/odata-prova) serves it as both, with mock data or your own CSV files.
- **Bring your app.** Point its OData proxy at the server. Nothing else changes.
- **Open it from a launchpad.** Every app is a tile, as in a real system, and one command adds yours.
- **Run it anywhere.** One command for Compose, one for Kubernetes. CI tests the apps on both.

Not affiliated with or endorsed by SAP.

## What it's good for

- **Building the UI before the backend exists.**
- **Testing in CI**, with your app's OPA or e2e tests against the mock.
- **Moving an app from V2 to V4.** Both protocols share one data store, so the two apps show the same data side by side.
- **Draft apps.** Create, Edit, Save and Discard work as on CAP or RAP.
- **Analytical apps.** Charts, grouped tables with totals, and tree tables get real aggregates and hierarchies.
- **Demos and training**, with data that a restart resets.
- **Your own project.** It's a GitHub template ([see below](#start-a-project-from-it)).

## Quick start

All you need is Docker and `make` ([details](#requirements)).

```sh
make start-compose   # make stop-compose stops it
```

Then open the launchpad at **http://localhost:8084/** and pick a tile. Each app also has its own URL:

| App                 | URL                                                      | What to try                                                                                                         |
| ------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Launchpad           | http://localhost:8084/                                   | Every app as a tile                                                                                                 |
| Purchase orders, V2 | http://localhost:8080/index.html                         | Create, edit and approve orders, with drafts                                                                        |
| Purchase orders, V4 | http://localhost:8081/index.html                         | The same app on V4 (`sap.fe`), on the same data                                                                     |
| Analytics sample    | http://localhost:8082/index.html                         | A chart, a grouped table with totals, and a tree table at `#MaterialGroupSet` ([more](frontend/spendapp/README.md)) |
| Draft sample        | http://localhost:8083/test/flpSandbox.html#booksapp-tile | Edit a book and leave: it asks Save, Keep Draft or Discard Draft ([more](frontend/booksapp/README.md))              |

Approve an order in the V2 app, and the V4 app shows it approved while the chart moves its value from Open to Approved. They all share one server, at http://localhost:3000/odata/v4/PurchaseOrderSrv/ (or `/odata/v2/`). The books have their own, at http://localhost:8083/odata/v4/BooksSrv/.

Purchase orders reset on every restart. Books are kept in PostgreSQL, and `make reset-books` brings back the sample data. Don't need a sample? See [Without a sample](docs/template.md#without-a-sample).

### Just the server

`make odata-up` starts only the OData server (`make odata-down` stops it):

```sh
curl "http://localhost:3000/odata/v4/PurchaseOrderSrv/PurchaseOrderSet(PurchaseOrderId='4500000001',IsActiveEntity=true)?\$expand=Items"
```

## Requirements

- [Docker](https://docs.docker.com/get-started/get-docker/) Engine 25+ with Compose 2.20.2+. Any recent Docker Desktop has both.
- `make`. On Windows, use WSL.
- Internet access for the apps, which load UI5 from SAP's CDN. The server works offline.
- Free ports 3000 and 8080 to 8084.
- For Kubernetes: [`kubectl`](https://kubernetes.io/docs/tasks/tools/) and [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation).

## Use your own service

Add a folder under `models/`, named after your service:

```
models/YourSrv/
  metadata.xml         # the service's $metadata, V2 or V4
  data/                # optional: one file per entity set, the rest get mock data
    YourEntitySet.csv  # a header row, ; or , separated (JSON works too)
  annotations/         # optional: annotation files merged into $metadata, such as the VAN file
```

```sh
make odata-up MODEL=YourSrv
```

It's served at `/odata/v2/YourSrv/` and `/odata/v4/YourSrv/`. Want an example? Look at [models/PurchaseOrderSrv](models/PurchaseOrderSrv/), or copy Northwind or TripPin from odata-prova's [examples](https://github.com/jaravan/odata-prova/tree/main/examples).

### Mock data

Every entity set without a data file gets 20 generated rows, the same on every start. They fit your metadata, and their keys line up, so navigation and `$expand` just work ([more](https://github.com/jaravan/odata-prova/blob/main/docs/mock-data.md)). `MOCK_ROWS=50` gets you more, `MOCK_ROWS=0` none.

Want to tweak them? Write them to files and edit away:

```sh
make mock-data MODEL=YourSrv     # writes the generated rows to models/YourSrv/data/
make odata-up MODEL=YourSrv      # serves your edited files
```

It never overwrites a file. Delete one to have that entity set generated again.

### More than one service

`MODEL` is the main server's service, on port 3000. To serve another one too, put it under `models/` and give it a server of its own:

```sh
make add-service SERVICE=OtherSrv
```

It gets the next free port from 3001, on Compose and kind. Run it before you add the service's apps ([more](docs/adding-an-app.md#add-a-service)).

## Use your own app

Start the server with your service, and point your app at it. In a Fiori tools app, that's the backend in `ui5.yaml`:

```yaml
backend:
  - path: /sap/opu/odata/sap/YourSrv
    pathReplace: /odata/v2/YourSrv # /odata/v4/YourSrv for a V4 app
    url: http://localhost:3000
  - path: /sap/opu/odata/IWFND/CATALOGSERVICE # a V2 app's VAN annotation file
    url: http://localhost:3000
```

Your app keeps requesting its usual path, so the app itself doesn't change. No proxy? The server sends CORS headers, so your app can call it directly too. The server answers the catalog service with the VAN file in `models/YourSrv/annotations/`, or without one, with the annotations in `$metadata`. Annotation files in your app work as usual.

## Add an app

Got a Fiori app? Copy its folder under `frontend/` as it is, and run:

```sh
make add-app APP=yourapp   # yourapp is the folder's name
make start-compose
```

That's it: your app is a tile in the launchpad, and on its own port, the next free one from 8085. Kubernetes, the Gateway and CI pick it up too, and its OPA tests, if it has any, run with the others.

It just needs a `webapp/manifest.json` and a `package.json` with a `build` script, as SAP Fiori tools apps have. Its OData calls go to the server of its service, found from its `manifest.json` or given with `SERVICE=YourSrv`. [docs/adding-an-app.md](docs/adding-an-app.md) shows what it changes, and how to remove an app again.

## Start a project from it

This repo is a GitHub template. Click **Use this template**, then swap the samples for your own service and apps. You keep the Compose and Kubernetes setup, and the CI that tests your app on both. [docs/template.md](docs/template.md) walks you through it.

## The OData server

The backend is [odata-prova](https://github.com/jaravan/odata-prova), pinned in [.env](.env) and [k8s/base/kustomization.yaml](k8s/base/kustomization.yaml). The sample apps use:

- Reads, writes, the usual query options and `$batch`, on V2 and V4.
- Actions, such as Approve. A model's [config.json](models/PurchaseOrderSrv/config.json) says what they change.
- Drafts, as CAP and RAP publish them.
- V4's `$apply`, for charts, grouped tables and tree tables.
- ETags, so a stale change gets a `412`.
- Data in memory, or in PostgreSQL, as the books are.

It has no business logic, so totals aren't recalculated when items change, just like SAP's fe-mockserver without hooks. For quick UI work inside one app, the fe-mockserver is still handy (`yarn start-mock` in [frontend/poapp](frontend/poapp/)). odata-prova's [README](https://github.com/jaravan/odata-prova#readme) compares the two, and CAP.

## On Kubernetes

![make k8s-up creates a local kind cluster and deploys the OData servers, the Fiori apps and the launchpad; kubectl shows the running pods and NodePort Services; the launchpad on localhost:8084 opens the V4 app and one of its orders, the analytics sample's chart and the Books app](img/stack.gif)

```sh
make k8s-up     # creates a local kind cluster and deploys; make k8s-down deletes it
```

The apps are on the same URLs as with Compose, so stop one before starting the other. Rerun `make k8s-up` after a change, add `MODEL=YourSrv` for your own service, or `GATEWAY=1` for a Gateway API entry point. [docs/kubernetes.md](docs/kubernetes.md) has the rest: the manifests, the Gateway, minikube and Docker Desktop, and images from a registry.

## What's inside

- [models](models/) - the services the server can serve
- [frontend/poapp](frontend/poapp/README.md) and [poappv4](frontend/poappv4/README.md) - the purchase order app, on V2 and V4
- [frontend/spendapp](frontend/spendapp/README.md) - the analytics sample
- [frontend/booksapp](frontend/booksapp/README.md) - the draft sample, on [models/BooksSrv](models/BooksSrv/README.md)
- [frontend/launchpad](frontend/launchpad/) - the launchpad
- [scripts/add-app.mjs](scripts/add-app.mjs) and [add-service.mjs](scripts/add-service.mjs) - `make add-app` and `make add-service`
- [k8s](k8s/) - the Kustomize manifests ([docs/kubernetes.md](docs/kubernetes.md))

## Tests and CI

On every push, CI runs every app's OPA tests on Compose, and on a kind cluster both directly and through the Gateway ([e2e.yml](.github/workflows/e2e.yml)). kubeconform and kube-linter check the manifests ([manifests.yml](.github/workflows/manifests.yml)).

Run the tests yourself against a running stack:

```sh
make opa           # make opa GATEWAY=1 after make k8s-up GATEWAY=1
```

## Contributing

Issues and pull requests are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started. Report a security issue privately, as [SECURITY.md](SECURITY.md) describes, not in an issue.
