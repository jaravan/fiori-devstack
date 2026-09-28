# Fiori DevStack

[![e2e](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/e2e.yml)
[![odata-server tests](https://github.com/jaravan/fiori-devstack/actions/workflows/odata-server-tests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/odata-server-tests.yml)
[![manifests](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml/badge.svg)](https://github.com/jaravan/fiori-devstack/actions/workflows/manifests.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

![make start-compose starts the OData server on a folder with a metadata.xml and two CSV files, plus two Fiori Elements apps; the V2 app lists the purchase orders and opens one with its items, then the V4 app opens the same purchase order](img/hero.gif)

A local Fiori development environment: a mock OData backend and two Fiori Elements apps (OData V2 and V4) running as containers on Docker Compose or Kubernetes. Bring your own service and app; no SAP system, BTP account or VPN needed.

- **Your service, from its metadata.** Drop in its `metadata.xml` (V2 or V4), and the server serves it as V2 and V4 at once, with no project or code around it. It generates mock data from the metadata, or serves your own CSV files. Its tests load the Northwind and TripPin metadata unmodified.
- **Your app, pointed at it.** Change your Fiori app's OData proxy to the server to run it against the mock instead of the real service.

Not affiliated with or endorsed by SAP.

## What you can use it for

- **Build the UI before the backend exists.**
- **Test in CI.** Run your app's OPA or e2e tests against the mock service, as this repo's own CI does.
- **Move an app from V2 to V4.** Both protocols share one data store, so you can build the V4 app next to the V2 one and compare them, as the two sample apps do.
- **Demo or teach** with predictable data that a restart resets.

## Quick start

Needs Docker and `make` (see [Requirements](#requirements)).

```sh
make start-compose
```

This starts the OData server with the sample purchase order service, and a V2 and a V4 Fiori Elements app for it:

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

`models/` has three examples: [PurchaseOrderSrv](models/PurchaseOrderSrv/) (a V2 document), [Northwind](models/Northwind/) (a V4 document, try `MODEL=Northwind`) and [TripPin](models/TripPin/) (V4, with actions and functions). Northwind and TripPin: metadata from [OData.org](https://services.odata.org); Northwind sample data © Microsoft, MIT License.

Navigations the server can't join are disabled and logged at startup; the rest of the service still works.

### Mock data

Each entity set without a data file gets 20 generated rows, the same ones on every start. This is decided per entity set, so you can write files for some sets and let the rest be generated:

- Values fit the metadata: MaxLength, Precision and Scale, enums and complex types.
- Property names pick plausible values: a `Currency` holds EUR or USD, an `Email` an address, a `City` a city.
- Foreign keys point at real rows, so navigation and `$expand` work, including items that belong to their order.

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

## What the server supports

Reads and writes, `$filter` (with the V4 lambda operators `any` and `all`), `$orderby`, `$top`, `$skip`, `$select`, `$expand` (with nested V4 options), `$count`, `$search`, and `$batch` with changesets, on both protocols. Complex types, enums, collections and inheritance, mapped to V2 equivalents where V2 lacks them.

Actions and functions (V4) and function imports (V2) can be called, on both protocols: the server translates one into the other, logs each call with its parameters, and answers with what the return type allows. A model's `config.json` can say what an operation changes; in the sample apps, Approve sets an order's status to Approved.

Not yet: drafts, ETags, `$apply` and server-driven paging.

Derived values aren't recalculated: deleting an item leaves its order's total as it was, since the server stores what it's sent and has no business logic. SAP's fe-mockserver behaves the same unless you write hooks for it.

See the [odata-server README](odata-server/README.md) for details and the architecture.

## Why not the fe-mockserver or CAP?

- **[fe-mockserver](https://github.com/SAP/open-ux-odata)** runs as middleware inside `ui5 serve`, next to the app that hosts it. Its core can be mounted in your own Express server, but SAP documents it as not meant for direct use. Here the backend is a standalone container that any app, pipeline or test can share. fe-mockserver does support drafts, which this server doesn't yet.
- **[CAP](https://cap.cloud.sap/)** can mock a service too: `cds import` converts its `metadata.xml` to CDS, and `cds watch` serves it with CSV data, but that needs a CAP project around it. Here the file is used as is, with no project or code, and served as V2 and V4 at once.

For quick UI work inside a single app, the fe-mockserver is still simpler (`yarn start-mock` in [frontend/poapp](frontend/poapp/)).

## On Kubernetes

![make k8s-up creates a local kind cluster and deploys the OData server and both Fiori apps; kubectl shows the running pods and NodePort Services; the V2 app on localhost:8080 and the V4 app on localhost:8081 open the same purchase order](img/stack.gif)

The stack also runs on a local [kind](https://kind.sigs.k8s.io/) cluster:

```sh
make k8s-up     # creates or reuses the cluster and deploys; make k8s-down deletes it
```

The apps use the same URLs as with Compose, so stop one before starting the other. The OData server is reached through the apps: http://localhost:8080/odata/v2/PurchaseOrderSrv/ and http://localhost:8081/odata/v4/PurchaseOrderSrv/. Rerun `make k8s-up` to redeploy after a change, or `make k8s-up MODEL=YourSrv` to serve your own model. The apps are built for `PurchaseOrderSrv`; with another model, call the OData endpoints directly or point your own app at them.

`make k8s-up GATEWAY=1` adds a Gateway API entry point, and the Kustomize overlays also run on minikube or Docker Desktop. See [docs/kubernetes.md](docs/kubernetes.md).

## What's inside

- [odata-server](odata-server/README.md) - the mock OData V2/V4 server
- [models](models/) - the services the server can serve
- [frontend/poapp](frontend/poapp/README.md) - the Fiori Elements purchase order app on OData V2
- [frontend/poappv4](frontend/poappv4/README.md) - the same app on OData V4 (`sap.fe`)
- [k8s](k8s/) - Kustomize manifests: a base, plus overlays for local, NodePort, published images and a Gateway ([docs/kubernetes.md](docs/kubernetes.md))

## Tests and CI

On every push, CI runs both apps' OPA tests against `make start-compose` and against `make k8s-deploy` on a kind cluster, once through the NodePorts and once through the Gateway ([e2e.yml](.github/workflows/e2e.yml)). The manifests are checked with kubeconform and kube-linter ([manifests.yml](.github/workflows/manifests.yml)), and the server has its own test suite ([odata-server-tests.yml](.github/workflows/odata-server-tests.yml)).

To run the OPA tests locally against a running stack:

```sh
npx ui5-test-runner@5.14.1 --url http://localhost:8080/test/integration/opaTests.qunit.html --url http://localhost:8081/test/integration/opaTests.qunit.html
```

## Contributing

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
