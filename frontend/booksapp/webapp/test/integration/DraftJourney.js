// The Fiori Elements draft flows against odata-prova: create and save, edit and save, edit and
// discard. Each run works on a book of its own, created with a unique title, so the counts it
// checks hold however often the journey runs against the same server (CI runs it twice: through
// the NodePorts and through the Gateway).
sap.ui.define(["sap/ui/test/opaQunit"], function (opaTest) {
  "use strict";
  var title = "Villette " + Date.now();
  // The semantic key, set on create only: 13 digits, unique per run like the title
  var isbn = "979" + String(Date.now()).slice(-10);
  var chapters = { property: "chapters" };
  var general = { section: "General" };

  return {
    run: function () {
      QUnit.module("Draft");

      opaTest("The list shows the books", function (Given, When, Then) {
        Given.iStartMyApp();
        Then.onTheList.iSeeThisPage();
        Then.onTheList.onTable().iCheckRows();
      });

      opaTest("Create a book with a chapter, and save it", function (Given, When, Then) {
        When.onTheList.onTable().iExecuteCreate();
        // The ISBN can't change after it's created, so Create asks for it first
        When.onTheObjectPage.onCreateDialog().iChangeDialogField({ property: "Books/isbn" }, isbn);
        When.onTheObjectPage.onCreateDialog().iExecuteCreate();
        Then.onTheObjectPage.iSeeObjectPageInEditMode();
        When.onTheObjectPage.onForm(general).iChangeField({ property: "title" }, title);
        When.onTheObjectPage.onTable(chapters).iExecuteCreate();
        Then.onTheObjectPage.onTable(chapters).iCheckRows(1);

        When.onTheObjectPage.onFooter().iExecuteSave();
        Then.onTheObjectPage.iSeeObjectPageInDisplayMode();
        Then.onTheObjectPage.onHeader().iCheckTitle(title);
        Then.onTheObjectPage.onTable(chapters).iCheckRows(1);
      });

      opaTest("Edit it, change it, add a chapter, and save", function (Given, When, Then) {
        When.onTheObjectPage.onHeader().iExecuteEdit();
        Then.onTheObjectPage.iSeeObjectPageInEditMode();
        When.onTheObjectPage.onForm(general).iChangeField({ property: "stock" }, "42");
        When.onTheObjectPage.onTable(chapters).iExecuteCreate();
        Then.onTheObjectPage.onTable(chapters).iCheckRows(2);

        When.onTheObjectPage.onFooter().iExecuteSave();
        Then.onTheObjectPage.iSeeObjectPageInDisplayMode();
        Then.onTheObjectPage.onForm(general).iCheckField({ property: "stock" }, "42");
        Then.onTheObjectPage.onTable(chapters).iCheckRows(2);
      });

      opaTest("Edit it, change it, then discard: it is as it was", function (Given, When, Then) {
        When.onTheObjectPage.onHeader().iExecuteEdit();
        Then.onTheObjectPage.iSeeObjectPageInEditMode();
        When.onTheObjectPage.onForm(general).iChangeField({ property: "title" }, "Not kept");
        When.onTheObjectPage.onFooter().iExecuteCancel();
        When.onTheObjectPage.onFooter().iConfirmCancel();
        Then.onTheObjectPage.iSeeObjectPageInDisplayMode();
        Then.onTheObjectPage.onHeader().iCheckTitle(title);
        Then.onTheObjectPage.onTable(chapters).iCheckRows(2);
      });

      // The app runs standalone, without a launchpad back button: start it again for the list
      opaTest("The list shows the saved book once", function (Given, When, Then) {
        Given.iTearDownMyApp();
        Given.iStartMyApp();
        Then.onTheList.onTable().iCheckRows({ title: title }, 1);
        Given.iTearDownMyApp();
      });
    }
  };
});
