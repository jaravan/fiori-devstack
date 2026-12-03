# BooksSrv

The draft sample's service: a draft-enabled [CAP](https://cap.cloud.sap/) service, served by its own odata-prova
container (`books-odata-server`) for the [Books app](../../frontend/booksapp/README.md). `Books` is the draft root
(`@odata.draft.enabled`), `Chapters` a composition of it (draft node), and `Authors` an association that isn't
draft-enabled.

`metadata.xml` is CAP's output, unmodified, for this model, in `db/model.cds`:

```cds
namespace my;
using { cuid } from '@sap/cds/common';

entity Books : cuid {
  isbn     : String(13) @Core.Immutable;
  title    : String(111);
  stock    : Integer;
  author   : Association to Authors;
  chapters : Composition of many Chapters on chapters.book = $self;
}
entity Chapters : cuid {
  book  : Association to Books;
  title : String;
  pages : Integer;
}
entity Authors {
  key ID : Integer;
  name   : String(111);
}
```

and this service, in `srv/service.cds`:

```cds
using my from '../db/model';

service CatalogService {
  @odata.draft.enabled
  @Common.SemanticKey: [isbn]
  entity Books as projection on my.Books;
  entity Chapters as projection on my.Chapters;
  entity Authors as projection on my.Authors;
}
```

Compiled with `npx -p @sap/cds-dk cds compile db srv --to edmx` (@sap/cds-dk 10.1.0). The ISBN is the semantic key:
the list marks your own draft on it, and it is set when a book is created and can't change after (`Core.Immutable`),
as Fiori Elements also puts it in the URL. The files in `data/` have no draft columns, like CAP's: odata-prova serves
their rows as active entities.

## Its data

On Docker Compose and Kubernetes, the server keeps this service's data in PostgreSQL (`books-db`), not only in memory:
the first start seeds the database from `data/`, and every start after that loads what was saved, so books saved in the
app are still there after `make stop-compose` and `make start-compose`. On Docker, the database's files are in the
`books-db-data` volume of the Docker engine you run Compose on.

- **Edits to `data/` don't show up by themselves.** Once the database has data, the server loads it instead of the
  files. Reset it to see them.
- **A changed `metadata.xml`** needs no reset: the next start adapts the saved rows to it, unless the keys changed.
- **To reset it** to the data in `data/`, run `make reset-books`. It deletes the database's volume, with every book saved
  since, for good, and starts the draft sample again (the rest of the stack keeps running). `docker compose down -v`
  does the same for the whole stack. On Kubernetes, `make k8s-clean`, then deploy again.
- **To keep what was saved,** back it up first. With `--clean`, the backup replaces the server's tables when it's
  restored, whatever they hold by then, e.g. after a reset. Keep the file out of git.

  ```sh
  docker compose exec books-db pg_dump -U books --clean --if-exists books > books-backup.sql
  # later, with the stack running:
  docker compose exec -T books-db psql -q -U books -d books < books-backup.sql
  docker compose restart books-odata-server
  ```
