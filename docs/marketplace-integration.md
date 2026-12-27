# MYJPG marketplace integration

Nearby Shops and Cafés & Dining use the same Firebase project and named Firestore database as MYJPG. The two marketplaces launch independently. MYJPG Business can integrate with these APIs when that portal is built.

## What citizens see

The citizen app reads the public marketplace API. A successful zero-listing response without any publication history shows the illustrated Coming Soon screen. A successful zero-listing response after launch shows a regular empty directory. A search with no matches preserves the active directory and its controls. Connection, service, and initial loading states have separate UI.

The app subscribes to the Firestore document `marketplaceSignals/shop` or `marketplaceSignals/food` while the relevant screen is open. Firebase delivers an invalidation signal, then the app refetches the public API. A foreground refresh every 15 seconds also covers temporary listener failures and entitlement expiration. Browser focus, page visibility, online events, and Android's `myjpg-native-resume` event refresh immediately. Routes detach listeners when they leave the screen.

Signals and API responses contain no private merchant information. Public API responses and media use `Cache-Control: no-store`. Saved items store IDs and resolve through the eligibility API each time. Older offline directory and discovery caches cannot provide public shop or dining records.

## Firebase records

| Collection | Purpose |
| --- | --- |
| `merchantApplications/{id}` | Private business details, owner UID, terms version, source, approval, publication, quoted pricing and entitlement |
| `publicBusinessListings/{id}` | Server-produced public projection, indexed merchant metadata and expiry |
| `marketplaceSignals/{shop,food}` | Public single-document watch per market. Only server operations can write its revision and permanent launch flag |
| `marketplaceSettings/pricing` | Administrator-configured fee mode, amount in INR paise, validity and manual payment instructions |
| `merchantPaymentReferences/{hash}` | Uniqueness and reconciliation record for verified manual payments |
| `merchantAuditLogs/{id}` | Server-timestamped actions, affected listing, authenticated actor, and administrative reason |
| `marketplaceLeads/{id}` | Private listing reports |
| `users/{uid}/notifications/{id}` | Actual status transitions written transactionally with marketplace operations |

Publishing updates the projection and its market's launch signal in the same Firestore transaction. A submission needs an authorized source and accepted terms. A listing needs administrator verification, approval, an eligible entitlement, publication and a current expiration. A waived fee requires an explicit reason. A manual payment requires an administrator to reconcile receipt against the payment account. An uploaded image, supplied payment reference or legacy source label grants no entitlement.

The public APIs enforce expiry at read time. The scheduled news synchronization also runs the expiration notification sweep. Each expiry notification is produced only if the transaction confirms that the listing was still published and had expired.

Public application, projection, payment, pricing, audit and report collection writes are denied in Firestore rules. Public clients can get the two signal documents and cannot write them or list their collection. Legacy commercial directories are admin-readable and backend-write-only. Firebase Storage rules block direct access to marketplace media. The server accepts authorized JPG, PNG and menu PDF uploads, processes images, and stores objects under `marketplace/{applicationId}/{mediaId}`. Public media reads verify the current listing and membership of that media ID. PDF menus download as attachments.

## API contract v1

Use the configured MYJPG HTTPS API, rooted at `/api/marketplace`. Privileged operations use a Firebase ID token from the shared project. The backend verifies token revocation and reads the `merchant` or `admin` custom claim. The existing verified platform administrator fallback remains in place. Provision future merchant claims from a trusted administrative environment. A citizen account cannot use merchant APIs by changing its profile or sending a role field.

