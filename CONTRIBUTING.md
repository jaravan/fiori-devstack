# Contributing

Issues and pull requests are welcome. For a bug or a feature, [open an issue](https://github.com/jaravan/fiori-devstack/issues/new/choose) first. The OData server is [odata-prova](https://github.com/jaravan/odata-prova): a server bug, or a `metadata.xml` it can't handle, goes to [its issues](https://github.com/jaravan/odata-prova/issues/new/choose). A security issue goes in a private report, not an issue: see [SECURITY.md](SECURITY.md).

## Set up

You need Docker, Node.js 22 with Corepack (`corepack enable`, for the pinned Yarn 4), and for Kubernetes `kubectl` and [kind](https://kind.sigs.k8s.io/). On Windows, work in WSL: the Makefile needs a POSIX shell.

```sh
make k8s-up          # the whole stack on a local kind cluster (make k8s-down removes it)
make start-compose   # or on Docker Compose
make start-odata     # only the OData server, without Docker (port 3000)
make start-poapp     # the V2 app against that server, with live reload
```

## Test

The OPA tests of the apps run against a running stack (`make k8s-up` or `make start-compose`):

```sh
make opa
```

CI runs all of this on every push and pull request, plus kubeconform and kube-linter on the manifests.

## Changes

- One change per commit, with a [Conventional Commits](https://www.conventionalcommits.org/) message, e.g. `fix(poapp): ...`, `feat(k8s): ...`, `docs(readme): ...`. Say in the body why, not only what.
- `make add-app` and `make add-service` edit the Compose, Kubernetes, CI and Makefile files at fixed lines ([scripts/add-app.mjs](scripts/add-app.mjs), [add-service.mjs](scripts/add-service.mjs)). CI doesn't run them, so when you change one of those files, run both in a copy of the repo and check the result with `docker compose config` and `kubectl kustomize`.
- Keep the root README short. Reference material goes in [docs/](docs/) or the component READMEs.
- Only add third-party files, such as sample metadata or data, if their license allows it, and credit them in [NOTICE](NOTICE).
