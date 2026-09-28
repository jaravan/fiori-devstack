sap.ui.define([
    "sap/ui/test/opaQunit"
], function (opaTest) {
    "use strict";

    var Journey = {
        run: function() {
            QUnit.module("First journey");

            opaTest("Start application", function (Given, When, Then) {
                Given.iStartMyApp();

                Then.onThePurchaseOrderSetList.iSeeThisPage();

            });


            opaTest("Navigate to ObjectPage", function (Given, When, Then) {
                // Note: this test will fail if the ListReport page doesn't show any data
                
                When.onThePurchaseOrderSetList.onFilterBar().iExecuteSearch();
                
                Then.onThePurchaseOrderSetList.onTable().iCheckRows();

                When.onThePurchaseOrderSetList.onTable().iPressRow(0);
                Then.onThePurchaseOrderSetObjectPage.iSeeThisPage();

            });

            opaTest("Approve the purchase order", function (Given, When, Then) {
                // ApprovePurchaseOrder sets Status to Approved (models/PurchaseOrderSrv/config.json)
                When.onThePurchaseOrderSetObjectPage.iPressApprove();
                Then.onThePurchaseOrderSetObjectPage.iSeeStatus("Approved");
            });

            opaTest("Teardown", function (Given, When, Then) { 
                // Cleanup
                Given.iTearDownMyApp();
            });
        }
    }

    return Journey;
});