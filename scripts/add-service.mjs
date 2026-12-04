// make add-service SERVICE=<folder>: gives the OData service in models/<folder> an OData server
// of its own, next to the one of MODEL. Runs in the Node.js image of the Makefile
// (ADD_APP_NODE_IMAGE), from the repository root.
//
// Writes, for the server <name>-odata-server (<name>: the folder in lowercase, dashed, without
// its Srv ending: YourSrv gives your-odata-server):
//   docker-compose.yml                       its server, on localhost:<port>
//   k8s/base/<name>-odata-server/            its Deployment and Service (from k8s/base/odata-server)
//   k8s/base/kustomization.yaml              the above, deployed
//   k8s/overlays/nodeport/kustomization.yaml a NodePort, which k8s/kind-config.yml maps to <port>
//   k8s/components/gateway/httproutes.yml    its paths on odata.localhost, through the Gateway
//   k8s/overlays/published/kustomization.yaml and .github/workflows/publish.yml: its model image
//   .github/renovate.json5                   its model image, which Renovate skips
//   Makefile                                 <folder>:<name>:<port> in ADDED_SERVICES (images, URLs)
// make add-app then sends an app's calls to this server when the app's data source is the
// service's (scripts/add-app.mjs). Nothing is written unless every file can be changed.

import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { stack } from "./stack.mjs";

const { fail, read, change, insert, append, addToMakefileList, addedServices, hostPort, nodePort, exposeOnKind, write } =
  stack("add-service");

const [serviceArg, portArg] = process.argv.slice(2);
const model = basename((serviceArg || "").replace(/\/+$/, ""));
if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(model)) {
  fail(`SERVICE must be a folder under models/ in letters, digits, _ and -, not '${serviceArg}'`);
}
const dir = join("models", model);
if (!existsSync(join(dir, "metadata.xml"))) {
  fail(`${dir}/metadata.xml not found: put the service in ${dir} first (README.md#use-your-own-service)`);
}

// PurchaseOrderSrv gives purchase-order, ZPURCHASE_ORDER_SRV zpurchase-order
const name = model
  .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/-?srv$/, "")
  .replace(/^-+|-+$/g, "");
const server = `${name}-odata-server`;
const image = `${name}-odata-model`;
if (!name || !/^[a-z]/.test(name) || server.length > 63) {
  fail(`'${model}' gives no valid container name ('${server}'): rename the folder`);
}
if (addedServices().has(model)) {
  fail(`${dir} has its own server already, ${addedServices().get(model).server}`);
}
const compose = read("docker-compose.yml");
if (new RegExp(`^  ${server}:$`, "m").test(compose) || existsSync(join("k8s", "base", server))) {
  fail(`${server} is in the stack already: rename the folder`);
}
if (new RegExp(`^  name: ${name}-odata$`, "m").test(read("k8s/components/gateway/httproutes.yml"))) {
  fail(`k8s/components/gateway/httproutes.yml has a route named ${name}-odata already: rename the folder`);
}

const port = hostPort(portArg, 3001);
const node = nodePort();
const notes = [];
const defaultModel = (/^MODEL=(\S+)/m.exec(read(".env")) || [])[1];
if (model === defaultModel) {
  notes.push(`${model} is MODEL in .env, so po-odata-server serves it too, with data of its own`);
}

// ---- Compose ----

insert("docker-compose.yml", "  po-fiori-app:\n", `  ${server}:
    # models/${model}, added by make add-service, whatever MODEL is
    image: ghcr.io/jaravan/odata-prova:\${ODATA_PROVA_VERSION:?set in .env}
    volumes:
      - ./models:/models:ro
    environment:
      MODEL_DIR: /models/${model}
      MOCK_ROWS: \${MOCK_ROWS:-20}
    ports:
      - "${port}:3000"
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:3000/healthz"]
      interval: 10s
      timeout: 3s
      retries: 5
      start_period: 120s
      start_interval: 2s
    restart: unless-stopped
`);

// ---- Kubernetes ----

change(join("k8s", "base", server, "kustomization.yaml"), () => `# models/${model}, added by make add-service: odata-server with its own names, labels and
# model image (${image})
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - ../odata-server

labels:
  - pairs:
      app.kubernetes.io/name: ${server}
    includeSelectors: true

images:
  - name: po-odata-model
    newName: ${image}

patches:
  - target:
      kind: Deployment
    options:
      allowNameChange: true
    patch: |-
      - op: replace
        path: /metadata/name
        value: ${server}
      - op: replace
        path: /spec/template/spec/containers/0/name
        value: ${server}
  - target:
      kind: Service
    options:
      allowNameChange: true
    patch: |-
      - op: replace
        path: /metadata/name
        value: ${server}
`);
insert("k8s/base/kustomization.yaml", "  # The V2 and V4 apps, from the same manifests\n",
  `  # models/${model}, added by make add-service\n  - ${server}\n`);
exposeOnKind(server, node, port);
append("k8s/components/gateway/httproutes.yml", `---
# models/${model}, added by make add-service. Its paths are longer than the odata route's, so
# they win, and the rest of odata.localhost stays on po-odata-server.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ${name}-odata
  namespace: fiori
spec:
  parentRefs:
    - name: fiori
  hostnames:
    - odata.localhost
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /odata/v2/${model}
        - path:
            type: PathPrefix
            value: /odata/v4/${model}
      backendRefs:
        - name: ${server}
          port: 3000
`);
append("k8s/overlays/published/kustomization.yaml", `  - name: ${image}
    newName: ghcr.io/your-github-user/${image}
    newTag: 1.0.0
`);
insert(".github/workflows/publish.yml", "            context: frontend/launchpad\n",
  `          - name: ${image} # models/${model}, added by make add-service\n            context: models\n            model: ${model}\n`, "after");
// Built here, in no registry: Renovate would fail to look it up
insert(".github/renovate.json5", '        "fiori-launchpad",\n', `        "${image}",\n`, "after");

// ---- The Makefile ----

addToMakefileList("ADDED_SERVICES", `${model}:${name}:${port}`);

// ---- Write ----

const written = write();
console.log(`Added models/${model} as ${server}:
${written.map((path) => `  ${path}`).join("\n")}

On Docker:   http://localhost:${port}/odata/v4/${model}/ and /odata/v2/${model}/ (make start-compose)
On kind:     the same (NodePort ${node}). An existing cluster gets the port only when it's
             created again: make k8s-down, then make k8s-up
Gateway:     http://odata.localhost:8090/odata/v4/${model}/
Its apps:    make add-app sends an app's calls here when its data source is ${model}`);
for (const note of notes) {
  console.log(`Note: ${note}`);
}
