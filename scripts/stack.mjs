// Shared by make add-app and make add-service (scripts/add-app.mjs, scripts/add-service.mjs).
// Their changes to the stack's files are kept in memory, and written only once every one of
// them has succeeded.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function stack(command) {
  function fail(message) {
    console.error(`make ${command}: ${message}`);
    process.exit(1);
  }

  const read = (path) => readFileSync(path, "utf8");
  const changes = new Map();
  const current = (path) => changes.get(path) ?? (existsSync(path) ? read(path) : "");
  const change = (path, update) => changes.set(path, update(current(path)));

  // Inserts text before or after a line that must be in the file once. The anchor is the start of
  // the line, indentation included, so a deeper one doesn't count.
  function insert(path, anchor, text, where = "before") {
    change(path, (content) => {
      const lineStart = (from) => {
        let at = content.indexOf(anchor, from);
        while (at > 0 && content[at - 1] !== "\n") {
          at = content.indexOf(anchor, at + 1);
        }
        return at;
      };
      const at = lineStart(0);
      if (at < 0 || lineStart(at + 1) >= 0) {
        fail(`${path} doesn't have '${anchor.trim()}' once, which marks where the new lines go: add them by hand`);
      }
      const index = where === "before" ? at : at + anchor.length;
      return content.slice(0, index) + text + content.slice(index);
    });
  }

  function append(path, text) {
    change(path, (content) => content.replace(/\n*$/, "\n") + text);
  }

  // Appends an entry to a 'NAME :=' line of the Makefile
  function addToMakefileList(name, entry) {
    change("Makefile", (content) => {
      const line = new RegExp(`^${name} :=(.*)$`, "m");
      if (!line.test(content)) {
        fail(`the Makefile has no '${name} :=' line`);
      }
      return content.replace(line, (all, list) => `${name} :=${list.replace(/\s*$/, "")} ${entry}`);
    });
  }

  // The entries of a 'NAME :=' line of the Makefile, each split at its colons
  const makefileList = (name) => [...read("Makefile").matchAll(new RegExp(`^${name} :=(.*)$`, "gm"))]
    .flatMap((m) => m[1].trim().split(/\s+/)).filter(Boolean).map((entry) => entry.split(":"));

  // The services added with make add-service, by model: their server and localhost port
  const addedServices = () => new Map(makefileList("ADDED_SERVICES")
    .map(([model, name, port]) => [model, { server: `${name}-odata-server`, port: Number(port) }]));

  // A port on localhost, for Compose and kind: portArg, or the lowest free one from `from`
  function hostPort(portArg, from) {
    const compose = read("docker-compose.yml");
    const used = new Set([
      3000, 8090,
      ...[...compose.matchAll(/"(?:\$\{\w+:-)?(\d+)\}?:\d+"/g)].map((m) => Number(m[1])),
      ...[...read("k8s/kind-config.yml").matchAll(/hostPort: (\d+)/g)].map((m) => Number(m[1])),
      ...makefileList("ADDED_APPS").map((entry) => Number(entry[1])),
      ...[...addedServices().values()].map((service) => service.port)
    ]);
    if (portArg) {
      const port = Number(portArg);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) {
        fail(`HOST_PORT must be a port from 1024 to 65535, not '${portArg}'`);
      }
      if (used.has(port)) {
        fail(`port ${port} is taken in docker-compose.yml, k8s/kind-config.yml or the Makefile`);
      }
      return port;
    }
    let port = from;
    while (used.has(port)) {
      port++;
    }
    return port;
  }

  // The lowest NodePort from 30080 that neither kind nor the nodeport overlay uses
  function nodePort() {
    const used = new Set([
      ...[...read("k8s/kind-config.yml").matchAll(/containerPort: (\d+)/g)].map((m) => Number(m[1])),
      ...[...read("k8s/overlays/nodeport/kustomization.yaml").matchAll(/value: (3\d{4})\b/g)].map((m) => Number(m[1]))
    ]);
    let port = 30080;
    while (used.has(port)) {
      port++;
    }
    if (port > 32767) {
      fail("no NodePort left in 30000-32767");
    }
    return port;
  }

  // A Service on a fixed NodePort, which k8s/kind-config.yml maps to a port on localhost
  function exposeOnKind(service, node, port) {
    append("k8s/overlays/nodeport/kustomization.yaml", `  - target:
      kind: Service
      name: ${service}
    patch: |-
      - op: add
        path: /spec/type
        value: NodePort
      - op: add
        path: /spec/ports/0/nodePort
        value: ${node}
`);
    insert("k8s/kind-config.yml", "      - containerPort: 30090",
      `      - containerPort: ${node} # ${service}\n        hostPort: ${port}\n`);
  }

  function write() {
    for (const [path, content] of changes) {
      mkdirSync(join(path, ".."), { recursive: true });
      writeFileSync(path, content);
    }
    return [...changes.keys()];
  }

  return { fail, read, change, insert, append, addToMakefileList, addedServices, hostPort, nodePort, exposeOnKind, write };
}
