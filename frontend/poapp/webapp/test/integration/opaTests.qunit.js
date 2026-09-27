sap.ui.require(
    [
        "sap/ui/test/Opa5",
        "p2p/poapp/test/integration/pages/ListReport",
        "p2p/poapp/test/integration/pages/ObjectPage",
        "p2p/poapp/test/integration/FirstJourney"
    ],
    function (Opa5) {
        "use strict";

        Opa5.extendConfig({
            autoWait: true,
            timeout: 30
        });

        QUnit.start();
    }
);
