# poapp

Fiori Elements (OData V2) List Report and Object Page for purchase orders, backed by [odata-prova](https://github.com/jaravan/odata-prova) at `/odata/v2/PurchaseOrderSrv/`.

## Run

| Command           | Backend                                           | Use it for                            |
| ----------------- | ------------------------------------------------- | ------------------------------------- |
| `yarn start`      | odata-prova on `localhost:3000` (start it first)  | UI work against the real mock backend |
| `yarn start-mock` | fe-mockserver, generated data, no server needed   | quick UI work on the app alone        |
| `yarn build`      | -                                                 | builds `dist/`, which nginx serves    |

`yarn start` opens the app in a local launchpad sandbox; `yarn start-noflp` opens it standalone. From the repo root, `make start-poapp` does the same as `yarn start`.

In Docker Compose and Kubernetes the app is served from `dist/` by nginx instead; see [nginx.conf](nginx.conf) and the [root README](../../README.md).

## Where things are

- [webapp/manifest.json](webapp/manifest.json) - data source, routing, and `minUI5Version`
- [webapp/annotations/annotation.xml](webapp/annotations/annotation.xml) - the UI: list columns, filters, header, and Object Page sections
- [nginx.conf](nginx.conf) - `/odata/` proxy and the UI5 CDN version; keep that version in sync with `minUI5Version`
- [webapp/test/integration](webapp/test/integration/) - OPA journey: start the app, search, open a purchase order (run by CI against the container)
