# booksapp

Fiori Elements (OData V4, `sap.fe`) List Report and Object Page for books, with **draft**: Create, Edit, Save and Discard
work as on a CAP or RAP backend. It's backed by its own [odata-prova](https://github.com/jaravan/odata-prova) at
`/odata/v4/BooksSrv/`, serving the draft-enabled CAP service in [models/BooksSrv](../../models/BooksSrv/README.md). That's
separate from the server of the purchase order apps, so it keeps working whichever `MODEL` they serve. In Docker Compose
and Kubernetes, that server keeps its data in PostgreSQL (`books-db`), so saved books survive a restart, and on
Kubernetes two replicas share it. `make reset-books` deletes what was saved and goes back to the sample data; see
[Its data](../../models/BooksSrv/README.md#its-data), also for backups and why edits to the CSV files need a reset.

## Run

| Command      | Backend                                                                | Use it for                         |
| ------------ | ---------------------------------------------------------------------- | ---------------------------------- |
| `yarn start` | odata-prova on `localhost:3000`: start it with `make start-odata MODEL=BooksSrv` | UI work against the mock backend |
| `yarn build` | -                                                                      | builds `dist/`, which nginx serves |

In Docker Compose (port 8083) and Kubernetes the app is served from `dist/` by nginx instead; see [nginx.conf](nginx.conf)
and the [root README](../../README.md).

`yarn start` opens the app in a sandbox launchpad, [webapp/test/flpSandbox.html](webapp/test/flpSandbox.html); nginx
serves it too, at `/test/flpSandbox.html#booksapp-tile`. Only there does leaving an edited draft with the shell's back
button ask Save / Keep Draft / Discard Draft: Fiori Elements asks through the launchpad shell, so standalone
(`index.html`) the draft is kept without asking.

## Where things are

- [webapp/manifest.json](webapp/manifest.json) - data source, routing (the chapters table creates rows inline), and
  `minUI5Version`
- [webapp/annotations/annotation.xml](webapp/annotations/annotation.xml) - the UI: list columns, header, and the
  Object Page's General and Chapters sections
- [nginx.conf](nginx.conf) - `/odata/` proxy to `books-odata-server` and the UI5 CDN version; keep that version in sync
  with `minUI5Version`
- [webapp/test/integration](webapp/test/integration/) - OPA journey through the draft flows: create a book with a
  chapter and save it; edit it, change it, add a chapter and save; edit and discard. Each run creates its own book, so
  the journey can run again against the same server (CI runs it twice, through the NodePorts and the Gateway)
