sap.ui.define([
    "sap/ui/test/Opa5",
    "sap/ui/test/matchers/PropertyStrictEquals"
], function (Opa5, PropertyStrictEquals) {
    "use strict";

    Opa5.createPageObjects({
        onTheObjectPage: {
            assertions: {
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
