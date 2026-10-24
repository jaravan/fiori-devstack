sap.ui.require(
  [
    "sap/fe/test/JourneyRunner",
    "p2p/spendapp/test/integration/SpendJourney",
    "p2p/spendapp/test/integration/pages/SpendList",
    "p2p/spendapp/test/integration/pages/MaterialGroupsList"
  ],
  function (JourneyRunner, SpendJourney, SpendList, MaterialGroupsList) {
    "use strict";
    new JourneyRunner({ launchUrl: sap.ui.require.toUrl("p2p/spendapp") + "/index.html" }).run(
      { pages: { onTheSpend: SpendList, onTheMaterialGroups: MaterialGroupsList } },
      SpendJourney.run
    );
  }
);
