sap.ui.define([
    'sap/fe/test/ObjectPage',
    'sap/ui/test/Opa5',
    'sap/ui/test/actions/Press',
    'sap/ui/test/matchers/PropertyStrictEquals'
], function(ObjectPage, Opa5, Press, PropertyStrictEquals) {
    'use strict';

    var CustomPageDefinitions = {
        actions: {
            // The ApprovePurchaseOrder bound action (UI.Identification in the annotations)
            iPressApprove: function () {
                return this.waitFor({
                    controlType: 'sap.m.Button',
                    matchers: new PropertyStrictEquals({ name: 'text', value: 'Approve' }),
                    actions: new Press(),
                    errorMessage: 'Approve button not found'
                });
            }
        },
        assertions: {
            iSeeStatus: function (sStatus) {
                return this.waitFor({
                    controlType: 'sap.ui.core.Control',
                    matchers: function (oControl) {
                        return typeof oControl.getText === 'function' && oControl.getText() === sStatus;
                    },
                    success: function () {
                        Opa5.assert.ok(true, 'The Object Page shows status ' + sStatus);
                    },
                    errorMessage: 'The Object Page does not show status ' + sStatus
                });
            }
        }
    };

    return new ObjectPage(
        {
            appId: 'p2p.poappv4',
            componentId: 'PurchaseOrderSetObjectPage',
            contextPath: '/PurchaseOrderSet'
        },
        CustomPageDefinitions
    );
});