| Request | Behavior |
| --- | --- |
| `GET /listings?type=shop&facets=1` | Public page, unfiltered eligible count, launch history, applicable categories and opaque next cursor. Accepts `q`, `category`, and `cursor` |
| `GET /listings/{id}` | Current public detail. Returns 404 before publication, after suspension, or after expiry |
| `GET /listings/{id}/media/{mediaId}` | Media for a currently public business |
| `GET /pricing?type=shop` | Current fee quote. Account payment instructions are private |
| `PUT /applications/{id}` | Idempotent normalized submission. Use a stable ID, `authorized: true`, and `termsVersion: 1` |
| `GET /applications` and `GET /applications/{id}` | Merchant owner or authorized administration only |
| `POST /media/{id}?kind=photo` | Authenticated binary upload with `Content-Type: application/octet-stream`. Use `kind=menu` for a menu. Limit 3 MiB per object |
| `POST /applications/{id}/action` | Owner actions and administrator lifecycle actions. Approval and publication are separate |
| `GET /admin/applications` | Protected review queue. Accepts status, publication and cursor filters |
| `PUT /admin/settings/{type}` | Protected pricing configuration |
| `GET /admin/audit?id={id}` | Protected audit history |
| `POST /leads` | Authenticated private listing report |

Example empty public response.

```json
{"listings":[],"count":0,"launched":false,"next":null,"categories":[]}
```

Example administrator publication request body.

```json
{"action":"publish","reason":"Ownership reviewed and entitlement confirmed"}
```

Example merchant submission body with omitted optional fields.

```json
{
  "authorized": true,
  "termsVersion": 1,
  "details": {
    "type": "shop",
    "name": "Example Shop",
    "category": "Books & Stationery",
    "representative": "Authorized representative",
    "phone": "9000000000",
    "address": "Example lane",
    "locality": "Kadamtala",
    "pin": "735101",
    "publicPhone": false,
    "photos": []
  }
}
```

The public projection accepts business details and ordered photo IDs, one uploaded menu, and merchant-provided products or cuisine text. Future structured catalog, stock, item-level menu, and offer records can extend the API with paginated projections keyed by the same business ID. Writes should use the same merchant ownership and administrative checks, and update the signal in the publication transaction. Item-level inventory, checkout, receipt delivery and gateway callbacks are outside this implementation. The manual payment switch defaults to disabled. No provider credentials belong in web or Android builds.

Errors use bilingual safe messages. Treat 400 as input validation, 401 as an expired or missing session, 403 as an authorization failure, 404 as unavailable, 409 as an invalid lifecycle transition, 429 as rate limited and 503 as temporarily unavailable.

## Legacy data and rollout

The local dry run classified exactly 707 shops and 158 food businesses in the bundled OpenStreetMap data. These explain the 707 displayed shops and are excluded from the commercial marketplaces. The basemap retains its attribution and public-service features. Existing Firestore collections and authorized merchant media were preserved. Live Firestore counts require a separate read-only audit with valid authorized credentials.

Run `node --import tsx scripts/audit-marketplace-legacy.ts` for the bundled counts. The optional `--export=/path/to/authorized-export.json` reads collections from a permitted export. The optional `--firestore` requires explicit `FIREBASE_PROJECT_ID` and `FIREBASE_DATABASE_ID` and uses the normal server credentials or Application Default Credentials. It only reports counts. Merchant/admin source labels in legacy rows are claims to review, since those old collections did not consistently enforce approval. Verify owner identity and authorization, preserve permitted photos, menus and history, then submit valid records through the protected workflow. Do not republish imported content. If a migrated business is later found ineligible, unpublish it through the audited API. Keep the private legacy record for recovery only where retention is permitted.

Review stored provider data and exports against the applicable agreement before retaining or backing them up. The Google Places policy limits storage and caching of its results. OpenStreetMap data is subject to ODbL and attribution requirements. [Google Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies) · [OpenStreetMap attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)

For initial rollout, verify the Firebase project and named database on the Vercel backend and Android build. Use backend-only credentials with appropriate permissions on Firestore, Firebase Auth and the configured Storage bucket. Configure the existing `AUTH_RATE_LIMIT_SECRET` and cron secret. Apply the Firestore rules and indexes, Storage rules, and web/backend code once. Distribute a citizen build containing the synchronization feature where needed. Routine publication, removal and marketplace activation after that rollout use Firebase only. Updating approved business content requires no GitHub commit, deployment or new APK. Production data, credentials and releases were not changed by the isolated tests.
