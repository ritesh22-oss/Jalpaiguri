# Jalpaiguri location directory

The v1 seed in `src/data/jalpaiguriLocationDirectory.v1.json` contains 243 records. The public picker exposes 197. Admin Dashboard → Place and location directory corrections lists the 46 research entries that require review and accepts user reports about missing areas, names, aliases, geometry, ward evidence and sources. Reports enter a moderation queue. Acceptance records the moderator and review time. Publication requires a separately reviewed directory version.

## Verify and publish an update

1. Obtain the current municipal boundary, ward GIS layer or delimitation notification, and public para and road registers from the municipality. Compare ward identifiers against the Local Government Directory. The current machine-readable ward geometry has not been obtained. [Jalpaiguri Municipality](https://jalpaiguri.gov.in/public-utility/jalpaiguri-municipality/) · [Local Government Directory](https://lgdirectory.gov.in/) · [Historical SUDA map](https://sudawb.org/uploads/digitaldoc/NULM/SUH/SUDA_285_2016%28PART%29/CP_01.pdf#page=148)
2. Keep separate records for city wards and Sadar gram panchayats. Compare public signs, municipal registers and corroborating public sources. Record aliases as search variants until local evidence supports the equivalence. Verify postal codes, names and geometry independently.
3. Use licensed OSM exports for additional named features. Keep the OSM ID, feature type, extract date and source URL. Nodes remain representative points. Record the source and verification date for any independently sourced polygon. Display © OpenStreetMap contributors and retain the applicable ODbL obligations. [OSM attribution and licence](https://www.openstreetmap.org/copyright)
4. Record the reviewer, evidence, verification date, ward if corroborated, competing names and decision. Keep stable IDs and publish a reviewed incremental version. Preserve nulls where evidence is missing. A user's personal map label stays session-local.

## Provider and deployment

The directory and bundled regional PMTiles map are independent of online search. Online predictions and geocoding use the existing configured Google Maps provider or Android bridge. Deploy the accompanying backend and Firestore rules for server-side address conflict metadata and the expanded review topics. Availability depends on authorized keys, enabled APIs, billing and quotas. Configure restrictions, quotas and alerts in the existing Google project. The picker uses Places session tokens, fetches details on selection and attributes provider results. Raw reverse-geocode results are deduplicated only while requests are in flight. [Google Maps Places terms and attribution](https://developers.google.com/maps/documentation/places/web-service/policies) · [Geocoding terms and attribution](https://developers.google.com/maps/documentation/geocoding/policies)

Device coverage verification remains independent of the selected browsing origin. A confirmed outside origin changes proximity for available content. It does not grant access to GPS-gated resident services. On-device field testing is still needed near municipal and para boundaries.
