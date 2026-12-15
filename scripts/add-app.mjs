// make add-app APP=<folder>: adds the Fiori app in frontend/<folder> to the stack, as is.
// Runs in the Node.js image of the Makefile (ADD_APP_NODE_IMAGE), from the repository root.
//
// Writes, for the container <name>-fiori-app (<name>: the folder without its "app" ending):
//   docker-compose.yml                       its service, on localhost:<port>
//   k8s/base/<name>-fiori-app/               its Deployment and Service (from k8s/base/fiori-app)
//   k8s/base/kustomization.yaml              the above, deployed
//   k8s/overlays/nodeport/kustomization.yaml a NodePort, which k8s/kind-config.yml maps to <port>
//   k8s/components/gateway/httproutes.yml    <folder>.localhost through the Gateway
//   k8s/overlays/published/kustomization.yaml and .github/workflows/publish.yml: its image
//   .github/renovate.json5                   its image, which Renovate skips
//   frontend/launchpad/apps.json             its tile
//   Makefile                                 <folder>:<port> in ADDED_APPS (images, URLs, make opa)
// and, if the app has none, a Dockerfile, nginx.conf and .dockerignore in its folder.
// The app's OData calls go to the server of its data sources' service, SERVICE if given: one
// added with make add-service, else po-odata-server, which serves MODEL.
// Nothing is written unless every file can be changed.

import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { stack } from "./stack.mjs";

const { fail, read, change, insert, append, addToMakefileList, addedServices, hostPort, nodePort, exposeOnKind, write } =
  stack("add-app");

const [appArg, portArg, serviceArg] = process.argv.slice(2);
const folder = basename((appArg || "").replace(/\/+$/, ""));
if (!/^[a-z][a-z0-9-]*$/.test(folder)) {
  fail(`APP must be a folder under frontend/ in lowercase letters, digits and dashes, not '${appArg}'`);
}
const dir = join("frontend", folder);
const name = folder.replace(/-?app$/, "");
if (!name || name === "launchpad") {
  fail(`'${folder}' can't be told apart from the other containers: rename the folder`);
}
const service = `${name}-fiori-app`;
const route = `${folder}.localhost`;

// ---- The app ----

const manifestPath = join(dir, "webapp", "manifest.json");
if (!existsSync(manifestPath)) {
  fail(`${manifestPath} not found: put the app in ${dir} first`);
}
const manifest = JSON.parse(read(manifestPath));
const sapApp = manifest["sap.app"] || {};
const compose = read("docker-compose.yml");
if (new RegExp(`^  ${service}:$`, "m").test(compose) || existsSync(join("k8s", "base", service))) {
  fail(`${service} is in the stack already`);
}
if (new RegExp(`^  name: ${folder}$`, "m").test(read("k8s/components/gateway/httproutes.yml"))) {
  fail(`k8s/components/gateway/httproutes.yml has a route named ${folder} already: rename the folder`);
}
const appIds = JSON.parse(read("frontend/launchpad/apps.json"));

// ---- Ports: localhost (Compose and kind) and the NodePort kind maps to it ----

const port = hostPort(portArg, 8080);
const node = nodePort();

// ---- Its OData servers ----

