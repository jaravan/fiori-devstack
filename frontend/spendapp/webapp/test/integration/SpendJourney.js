// The analytical side of Fiori Elements V4 against odata-prova: the Analytical List Page asks for
// the chart and the grouped table with $apply (groupby, aggregate, concat for the totals), on the
// purchase orders the V2 and V4 apps show, and the tree table for the material group hierarchy
// with TopLevels and descendants. Those apps approve an order, which changes its status
// but not the counts here: other orders stay open, and no company code changes. So the journey
// holds however often it runs, next to theirs, against the same server (CI runs them all twice:
// through the NodePorts and through the Gateway).
sap.ui.define(["sap/ui/test/opaQunit"], function (opaTest) {
  "use strict";

  return {
    run: function () {
      QUnit.module("Analytical List Page");

      // Open, Approved, Completed and Cancelled
      opaTest("The chart shows the order value of each status", function (Given, When, Then) {
        Given.iStartMyApp();
        Then.onTheSpend.iSeeThisPage();
        Then.onTheSpend.onChart().iSeeChartVisible();
        Then.onTheSpend.onChart().iCheckItems(4);
      });

      // The rows the table counts are its group rows, the orders, the subtotals and the grand total
      opaTest("The table groups the orders by company code, with totals", function (Given, When, Then) {
        Then.onTheSpend.onTable().iCheckRows(4);
        When.onTheSpend.onTable().iExpandGroupRow(1, "Company Code: 2000");
        Then.onTheSpend.onTable().iCheckRows(19);
      });

      // Nothing cancels or reopens an order, so Cancelled keeps its orders: six, in all three company codes
      opaTest("Filtering by status narrows the chart and the table", function (Given, When, Then) {
        When.onTheSpend.onFilterBar().iChangeFilterField({ property: "Status" }, "Cancelled").and.iExecuteSearch();
        Then.onTheSpend.onChart().iCheckItems(1);
        Then.onTheSpend.onTable().iCheckRows(4);
        Given.iTearDownMyApp();
      });

      QUnit.module("Tree table");

      // Direct and Indirect Materials; Direct has four groups below it, Metals two
      opaTest("The material groups show as a tree, expanded a level at a time", function (Given, When, Then) {
        Given.iStartMyApp("MaterialGroupSet");
        Then.onTheMaterialGroups.onTable().iCheckRows(2);
        When.onTheMaterialGroups.iExpandMaterialGroup("Direct Materials");
        Then.onTheMaterialGroups.onTable().iCheckRows(6);
        When.onTheMaterialGroups.iExpandMaterialGroup("Metals");
        Then.onTheMaterialGroups.onTable().iCheckRows(8);
        Given.iTearDownMyApp();
      });
    }
  };
});
