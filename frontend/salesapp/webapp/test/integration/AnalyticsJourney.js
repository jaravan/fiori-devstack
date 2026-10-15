// The analytical side of Fiori Elements V4 against odata-prova: the Analytical List Page asks for
// the chart and the grouped table with $apply (groupby, aggregate, concat for the totals), and the
// tree table for the category hierarchy with TopLevels and descendants. The data is only read, so
// the counts hold however often the journey runs against the same server (CI runs it twice:
// through the NodePorts and through the Gateway).
sap.ui.define(["sap/ui/test/opaQunit"], function (opaTest) {
  "use strict";

  return {
    run: function () {
      QUnit.module("Analytical List Page");

      opaTest("The chart shows the revenue of each category", function (Given, When, Then) {
        Given.iStartMyApp();
        Then.onTheSales.iSeeThisPage();
        Then.onTheSales.onChart().iSeeChartVisible();
        Then.onTheSales.onChart().iCheckItems(5);
      });

      // The rows the table counts are its group rows, the sales, the subtotals and the grand total
      opaTest("The table groups the sales by region, with totals", function (Given, When, Then) {
        Then.onTheSales.onTable().iCheckRows(4);
        When.onTheSales.onTable().iExpandGroupRow(1, "Region: EMEA");
        Then.onTheSales.onTable().iCheckRows(25);
      });

      opaTest("Filtering by region narrows the chart and the table", function (Given, When, Then) {
        When.onTheSales.onFilterBar().iChangeFilterField({ property: "region" }, "APJ").and.iExecuteSearch();
        Then.onTheSales.onChart().iCheckItems(5);
        Then.onTheSales.onTable().iCheckRows(2);
        Given.iTearDownMyApp();
      });

      QUnit.module("Tree table");

      opaTest("The categories show as a tree, expanded a level at a time", function (Given, When, Then) {
        Given.iStartMyApp("Categories");
        Then.onTheCategories.onTable().iCheckRows(2);
        When.onTheCategories.iExpandCategory("Electronics");
        Then.onTheCategories.onTable().iCheckRows(4);
        When.onTheCategories.iExpandCategory("Computers");
        Then.onTheCategories.onTable().iCheckRows(6);
        Given.iTearDownMyApp();
      });
    }
  };
});
