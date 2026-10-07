sap.ui.require(
  ["sap/fe/test/JourneyRunner", "bookshop/booksapp/test/integration/DraftJourney", "bookshop/booksapp/test/integration/pages/BooksList", "bookshop/booksapp/test/integration/pages/BooksObjectPage"],
  function (JourneyRunner, DraftJourney, BooksList, BooksObjectPage) {
    "use strict";
    new JourneyRunner({ launchUrl: sap.ui.require.toUrl("bookshop/booksapp") + "/index.html" }).run(
      { pages: { onTheList: BooksList, onTheObjectPage: BooksObjectPage } },
      DraftJourney.run
    );
  }
);
