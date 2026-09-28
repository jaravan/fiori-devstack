# TripPin (OData V4)

An example of a V4 service with actions and functions: bound to an entity
(`GetFavoriteAirline`, `ShareTrip`), and imported into the container (`GetNearestAirport`,
`ResetDataSource`). The server routes the calls, logs them with their parameters and answers
with what the return type allows, see the [odata-server README](../../odata-server/README.md#actions-and-functions).

```sh
make odata-up MODEL=TripPin
curl 'http://localhost:3000/odata/v4/TripPin/People?$select=UserName,FirstName,Gender'
curl 'http://localhost:3000/odata/v4/TripPin/GetNearestAirport(lat=33.9,lon=-118.4)'
```

Operations are served on V4, the protocol the metadata was written for. The V2 service has the
entity sets but not the operations, and leaves out the collection-valued properties.

`metadata.xml` is OData.org's TripPin service, unmodified
(https://services.odata.org/V4/TripPinServiceRW/$metadata). It has no data files: the server
generates mock data for every entity set. Some navigations are switched off at startup (logged),
because the metadata gives no join condition for them or their target has no entity set.
