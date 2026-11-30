# Add an app

`make add-app` adds a Fiori app to the stack as it is: its own container on Docker Compose and Kubernetes, a route through the Gateway, its image in CI, and a tile in the launchpad. The app needs no changes, and still works on its own URL.

- [The launchpad](#the-launchpad)
- [Add your app](#add-your-app)
- [What it changes](#what-it-changes)
- [Its Dockerfile and nginx.conf](#its-dockerfile-and-nginxconf)
- [Remove an app](#remove-an-app)

## The launchpad

The launchpad is a container of its own (`frontend/launchpad`) with a tile for each app in [frontend/launchpad/apps.json](../frontend/launchpad/apps.json). It's at:

| Where                | URL                              |
| -------------------- | -------------------------------- |
| Docker Compose, kind | http://localhost:8084/           |
| Through the Gateway  | http://launchpad.localhost:8090/ |

It's SAP's sandbox launchpad (`sap.ushell`), loaded from SAP's CDN. When it opens, it reads each app's `manifest.json` from the app's own container:

- **The tile.** An app with `crossNavigation.inbounds` in its manifest gets a tile for each of them, with their titles and intents. Others get one tile, with the app's title and description.
- **The data.** The app's OData requests go through its own container, so they reach the same server as when the app runs on its own.

Every app also stays on its own URL, so nothing breaks if the launchpad is off.

## Add your app

1. Put your app in a folder under `frontend/`, for example `frontend/salesapp`. It needs `webapp/manifest.json`, and a `package.json` with a `build` script, as apps from SAP Fiori tools have.
2. Serve its service. The apps share one OData server, on the model in `MODEL` ([Use your own service](../README.md#use-your-own-service)), so the app's service must be that model's.
3. Run:

   ```sh
   make add-app APP=salesapp                  # or HOST_PORT=8085 to choose its port
   ```

   It prints what it changed, the app's URLs, and anything to check by hand.

4. Start the stack:

   ```sh
   make start-compose      # or make k8s-up
   ```

The app is on its own port, the lowest free one from 8080 (8085 here), and as a tile in the launchpad. Through the Gateway, it's at `http://<folder>.localhost:8090/`.

- **On kind,** a running cluster only gets the new port when it's created again: `make k8s-down`, then `make k8s-up`.
- **OPA tests.** If the app has `webapp/test/integration/opaTests.qunit.html`, `make opa` and CI run them, like the sample apps' ([Your tests](template.md#3-your-tests)).
- **The container's name** is the folder's without its `app` ending, followed by `-fiori-app`: `salesapp` gives `sales-fiori-app`. A folder whose container name is taken is refused.

Nothing is written unless every file can be changed. If the script can't find its place in a file you've edited, for example the `fiori-launchpad` service in `docker-compose.yml`, it stops and names the file.

## What it changes

| File                                        | What it adds                                                          |
| ------------------------------------------- | --------------------------------------------------------------------- |
| `docker-compose.yml`                        | The app's service, on its port                                        |
| `k8s/base/<name>-fiori-app/`                | Its Deployment and Service, from `k8s/base/fiori-app`                 |
| `k8s/base/kustomization.yaml`               | The above, deployed                                                   |
| `k8s/overlays/nodeport/kustomization.yaml`  | A NodePort for it, the lowest free one from 30080                     |
| `k8s/kind-config.yml`                       | That NodePort, mapped to the app's port on localhost                  |
| `k8s/components/gateway/httproutes.yml`     | `<folder>.localhost` through the Gateway                              |
| `k8s/overlays/published/kustomization.yaml` | Its image on GHCR                                                     |
| `.github/workflows/publish.yml`             | Its image, published with the others                                  |
| `.github/renovate.json5`                    | Its image, which Renovate skips since it's built here                 |
| `frontend/launchpad/apps.json`              | Its tile                                                              |
| `Makefile`                                  | `<folder>:<port>` in `ADDED_APPS`: its image, its URLs and `make opa` |

`make add-app` runs [scripts/add-app.mjs](../scripts/add-app.mjs) in a Node.js container, so it only needs Docker.

## Its Dockerfile and nginx.conf

If the app's folder has a `Dockerfile` and an `nginx.conf`, they're used as they are. The container must serve the app on port 8080, with a `/healthz` location in `nginx.conf` for the health checks:

```nginx
location = /healthz {
    access_log off;
    return 200 "ok\n";
}
```

If it has neither, `make add-app` writes them, from `frontend/poapp`'s:

- **Dockerfile.** Installs with the app's lock file (Yarn, pnpm or npm), runs its `build` script, and serves the folder the build writes (`--dest`, or `dist`). Also writes a `.dockerignore`.
- **nginx.conf.** Loads UI5 from SAP's CDN at the app's `minUI5Version`, and proxies `/odata/` to the server. A service on another path, such as `/sap/opu/odata/sap/YourSrv/`, goes to `/odata/v2/YourSrv/` (`v4` for an OData V4 data source), so the model's folder must be `models/YourSrv`.

Review both and commit them with the app: they're the app's files from then on.

## Remove an app

There's no `make` target for it. Remove what `make add-app` added ([What it changes](#what-it-changes)). This lists every place:

```sh
grep -rn "salesapp\|sales-fiori-app" --exclude-dir=frontend --exclude-dir=.git .
```

Also remove it from [frontend/launchpad/apps.json](../frontend/launchpad/apps.json), then delete `k8s/base/sales-fiori-app` and the app's folder.
