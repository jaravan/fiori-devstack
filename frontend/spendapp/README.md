# spendapp

Fiori Elements (OData V4, `sap.fe`) **analytics** for purchasing: an Analytical List Page, with a chart of the order
value by status above a table grouped by company code with subtotals and a grand total, and a tree table of the
material groups. It shows the same purchase orders as the [V2](../poapp/README.md) and [V4](../poappv4/README.md) apps,
on the same [odata-prova](https://github.com/jaravan/odata-prova) at `/odata/v4/PurchaseOrderSrv/`: approve an order in
either, and its value moves from Open to Approved here.

The aggregation is declared in the service, [models/PurchaseOrderSrv/metadata.xml](../../models/PurchaseOrderSrv/metadata.xml)
(`Aggregation.ApplySupported`, with custom aggregates for the order value and its currency), and so is the material
groups' hierarchy (`Aggregation.RecursiveHierarchy` and `Hierarchy.RecursiveHierarchy`), so the server answers UI5's
`$apply` requests for both. The UI is in the app's annotations, as in the other apps. The orders are draft-enabled, and
`sap.fe` asks for active ones only, so a draft being edited isn't counted. Creating and deleting orders is left to the
purchase order apps. A chart takes one currency only,
so the orders are all in EUR.

The Analytical List Page opens at `index.html`, and the tree table at `index.html#MaterialGroupSet`. The hash is the
entity set's name, since `sap.fe` reads it as the path to bind the page to.

## Run

| Command      | Backend                                                           | Use it for                         |
| ------------ | ----------------------------------------------------------------- | ---------------------------------- |
| `yarn start` | odata-prova on `localhost:3000`: start it with `make start-odata` | UI work against the mock backend   |
| `yarn build` | -                                                                 | builds `dist/`, which nginx serves |

In Docker Compose (port 8082) and Kubernetes the app is served from `dist/` by nginx instead; see [nginx.conf](nginx.conf)
and the [root README](../../README.md).

## Where things are

- [webapp/manifest.json](webapp/manifest.json) - data source, routing (the Analytical List Page's chart and table
  views, and the tree table's hierarchy), and `minUI5Version`
- [webapp/annotations/annotation.xml](webapp/annotations/annotation.xml) - the UI: the chart, the table's columns, its
  grouping and totals (`UI.PresentationVariant`), the filter fields, the order value's currency, and the tree table's
  columns
- [nginx.conf](nginx.conf) - `/odata/` proxy to `po-odata-server` and the UI5 CDN version; keep that version in sync
  with `minUI5Version`
- [webapp/test/integration](webapp/test/integration/) - OPA journey through the chart, the grouped table (expanding
  a company code, filtering by status) and the tree table (expanding a material group a level at a time). It only
  reads, and its counts don't change when the other apps approve an order, so it can run next to them, and again,
  against the same server (CI runs them all twice, through the NodePorts and the Gateway)
