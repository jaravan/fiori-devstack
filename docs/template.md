# Start a project from the template

This repository is a GitHub template: **Use this template** on its GitHub page creates a copy without its history. Your copy keeps everything that runs the sample apps (Compose, the Kubernetes manifests, CI) and swaps the samples for your service and your app.

- [1. Your service](#1-your-service)
- [2. Your app](#2-your-app)
- [3. Your tests](#3-your-tests)
- [With one app](#with-one-app)
- [Without a sample](#without-a-sample)
- [Upgrading](#upgrading)

## 1. Your service

Add your service as a folder under `models/`, as in [Use your own service](../README.md#use-your-own-service), and make it the default in [.env](../.env):

```sh
MODEL=YourSrv
```

`make start-compose`, `make k8s-up` and the CI jobs now serve it. Delete `models/PurchaseOrderSrv` once your apps no longer need it.

## 2. Your app

`frontend/poapp` holds an OData V2 app and `frontend/poappv4` a V4 one. Replace the contents of either with your Fiori app, and keep the sample's `Dockerfile` and `nginx.conf` in it:

- **Build.** The `Dockerfile` runs `yarn install --immutable` and `yarn build`, and serves the `dist/` folder the build writes. Apps from SAP Fiori tools have that `build` script. With npm instead of Yarn, change the install step to `npm ci`, and copy `package-lock.json` instead of `yarn.lock` and `.yarnrc.yml`.
- **UI5 version.** `nginx.conf` loads UI5 from SAP's CDN at a fixed version. Set it to your app's `minUI5Version` in `manifest.json`.
- **Service path.** `nginx.conf` forwards `/odata/` to the server. If your app requests the path of the real system, for example `/sap/opu/odata/sap/YourSrv/`, map that path to the server in `nginx.conf`, next to the `/odata/` block:

  ```nginx
  location /sap/opu/odata/sap/YourSrv/ {
      proxy_pass http://po-odata-server:3000/odata/v2/YourSrv/;
      proxy_set_header Host $host;
  }
  ```

  Use `/odata/v4/YourSrv/` for a V4 app. If it loads a VAN annotation file from the catalog service, put the file in `models/YourSrv/annotations/` and send that path to the server as it is:

  ```nginx
  location ~* "^/sap/opu/odata/iwfnd/catalogservice;" {
      proxy_pass http://po-odata-server:3000;
      proxy_set_header Host $host;
  }
  ```

  For `yarn start` outside the containers, [Use your own app](../README.md#use-your-own-app) shows the same mapping for `ui5.yaml`.

The `po-` names of the containers, Deployments and Services can stay; they don't show up in the apps. If you rename them, `grep -rn po-fiori-app` lists every place.

## 3. Your tests

On every push, CI runs `make opa` on Docker Compose and on Kubernetes ([e2e.yml](../.github/workflows/e2e.yml)). It opens `test/integration/opaTests.qunit.html` in each app, where SAP Fiori tools puts the OPA tests it generates, so your app's own OPA journeys run there with no changes. The server resets its data on every start, so each run starts from the data in `models/`.

## With one app

To keep only one of the two purchase order apps, delete the other's folder and its references. This lists the references of both apps:

```sh
grep -rn "poapp\|po-fiori-app" --exclude-dir=frontend --exclude-dir=.git .
```

Remove the ones of the app you drop. They are in:

- `docker-compose.yml` and the `Makefile`
- `k8s/base/kustomization.yaml`: `fiori-app` for V2, `fiori-app-v4` for V4. When you drop V2, keep the `fiori-app` folder, since V4 builds on it.
- the overlays, the Gateway routes and the kind port mappings
- the CI workflows and the docs

## Without a sample

The analytics sample (`frontend/spendapp`) shows an Analytical List Page on the purchase orders and a tree table of their material groups, so it runs on the server of `MODEL`, like the purchase order apps: turn it off when you serve your own service, or make it your own analytical app. The draft sample (`frontend/booksapp`, served by its own OData server on `models/BooksSrv`) shows how draft works against the mock. It doesn't depend on `MODEL`, so it keeps running next to your service until you turn it off. A sample is on in two places, and CI fails if they disagree:

- `COMPOSE_PROFILES` in [.env](../.env) (`analytics`, `draft`): Compose starts only these, and `make` builds, deploys and tests only these, in CI too.
- `components:` in [k8s/base/kustomization.yaml](../k8s/base/kustomization.yaml): Kubernetes deploys only these.

To turn one off, remove it from both, and remove its route from [k8s/components/gateway/kustomization.yaml](../k8s/components/gateway/kustomization.yaml). To also remove its files, delete them:

| Sample    | Files                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------ |
| analytics | `frontend/spendapp`, `k8s/components/analytics`, `k8s/components/gateway/httproute-analytics.yml`            |
| draft     | `frontend/booksapp`, `models/BooksSrv`, `k8s/components/draft`, `k8s/components/gateway/httproute-draft.yml` |

What's left mentions them but needs no change: their services in `docker-compose.yml` (in a profile that's off), the NodePort patches and the `published` overlay's image names (they match nothing), the kind port mappings, and the publish workflow's matrix (which skips them).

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
