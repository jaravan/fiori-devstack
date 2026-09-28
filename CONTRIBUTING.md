# Contributing

Issues and pull requests are welcome. For a bug, a feature, or a `metadata.xml` the server can't handle, [open an issue](https://github.com/jaravan/fiori-devstack/issues/new/choose) first.

## Set up

You need Docker, Node.js 22 with Corepack (`corepack enable`, for the pinned Yarn 4), and for Kubernetes `kubectl` and [kind](https://kind.sigs.k8s.io/). On Windows, work in WSL: the Makefile needs a POSIX shell.

```sh
make k8s-up          # the whole stack on a local kind cluster (make k8s-down removes it)
make start-compose   # or on Docker Compose
make dev-odata       # only the OData server, restarting on changes (port 3000)
make start-poapp     # the V2 app against that server, with live reload
```

## Test

```sh
cd odata-server && yarn install && yarn test   # the server's test suite
```

The OPA tests of both apps run against a running stack (`make k8s-up` or `make start-compose`):

```sh
npx ui5-test-runner@5.14.1 --url http://localhost:8080/test/integration/opaTests.qunit.html --url http://localhost:8081/test/integration/opaTests.qunit.html
```

CI runs all of this on every push and pull request, plus kubeconform and kube-linter on the manifests.

## Changes

- One change per commit, with a [Conventional Commits](https://www.conventionalcommits.org/) message, e.g. `fix(odata-server): ...`, `feat(k8s): ...`, `docs(readme): ...`. Say in the body why, not only what.
- A server fix comes with a test that fails without it. For a metadata problem, add the smallest `metadata.xml` that shows it under `odata-server/test/fixtures/`.
- Tests use the fixtures, not `models/`: the example data there may change.
- Keep the root README short. Reference material goes in [docs/](docs/) or the component READMEs.
- Only add third-party files, such as sample metadata or data, if their license allows it, and credit them in [NOTICE](NOTICE).