// Each absolute OData data source goes to the server of its service: the one make add-service
// added for it, else po-odata-server, which serves MODEL. Its service is SERVICE if given, else
// the URI's last segment (/sap/opu/odata/sap/YourSrv/ and /odata/v4/YourSrv/ are YourSrv).
// SERVICE is for URIs that don't end with it, such as RAP's V4 ones (.../srvd/sap/<name>/0001/).
const services = addedServices();
const defaultModel = (/^MODEL=(\S+)/m.exec(read(".env")) || [])[1];
if (serviceArg) {
  if (!existsSync(join("models", serviceArg, "metadata.xml"))) {
    fail(`models/${serviceArg}/metadata.xml not found: SERVICE must be a folder under models/`);
  }
  if (!services.has(serviceArg) && serviceArg !== defaultModel) {
    fail(`no server serves ${serviceArg}: run make add-service SERVICE=${serviceArg} first, `
      + `or set MODEL=${serviceArg} in .env`);
  }
}
const sources = [...new Map(Object.values(sapApp.dataSources || {})
  .filter((source) => (source.type || "OData") === "OData" && typeof source.uri === "string")
  .filter((source) => source.uri.startsWith("/"))
  .map((source) => {
    const uri = source.uri.split("?")[0].replace(/\/*$/, "/");
    const version = String((source.settings || {}).odataVersion || "2.0").startsWith("4") ? "v4" : "v2";
    const model = serviceArg || uri.split("/").filter(Boolean).pop();
    const server = services.has(model) ? services.get(model).server : "po-odata-server";
    return [uri, { uri, version, model, server }];
  })).values()];
const unknown = sources.find((source) => !existsSync(join("models", source.model)));
if (unknown) {
  fail(`${unknown.uri} ends in ${unknown.model}, which is no folder under models/: `
    + `pass SERVICE=<the service's folder> (make add-app APP=${folder} SERVICE=YourSrv)`);
}
// A V2 app on a Gateway service may load a VAN annotation file from SAP's catalog service
// (/sap/opu/odata/IWFND/CATALOGSERVICE;v=2/Annotations(...)/$value/). odata-prova answers that
// path itself, from the model's annotations/ folder: it goes to the server of the data source
// that names the file.
const catalogPath = /^\/sap\/opu\/odata\/iwfnd\/catalogservice;/i;
const dataSources = sapApp.dataSources || {};
const catalogServers = [...new Set(Object.entries(dataSources)
  .filter(([, source]) => source.type === "ODataAnnotation" && catalogPath.test(String(source.uri || "")))
  .map(([name]) => {
    const owner = Object.values(dataSources).find((source) => ((source.settings || {}).annotations || []).includes(name));
    const uri = owner && typeof owner.uri === "string" ? owner.uri.split("?")[0].replace(/\/*$/, "/") : undefined;
    return (sources.find((source) => source.uri === uri) || sources[0] || { server: "po-odata-server" }).server;
  }))];
const servers = [...new Set([...sources.map((source) => source.server), ...catalogServers])];
if (!servers.length) {
  servers.push("po-odata-server");
}
// The server of the generated nginx.conf's /odata/: po-odata-server, unless the app has no
// service there. nginx looks its upstreams up at start, so it names only servers the app waits for.
const odataServer = servers.includes("po-odata-server") ? "po-odata-server" : servers[0];

// ---- Its Dockerfile, nginx.conf and .dockerignore, if it has none ----

const sample = "frontend/poapp";
const notes = [];
if (catalogServers.length > 1) {
  notes.push(`its VAN annotation files are on ${catalogServers.join(" and ")}: nginx.conf sends the catalog `
    + `service to ${catalogServers[0]}, so put every VAN file in that server's model`);
}
for (const source of sources.filter((s) => s.server === "po-odata-server" && s.model !== defaultModel)) {
  notes.push(`${source.uri} goes to po-odata-server, which serves MODEL (${defaultModel}), not ${source.model}: `
    + `set MODEL=${source.model} in .env, or give ${source.model} a server of its own with `
    + `make add-service SERVICE=${source.model} before make add-app`);
}
if (!existsSync(join(dir, "Dockerfile"))) {
  const pkgPath = join(dir, "package.json");
  if (!existsSync(pkgPath)) {
    fail(`${pkgPath} not found: the Dockerfile builds the app with its build script`);
  }
  const pkg = JSON.parse(read(pkgPath));
  const buildScript = pkg.scripts && pkg.scripts.build;
  if (!buildScript) {
    fail(`${pkgPath} has no build script, which the Dockerfile runs (SAP Fiori tools apps have one)`);
  }
  const dest = (/--dest(?:=|\s+)(\S+)/.exec(buildScript) || [])[1] || "dist";
  const has = (file) => existsSync(join(dir, file));
  const yarnBerry = /^yarn@[2-9]/.test(pkg.packageManager || "");
  let install;
  let build;
  if (has("yarn.lock")) {
    const files = ["package.json", "yarn.lock", ...(has(".yarnrc.yml") ? [".yarnrc.yml"] : [])];
    install = `# The yarn version in package.json "packageManager"\nRUN corepack enable\n\nCOPY ${files.join(" ")} ./\n`
      + `RUN yarn install ${yarnBerry ? "--immutable" : "--frozen-lockfile"}`;
    build = "yarn build";
  } else if (has("pnpm-lock.yaml")) {
    install = "RUN corepack enable\n\nCOPY package.json pnpm-lock.yaml ./\nRUN pnpm install --frozen-lockfile";
    build = "pnpm build";
  } else if (has("package-lock.json")) {
    install = "COPY package.json package-lock.json ./\nRUN npm ci";
    build = "npm run build";
  } else {
    install = "COPY package.json ./\nRUN npm install";
    build = "npm run build";
    notes.push(`${dir} has no lock file, so each build installs the latest matching versions`);
  }
  const args = read(join(sample, "Dockerfile")).match(/^ARG \w+_IMAGE=.*$/gm).join("\n");
  change(join(dir, "Dockerfile"), () => `# Written by make add-app, as frontend/poapp's: the app built, and served by nginx.
# Pinned by digest for reproducible builds. Update: docker buildx imagetools inspect <image>:<tag>
${args}

# ---- builder ----
FROM \${NODE_IMAGE} AS builder

WORKDIR /app

${install}

COPY . .
RUN ${build}

# ---- runtime ----
FROM \${NGINX_IMAGE}

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/${dest} /usr/share/nginx/html

# nginx-unprivileged runs as uid 101 and listens on 8080
EXPOSE 8080
`);
  if (!has(".dockerignore")) {
    change(join(dir, ".dockerignore"), () => `node_modules\n${dest}\n.yarn\n.pnp.*\n`);
  }
}

const nginxPath = join(dir, "nginx.conf");
if (existsSync(nginxPath)) {
  const conf = read(nginxPath);
  // nginx looks its upstreams up at start: the app waits for each server it names
  for (const server of [...conf.matchAll(/\b([a-z0-9-]+-odata-server)\b/g)].map((m) => m[1])) {
    if (!servers.includes(server)) {
      servers.push(server);
    }
  }
  for (const source of sources.filter((s) => s.server !== "po-odata-server" && !conf.includes(s.server))) {
    notes.push(`${nginxPath} must send ${source.uri} to ${source.server}:3000/odata/${source.version}/${source.model}/`);
  }
  if (catalogServers.length && !/catalogservice/i.test(conf)) {
    notes.push(`${nginxPath} must send /sap/opu/odata/IWFND/CATALOGSERVICE to ${catalogServers[0]}:3000, as is, `
      + `for the app's VAN annotation file`);
  }
  if (!/location\s*=\s*\/healthz/.test(conf)) {
    fail(`${nginxPath} has no /healthz, which the health checks call. Add, in its server block:
    location = /healthz {
        access_log off;
        return 200 "ok\\n";
    }`);
  }
} else {
  let conf = read(join(sample, "nginx.conf")).replace("http://po-odata-server:3000;", `http://${odataServer}:3000;`);
  const ui5 = ((manifest["sap.ui5"] || {}).dependencies || {}).minUI5Version;
  if (typeof ui5 === "string" && /^\d+\.\d+\.\d+$/.test(ui5)) {
    conf = conf.replace(/ui5\.sap\.com\/\d+\.\d+\.\d+\//g, `ui5.sap.com/${ui5}/`);
  } else {
    notes.push(`${nginxPath} loads UI5 ${/ui5\.sap\.com\/([\d.]+)\//.exec(conf)[1]}: set it to the app's version`);
  }
  // The OData URIs that /odata/ doesn't send to the right place as they are: SAP paths, such as
  // /sap/opu/odata/sap/YourSrv/ (to /odata/v2/YourSrv/, v4 for an OData V4 data source), and the
  // services of other servers
  const locations = sources
    .filter((source) => !(source.uri === `/odata/${source.version}/${source.model}/` && source.server === odataServer))
    .map((source) => `    location ${source.uri} {\n        proxy_pass http://${source.server}:3000/odata/${source.version}/${source.model}/;\n        proxy_set_header Host $host;\n    }\n\n`);
  // The catalog service's path, as is, for the VAN. nginx matches it case-insensitively, as Gateway does.
  if (catalogServers.length) {
    locations.push(`    location ~* "^/sap/opu/odata/iwfnd/catalogservice;" {\n        proxy_pass http://${catalogServers[0]}:3000;\n        proxy_set_header Host $host;\n    }\n\n`);
  }
  if (locations.length) {
    conf = conf.replace("    # UI5 isn't in the build", `${locations.join("")}    # UI5 isn't in the build`);
  }
  change(nginxPath, () => `# Written by make add-app, as frontend/poapp's\n${conf}`);
}

// ---- Compose ----

insert("docker-compose.yml", "  fiori-launchpad:\n", `  ${service}:
    # frontend/${folder}, added by make add-app. nginx serves it, and proxies its OData calls
    # to ${servers.join(" and ")}.
    build: ./frontend/${folder}
    image: ${service}:1.0.0
    ports:
      - "${port}:8080"
    depends_on:
${servers.map((server) => `      ${server}:\n        condition: service_healthy\n`).join("")}    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:8080/healthz"]
      interval: 10s
      timeout: 3s
      retries: 5
      start_period: 5s
      # Check every second while starting, so --wait returns quickly
      start_interval: 1s
    restart: unless-stopped
`);

// ---- Kubernetes ----

change(join("k8s", "base", service, "kustomization.yaml"), () => `# frontend/${folder}, added by make add-app: fiori-app with its own names, labels and image
# (${service}). Its nginx proxies its OData calls to ${servers.join(" and ")}.
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - ../fiori-app

labels:
  - pairs:
      app.kubernetes.io/name: ${service}
    includeSelectors: true

images:
  - name: po-fiori-app
    newName: ${service}

patches:
  - target:
      kind: Deployment
    options:
      allowNameChange: true
    patch: |-
      - op: replace
        path: /metadata/name
        value: ${service}
      - op: replace
        path: /spec/template/spec/containers/0/name
        value: ${service}
  - target:
      kind: Service
    options:
      allowNameChange: true
    patch: |-
      - op: replace
        path: /metadata/name
        value: ${service}
`);
insert("k8s/base/kustomization.yaml", "  # Every app as a tile\n",
  `  # frontend/${folder}, added by make add-app\n  - ${service}\n`);
exposeOnKind(service, node, port);
append("k8s/components/gateway/httproutes.yml", `---
# frontend/${folder}, added by make add-app. Its nginx proxies /odata/.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: ${folder}
  namespace: fiori
spec:
  parentRefs:
    - name: fiori
  hostnames:
    - ${route}
  rules:
    - backendRefs:
        - name: ${service}
          port: 8080
`);
append("k8s/overlays/published/kustomization.yaml", `  - name: ${service}
    newName: ghcr.io/your-github-user/${service}
    newTag: 1.0.0
`);
insert(".github/workflows/publish.yml", "            context: frontend/launchpad\n",
  `          - name: ${service}\n            context: frontend/${folder}\n`, "after");
// Built here, in no registry: Renovate would fail to look it up
insert(".github/renovate.json5", '        "fiori-launchpad",\n', `        "${service}",\n`, "after");

// ---- The launchpad and the Makefile ----

change("frontend/launchpad/apps.json", () => JSON.stringify([...appIds, service], null, 2) + "\n");
addToMakefileList("ADDED_APPS", `${folder}:${port}`);

// ---- Write ----

const written = write();

const tests = existsSync(join(dir, "webapp", "test", "integration", "opaTests.qunit.html"));
console.log(`Added frontend/${folder} as ${service}:
${written.map((path) => `  ${path}`).join("\n")}

On Docker:   http://localhost:${port}/, and as a tile in the launchpad (make start-compose)
On kind:     http://localhost:${port}/ (NodePort ${node}). An existing cluster gets the port only
             when it's created again: make k8s-down, then make k8s-up
Gateway:     http://${route}:8090/
OData:       ${servers.join(", ")}
OPA tests:   ${tests ? "in make opa and CI" : "none (webapp/test/integration/opaTests.qunit.html)"}`);
for (const note of notes) {
  console.log(`Note: ${note}`);
}
