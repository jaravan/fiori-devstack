sap.ui.define(["sap/fe/test/ListReport", "sap/ui/test/OpaBuilder"], function (ListReport, OpaBuilder) {
  "use strict";

  // The tree table's row of the material group with this description, if it's shown
  function groupRow(oTable, sDescription) {
    return oTable.getRows().filter(function (oRow) {
      var oContext = oRow.getBindingContext();
      return oContext && oContext.getProperty("Description") === sDescription;
    })[0];
  }

  return new ListReport(
    { appId: "p2p.spendapp", componentId: "MaterialGroupsList", contextPath: "/MaterialGroupSet" },
    {
      actions: {
        // sap.fe.test's iExpandGroupRow finds a row by its group title, which tree rows don't
        // have, so this finds it by the group's description
        iExpandMaterialGroup: function (sDescription) {
          return OpaBuilder.create(this)
            .hasType("sap.ui.table.Table")
            .has(function (oTable) {
              return !!groupRow(oTable, sDescription);
            })
            .do(function (oTable) {
              groupRow(oTable, sDescription).expand();
            })
            .description("Expanding the material group " + sDescription)
            .execute();
        }
      }
    }
  );
});
