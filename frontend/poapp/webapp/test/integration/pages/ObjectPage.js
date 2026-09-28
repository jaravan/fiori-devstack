sap.ui.define([
    "sap/ui/test/Opa5",
    "sap/ui/test/actions/Press",
    "sap/ui/test/matchers/PropertyStrictEquals"
], function (Opa5, Press, PropertyStrictEquals) {
    "use strict";

    Opa5.createPageObjects({
        onTheObjectPage: {
            actions: {
                // The ApprovePurchaseOrder function import (UI.Identification in the annotations)
                iPressApprove: function () {
                    return this.waitFor({
                        controlType: "sap.m.Button",
                        matchers: new PropertyStrictEquals({ name: "text", value: "Approve" }),
                        actions: new Press(),
                        errorMessage: "Approve button not found"
                    });
                }
            },
            assertions: {
                iSeeStatus: function (sStatus) {
                    return this.waitFor({
                        controlType: "sap.ui.core.Control",
                        matchers: function (oControl) {
                            return typeof oControl.getText === "function" && oControl.getText() === sStatus;
                        },
                        success: function () {
                            Opa5.assert.ok(true, "The Object Page shows status " + sStatus);
                        },
                        errorMessage: "The Object Page does not show status " + sStatus
                    });
                },
                iSeePurchaseOrder: function (sPurchaseOrderId) {
                    return this.waitFor({
                        controlType: "sap.m.Title",
                        matchers: new PropertyStrictEquals({ name: "text", value: sPurchaseOrderId }),
                        success: function () {
                            Opa5.assert.ok(true, "The Object Page shows purchase order " + sPurchaseOrderId);
                        },
                        errorMessage: "The Object Page for purchase order " + sPurchaseOrderId + " is not shown"
                    });
                }
            }
        }
    });
});
