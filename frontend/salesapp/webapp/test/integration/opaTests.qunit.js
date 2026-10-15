sap.ui.require(
  ["sap/fe/test/JourneyRunner", "sales/salesapp/test/integration/AnalyticsJourney", "sales/salesapp/test/integration/pages/SalesList", "sales/salesapp/test/integration/pages/CategoriesList"],
  function (JourneyRunner, AnalyticsJourney, SalesList, CategoriesList) {
    "use strict";
    new JourneyRunner({ launchUrl: sap.ui.require.toUrl("sales/salesapp") + "/index.html" }).run(
      { pages: { onTheSales: SalesList, onTheCategories: CategoriesList } },
      AnalyticsJourney.run
    );
  }
);
