sap.ui.define([
    "sap/ui/test/Opa5",
    "sap/ui/test/actions/Press",
    "sap/ui/test/matchers/PropertyStrictEquals",
    "sap/ui/test/matchers/BindingPath"
], function (Opa5, Press, PropertyStrictEquals, BindingPath) {
    "use strict";

    var SMART_FILTER_BAR = "sap.ui.comp.smartfilterbar.SmartFilterBar";

    Opa5.createPageObjects({
        onTheListReport: {
            actions: {
                iExecuteSearch: function () {
                    // Go is ignored until the filter bar has initialised
                    return this.waitFor({
                        controlType: SMART_FILTER_BAR,
                        check: function (aFilterBars) {
                            return aFilterBars[0].isInitialised();
                        },
                        success: function () {
                            this.waitFor({
                                controlType: "sap.m.Button",
                                matchers: new PropertyStrictEquals({ name: "text", value: "Go" }),
                                actions: new Press(),
                                errorMessage: "Go button not found"
                            });
                        },
                        errorMessage: "Filter bar did not initialise"
                    });
                },

                iPressRow: function (sPurchaseOrderId) {
                    return this.waitFor({
                        controlType: "sap.m.ColumnListItem",
                        // The active order: drafts are keyed IsActiveEntity=false
                        matchers: new BindingPath({ path: "/PurchaseOrderSet(PurchaseOrderId='" + sPurchaseOrderId + "',IsActiveEntity=true)" }),
                        actions: new Press(),
                        errorMessage: "Row for purchase order " + sPurchaseOrderId + " not found"
                    });
                }
            },

            assertions: {
                iSeeThisPage: function () {
                    return this.waitFor({
                        controlType: SMART_FILTER_BAR,
                        success: function () {
                            Opa5.assert.ok(true, "The List Report is shown");
                        },
                        errorMessage: "The List Report is not shown"
                    });
                },

                iSeeRows: function () {
                    return this.waitFor({
                        controlType: "sap.m.Table",
                        check: function (aTables) {
                            return aTables[0].getItems().length > 0;
                        },
                        success: function (aTables) {
                            Opa5.assert.ok(true, "The table shows " + aTables[0].getItems().length + " rows");
                        },
                        errorMessage: "The table shows no rows"
                    });
                }
            }
        }
    });
});
