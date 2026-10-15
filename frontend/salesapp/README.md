# salesapp

Fiori Elements (OData V4, `sap.fe`) **analytics** for sales: an Analytical List Page, with a chart of the revenue by
category above a table grouped by region with subtotals and a grand total, and a tree table of the product categories.
It's backed by its own [odata-prova](https://github.com/jaravan/odata-prova) at `/odata/v4/SalesSrv/`, serving the CAP
service in [models/SalesSrv](../../models/SalesSrv/README.md), which answers UI5's `$apply` requests with the aggregates
and the hierarchy. That's separate from the server of the purchase order apps, so it keeps working whichever `MODEL`
they serve.

The Analytical List Page opens at `index.html`, and the tree table at `index.html#Categories`.

## Run

| Command      | Backend                                                                          | Use it for                         |
| ------------ | -------------------------------------------------------------------------------- | ---------------------------------- |
| `yarn start` | odata-prova on `localhost:3000`: start it with `make start-odata MODEL=SalesSrv` | UI work against the mock backend   |
| `yarn build` | -                                                                                | builds `dist/`, which nginx serves |

In Docker Compose (port 8083) and Kubernetes the app is served from `dist/` by nginx instead; see [nginx.conf](nginx.conf)
and the [root README](../../README.md).

## Where things are

- [webapp/manifest.json](webapp/manifest.json) - data source, routing (the Analytical List Page's chart and table views,
  and the tree table's hierarchy), and `minUI5Version`
- [webapp/annotations/annotation.xml](webapp/annotations/annotation.xml) - the UI: the chart, the table's columns, its
  grouping and totals (`UI.PresentationVariant`), and the filter fields
- [nginx.conf](nginx.conf) - `/odata/` proxy to `sales-odata-server` and the UI5 CDN version; keep that version in sync
  with `minUI5Version`
- [webapp/test/integration](webapp/test/integration/) - OPA journey through the chart, the grouped table (expanding a
  region, filtering by one) and the tree table (expanding a category a level at a time). It only reads, so it can run
  again against the same server (CI runs it twice, through the NodePorts and the Gateway)
