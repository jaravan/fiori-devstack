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
// Nothing is written unless every file can be changed.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

function fail(message) {
  console.error(`make add-app: ${message}`);
  process.exit(1);
}

const [appArg, portArg] = process.argv.slice(2);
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

const read = (path) => readFileSync(path, "utf8");
const changes = new Map();
const change = (path, update) => changes.set(path, update(changes.get(path) ?? (existsSync(path) ? read(path) : "")));

// Inserts text before or after a line that must be in the file once
function insert(path, anchor, text, where = "before") {
  change(path, (content) => {
    const at = content.indexOf(anchor);
    if (at < 0 || content.indexOf(anchor, at + 1) >= 0) {
      fail(`${path} doesn't have '${anchor.trim()}' once, where ${service} goes: add it by hand`);
    }
    const index = where === "before" ? at : at + anchor.length;
    return content.slice(0, index) + text + content.slice(index);
  });
}

function append(path, text) {
  change(path, (content) => content.replace(/\n*$/, "\n") + text);
}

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
const appIds = JSON.parse(read("frontend/launchpad/apps.json"));

// ---- Ports: localhost (Compose and kind) and the NodePort kind maps to it ----

const kindConfig = read("k8s/kind-config.yml");
const nodeportOverlay = read("k8s/overlays/nodeport/kustomization.yaml");
const makefile = read("Makefile");
const usedPorts = new Set([
  3000, 8090,
  ...[...compose.matchAll(/"(?:\$\{\w+:-)?(\d+)\}?:\d+"/g)].map((m) => Number(m[1])),
  ...[...kindConfig.matchAll(/hostPort: (\d+)/g)].map((m) => Number(m[1])),
  ...[...makefile.matchAll(/^ADDED_APPS :=(.*)$/gm)].flatMap((m) => m[1].trim().split(/\s+/))
    .filter(Boolean).map((a) => Number(a.split(":")[1]))
]);
let port;
if (portArg) {
  port = Number(portArg);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    fail(`HOST_PORT must be a port from 1024 to 65535, not '${portArg}'`);
  }
  if (usedPorts.has(port)) {
    fail(`port ${port} is taken in docker-compose.yml, k8s/kind-config.yml or the Makefile`);
  }
} else {
  port = 8080;
  while (usedPorts.has(port)) {
    port++;
  }
}
const usedNodePorts = new Set([
  ...[...kindConfig.matchAll(/containerPort: (\d+)/g)].map((m) => Number(m[1])),
  ...[...nodeportOverlay.matchAll(/value: (3\d{4})\b/g)].map((m) => Number(m[1]))
]);
let nodePort = 30080;
while (usedNodePorts.has(nodePort)) {
  nodePort++;
}
if (nodePort > 32767) {
  fail("no NodePort left in 30000-32767");
}

// ---- Its Dockerfile, nginx.conf and .dockerignore, if it has none ----

const sample = "frontend/poapp";
const notes = [];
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
  if (!/location\s*=\s*\/healthz/.test(read(nginxPath))) {
    fail(`${nginxPath} has no /healthz, which the health checks call. Add, in its server block:
    location = /healthz {
        access_log off;
        return 200 "ok\\n";
    }`);
  }
} else {
  let conf = read(join(sample, "nginx.conf"));
  const ui5 = ((manifest["sap.ui5"] || {}).dependencies || {}).minUI5Version;
  if (typeof ui5 === "string" && /^\d+\.\d+\.\d+$/.test(ui5)) {
    conf = conf.replace(/ui5\.sap\.com\/\d+\.\d+\.\d+\//g, `ui5.sap.com/${ui5}/`);
  } else {
    notes.push(`${nginxPath} loads UI5 ${/ui5\.sap\.com\/([\d.]+)\//.exec(conf)[1]}: set it to the app's version`);
  }
  // Absolute OData URIs other than /odata/...: the server's path for the same service, by its
  // last segment (/sap/opu/odata/sap/YourSrv/ to /odata/v2/YourSrv/)
  const locations = Object.values(sapApp.dataSources || {})
    .filter((source) => (source.type || "OData") === "OData" && typeof source.uri === "string")
    .filter((source) => source.uri.startsWith("/") && !source.uri.startsWith("/odata/"))
    .map((source) => {
      const uri = source.uri.split("?")[0].replace(/\/*$/, "/");
      const version = String((source.settings || {}).odataVersion || "2.0").startsWith("4") ? "v4" : "v2";
      const model = uri.split("/").filter(Boolean).pop();
      notes.push(`${nginxPath} sends ${uri} to /odata/${version}/${model}/ on po-odata-server: the model's folder must be models/${model}`);
      return `    location ${uri} {\n        proxy_pass http://po-odata-server:3000/odata/${version}/${model}/;\n        proxy_set_header Host $host;\n    }\n\n`;
    });
  if (locations.length) {
    conf = conf.replace("    # UI5 isn't in the build", `${locations.join("")}    # UI5 isn't in the build`);
  }
  change(nginxPath, () => `# Written by make add-app, as frontend/poapp's\n${conf}`);
}

// ---- Compose ----

insert("docker-compose.yml", "  fiori-launchpad:\n", `  ${service}:
    # frontend/${folder}, added by make add-app. nginx serves it, and proxies /odata/ to
    # po-odata-server.
    build: ./frontend/${folder}
    image: ${service}:1.0.0
    ports:
      - "${port}:8080"
    depends_on:
      po-odata-server:
        condition: service_healthy
    healthcheck:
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
# (${service}). Its nginx proxies /odata/ to po-odata-server.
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
append("k8s/overlays/nodeport/kustomization.yaml", `  - target:
      kind: Service
      name: ${service}
    patch: |-
      - op: add
        path: /spec/type
        value: NodePort
      - op: add
        path: /spec/ports/0/nodePort
        value: ${nodePort}
`);
insert("k8s/kind-config.yml", "      - containerPort: 30090",
  `      - containerPort: ${nodePort} # ${service}\n        hostPort: ${port}\n`);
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
change("Makefile", (content) => {
  const line = /^ADDED_APPS :=(.*)$/m;
  if (!line.test(content)) {
    fail("the Makefile has no 'ADDED_APPS :=' line");
  }
  return content.replace(line, (all, apps) => `ADDED_APPS :=${apps.replace(/\s*$/, "")} ${folder}:${port}`);
});

// ---- Write ----

for (const [path, content] of changes) {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, content);
}

const tests = existsSync(join(dir, "webapp", "test", "integration", "opaTests.qunit.html"));
console.log(`Added frontend/${folder} as ${service}:
${[...changes.keys()].map((path) => `  ${path}`).join("\n")}

On Docker:   http://localhost:${port}/, and as a tile in the launchpad (make start-compose)
On kind:     http://localhost:${port}/ (NodePort ${nodePort}). An existing cluster gets the port only
             when it's created again: make k8s-down, then make k8s-up
Gateway:     http://${route}:8090/
OPA tests:   ${tests ? "in make opa and CI" : "none (webapp/test/integration/opaTests.qunit.html)"}`);
for (const note of notes) {
  console.log(`Note: ${note}`);
}
