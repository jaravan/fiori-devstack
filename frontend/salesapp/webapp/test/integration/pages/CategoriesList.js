sap.ui.define(["sap/fe/test/ListReport", "sap/ui/test/OpaBuilder"], function (ListReport, OpaBuilder) {
  "use strict";

  // The tree table's row of the category with this name, if it's shown
  function categoryRow(oTable, sName) {
    return oTable.getRows().filter(function (oRow) {
      var oContext = oRow.getBindingContext();
      return oContext && oContext.getProperty("name") === sName;
    })[0];
  }

  return new ListReport(
    { appId: "sales.salesapp", componentId: "CategoriesList", contextPath: "/Categories" },
    {
      actions: {
        // sap.fe.test's iExpandGroupRow finds a row by its group title, which tree rows don't
        // have, so this finds it by the category's name
        iExpandCategory: function (sName) {
          return OpaBuilder.create(this)
            .hasType("sap.ui.table.Table")
            .has(function (oTable) {
              return !!categoryRow(oTable, sName);
            })
            .do(function (oTable) {
              categoryRow(oTable, sName).expand();
            })
            .description("Expanding the category " + sName)
            .execute();
        }
      }
    }
  );
});
