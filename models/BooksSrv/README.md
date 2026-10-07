# BooksSrv

The draft sample's service: a draft-enabled [CAP](https://cap.cloud.sap/) service, served by its own odata-prova
container (`books-odata-server`) for the [Books app](../../frontend/booksapp/README.md). `Books` is the draft root
(`@odata.draft.enabled`), `Chapters` a composition of it (draft node), and `Authors` an association that isn't
draft-enabled.

`metadata.xml` is CAP's output, unmodified, for this model:

```cds
namespace my;
using { cuid } from '@sap/cds/common';

entity Books : cuid {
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

service CatalogService {
  @odata.draft.enabled
  entity Books as projection on my.Books;
  entity Chapters as projection on my.Chapters;
  entity Authors as projection on my.Authors;
}
```

Compiled with `npx -p @sap/cds-dk cds compile <folder> --to edmx` (@sap/cds-dk 10.1.0). The files in `data/` have
no draft columns, like CAP's: odata-prova serves their rows as active entities.
