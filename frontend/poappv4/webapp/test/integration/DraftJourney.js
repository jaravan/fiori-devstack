// The Fiori Elements draft flows on a purchase order: edit and save, edit and discard. It edits
// order 4500000002 and sets its supplier to a fixed name, so it holds however often it runs
// against the same server (CI runs it twice), and it doesn't touch what the other journeys check:
// the V2 and V4 apps approve 4500000001, and the analytics sample counts statuses and company codes.
sap.ui.define(["sap/ui/test/opaQunit"], function (opaTest) {
  "use strict";
  // The Basic Data form: its facet's ID (GeneralInfoFacet) in the General Information section
  var general = { section: "GeneralInformation", fieldGroup: "GeneralInfoFacet" };
  var supplier = "Nordic Steel Group AB";

  return {
    run: function () {
      QUnit.module("Draft");

      opaTest("Open a purchase order", function (Given, When, Then) {
        Given.iStartMyApp();
        When.onThePurchaseOrderSetList.onFilterBar().iExecuteSearch();
        When.onThePurchaseOrderSetList.onTable().iPressRow({ PurchaseOrderId: "4500000002" });
        Then.onThePurchaseOrderSetObjectPage.iSeeObjectPageInDisplayMode();
      });

      opaTest("Edit it, change the supplier, and save", function (Given, When, Then) {
        When.onThePurchaseOrderSetObjectPage.onHeader().iExecuteEdit();
        Then.onThePurchaseOrderSetObjectPage.iSeeObjectPageInEditMode();
        When.onThePurchaseOrderSetObjectPage.onForm(general).iChangeField({ property: "Supplier" }, supplier);

        When.onThePurchaseOrderSetObjectPage.onFooter().iExecuteSave();
        Then.onThePurchaseOrderSetObjectPage.iSeeObjectPageInDisplayMode();
        Then.onThePurchaseOrderSetObjectPage.onForm(general).iCheckField({ property: "Supplier" }, supplier);
      });

      opaTest("Edit it, change it, then discard: it is as it was", function (Given, When, Then) {
        When.onThePurchaseOrderSetObjectPage.onHeader().iExecuteEdit();
        Then.onThePurchaseOrderSetObjectPage.iSeeObjectPageInEditMode();
        When.onThePurchaseOrderSetObjectPage.onForm(general).iChangeField({ property: "Supplier" }, "Not kept");
        When.onThePurchaseOrderSetObjectPage.onFooter().iExecuteCancel();
        When.onThePurchaseOrderSetObjectPage.onFooter().iConfirmCancel();
        Then.onThePurchaseOrderSetObjectPage.iSeeObjectPageInDisplayMode();
        Then.onThePurchaseOrderSetObjectPage.onForm(general).iCheckField({ property: "Supplier" }, supplier);
        Given.iTearDownMyApp();
      });
    }
  };
});
