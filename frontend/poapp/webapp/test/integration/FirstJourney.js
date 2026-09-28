sap.ui.define([
    "sap/ui/test/opaQunit"
], function (opaTest) {
    "use strict";

    // Same journey as the V4 app (poappv4), against the V2 service
    QUnit.module("First journey");

    opaTest("Start application", function (Given, When, Then) {
        Given.iStartMyAppInAFrame(sap.ui.require.toUrl("p2p/poapp") + "/index.html");

        Then.onTheListReport.iSeeThisPage();
    });

    opaTest("Navigate to ObjectPage", function (Given, When, Then) {
        When.onTheListReport.iExecuteSearch();

        Then.onTheListReport.iSeeRows();

        When.onTheListReport.iPressRow("4500000001");
        Then.onTheObjectPage.iSeePurchaseOrder("4500000001");
    });

    opaTest("Approve the purchase order", function (Given, When, Then) {
        // ApprovePurchaseOrder sets Status to Approved (models/PurchaseOrderSrv/config.json)
        When.onTheObjectPage.iPressApprove();
        Then.onTheObjectPage.iSeeStatus("Approved");

        Then.iTeardownMyApp();
    });
});
