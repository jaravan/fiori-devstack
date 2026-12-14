sap.ui.define([], function () {
    "use strict";

    return {
        adaptNavigationParameterExtension: function (oSelectionVariant, oObjectInfo) {
            if (oObjectInfo.semanticObject === "p2p_poappv4") {
                // Remove every auto-passed parameter and select option
                oSelectionVariant.getParameterNames().forEach(function (sName) {
                    oSelectionVariant.removeParameter(sName);
                });
                oSelectionVariant.getSelectOptionsPropertyNames().forEach(function (sName) {
                    oSelectionVariant.removeSelectOption(sName);
                });

                // Pass only the desired filters
                var oContext = this.getView().getBindingContext();
                if (oContext) {
                    oSelectionVariant.addSelectOption("Supplier", "I", "EQ", oContext.getProperty("Supplier"));
                    oSelectionVariant.addSelectOption("Status", "I", "EQ", "Open");
                }
            }
        }
    };
});
