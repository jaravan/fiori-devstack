# Start a project from the template

This repository is a GitHub template: **Use this template** on its GitHub page creates a copy without its history. Your copy keeps everything that runs the sample apps (Compose, the Kubernetes manifests, CI) and swaps the samples for your service and your app.

- [1. Your service](#1-your-service)
- [2. Your app](#2-your-app)
- [3. Your tests](#3-your-tests)
- [With one app](#with-one-app)
- [Without the draft sample](#without-the-draft-sample)
- [Without the analytics sample](#without-the-analytics-sample)
- [Upgrading](#upgrading)

## 1. Your service

Add your service as a folder under `models/`, as in [Use your own service](../README.md#use-your-own-service), and make it the default in [.env](../.env):

```sh
MODEL=YourSrv
```

`make start-compose`, `make k8s-up` and the CI jobs now serve it. Delete `models/PurchaseOrderSrv` once your apps no longer need it.

## 2. Your app

`frontend/poapp` holds an OData V2 app and `frontend/poappv4` a V4 one. Replace the contents of either with your Fiori app, and keep the sample's `Dockerfile` and `nginx.conf` in it:

- **Build.** The `Dockerfile` runs `yarn install --immutable` and `yarn build`, and serves the `dist/` folder that writes. Apps from SAP Fiori tools have that `build` script. If yours uses npm instead of Yarn, change the install step to `npm ci` and copy `package-lock.json` instead of `yarn.lock` and `.yarnrc.yml`.
- **UI5 version.** `nginx.conf` loads UI5 from SAP's CDN at a fixed version. Set it to your app's `minUI5Version` in `manifest.json`.
- **Service path.** `nginx.conf` forwards `/odata/` to the server. If your app requests the path of the real system, for example `/sap/opu/odata/sap/YourSrv/`, map that path to the server in `nginx.conf`, next to the `/odata/` block:

  ```nginx
  location /sap/opu/odata/sap/YourSrv/ {
      proxy_pass http://po-odata-server:3000/odata/v2/YourSrv/;
      proxy_set_header Host $host;
  }
  ```

  Use `/odata/v4/YourSrv/` for a V4 app. For `yarn start` outside the containers, [Use your own app](../README.md#use-your-own-app) shows the same mapping for `ui5.yaml`.

The `po-` names of the containers, Deployments and Services can stay; they don't show up in the apps. If you rename them, `grep -rn po-fiori-app` lists every place.

## 3. Your tests

CI opens `test/integration/opaTests.qunit.html` in each app, where SAP Fiori tools puts the OPA tests it generates, and runs them on Docker Compose and on Kubernetes on every push ([e2e.yml](../.github/workflows/e2e.yml)). Your app's own OPA journeys run there with no changes. Since the server resets its data on every start, each run starts from the data in `models/`.

## With one app

To keep only one of the two purchase order apps, delete the other's folder and its references. This lists the references of both apps; remove the ones of the app you drop:

```sh
grep -rn "poapp\|po-fiori-app" --exclude-dir=frontend --exclude-dir=.git .
```

They are in `docker-compose.yml`, the `Makefile`, the app's entry in `k8s/base/kustomization.yaml` (`fiori-app` for V2, `fiori-app-v4` for V4; when you drop V2, keep the `fiori-app` folder, since V4 builds on it), the overlays and the Gateway routes, the kind port mappings, the CI workflows and the docs.

## Without the draft sample

The draft sample (`frontend/booksapp`, served by its own OData server on `models/BooksSrv`) shows how draft works against the mock. It doesn't depend on `MODEL`, so it keeps running next to your service. To drop it, delete `frontend/booksapp`, `models/BooksSrv` and `k8s/base/books-*`, and remove their references; this lists them:

```sh
grep -rn "books\|BooksSrv\|8082\|30083\|30084" --exclude-dir=frontend --exclude-dir=models --exclude-dir=.git .
```

They are in `docker-compose.yml`, the `Makefile`, `k8s/base/kustomization.yaml`, the overlays and the Gateway routes, the kind port mappings, the CI workflows, Renovate's config and the docs.

## Without the analytics sample

The analytics sample (`frontend/salesapp`, served by its own OData server on `models/SalesSrv`) shows how an Analytical List Page and a tree table work against the mock. Like the draft sample, it doesn't depend on `MODEL`. To drop it, delete `frontend/salesapp`, `models/SalesSrv` and `k8s/base/sales-*`, and remove their references; this lists them:

```sh
grep -rn "sales\|SalesSrv\|8083\|30085\|30086" --exclude-dir=frontend --exclude-dir=models --exclude-dir=.git .
```

They are in the same places as the draft sample's.

## Upgrading

Versions are pinned so a build gives the same result every time, which also means nothing updates by itself. Where each one is set:

| What                               | Where                                                                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The OData server (odata-prova)     | `ODATA_PROVA_VERSION` in `.env`, and `newTag` in `k8s/base/kustomization.yaml`. CI fails if they differ                    |
| Base images (Node, nginx, busybox) | The `ARG` lines at the top of each `Dockerfile`, by digest; the comment there shows how to look one up                     |
| UI5                                | The CDN URLs in each app's `nginx.conf`, `minUI5Version` in `manifest.json`, and `@sap/ux-specification` in `package.json` |
| Kubernetes on kind                 | `KIND_NODE_IMAGE` in the `Makefile` and `node_image` in `e2e.yml`, within Envoy Gateway's supported versions               |
| Envoy Gateway                      | `ENVOY_GATEWAY_VERSION` in the `Makefile`                                                                                  |

After an upgrade, `make start-compose` and the OPA tests (or a push, which runs them in CI) show whether the apps still work.
