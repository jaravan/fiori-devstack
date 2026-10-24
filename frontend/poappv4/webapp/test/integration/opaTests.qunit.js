sap.ui.require(
    [
        'sap/fe/test/JourneyRunner',
        'p2p/poappv4/test/integration/FirstJourney',
        'p2p/poappv4/test/integration/DraftJourney',
		'p2p/poappv4/test/integration/pages/PurchaseOrderSetList',
		'p2p/poappv4/test/integration/pages/PurchaseOrderSetObjectPage'
    ],
    function(JourneyRunner, opaJourney, draftJourney, PurchaseOrderSetList, PurchaseOrderSetObjectPage) {
        'use strict';
        var JourneyRunner = new JourneyRunner({
            // start index.html in web folder
            launchUrl: sap.ui.require.toUrl('p2p/poappv4') + '/index.html'
        });

       
        JourneyRunner.run(
            {
                pages: { 
					onThePurchaseOrderSetList: PurchaseOrderSetList,
					onThePurchaseOrderSetObjectPage: PurchaseOrderSetObjectPage
                }
            },
            opaJourney.run,
            draftJourney.run
        );
    }
);
