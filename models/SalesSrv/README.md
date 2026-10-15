# SalesSrv

The analytics sample's service: a [CAP](https://cap.cloud.sap/) service, served by its own odata-prova container
(`sales-odata-server`) for the [Sales app](../../frontend/salesapp/README.md). `Sales` can be aggregated
(`Aggregation.ApplySupported`, with custom aggregates for the revenue, the quantity and the currency), which the
Analytical List Page's chart and grouped table ask for with `$apply`. `Categories` is a recursive hierarchy
(`@hierarchy`), which the tree table asks for with `TopLevels` and `descendants`.

`metadata.xml` is CAP's output, unmodified, for this model:

```cds
// db/schema.cds
namespace my;

entity Sales {
  key ID   : Integer;
  year     : String(4);
  region   : String(20);
  country  : String(30);
  category : String(30);
  product  : String(40);
  quantity : Integer64;
  revenue  : Decimal(15, 2);
  currency : String(3);
}

entity Categories {
  key ID : Integer;
  name   : String(40);
  parent : Association to Categories;
}
```

```cds
// srv/service.cds
using { my } from '../db/schema';

service SalesService {
  @readonly entity Sales as projection on my.Sales;
  @readonly @hierarchy entity Categories as projection on my.Categories;
}

annotate SalesService.Sales with @(
  Aggregation.ApplySupported: {
    Transformations: ['aggregate', 'topcount', 'bottomcount', 'identity', 'concat', 'groupby', 'filter', 'search', 'orderby', 'top', 'skip'],
    GroupableProperties: [year, region, country, category, product, currency],
    AggregatableProperties: [{Property: revenue}, {Property: quantity}]
  },
  Aggregation.CustomAggregate #revenue: 'Edm.Decimal',
  Aggregation.CustomAggregate #quantity: 'Edm.Int64',
  Aggregation.CustomAggregate #currency: 'Edm.String'
) {
  revenue  @Measures.ISOCurrency: currency;
}
```

Compiled with `npx -p @sap/cds-dk cds compile srv --to edmx` (@sap/cds-dk 10.1.0). `quantity` is an `Integer64` because
UI5 reads an aggregated value with the property's type, and odata-prova answers a sum of integers as a decimal string,
which `Int64` accepts and `Int32` doesn't.

The files in `data/` hold 60 sales (two years, three regions with two countries each, five product categories) and the
category tree: Electronics (Computers, with Laptops and Desktops, and Phones) and Home (Kitchen and Furniture).
