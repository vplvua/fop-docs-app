# edo-dubidoc Specification

## Purpose

DubiDoc EDO integration — automatic act sending via POST /api/v1/documents, polling-based status sync (signed/refused, plus removed-document detection for deleted/cancelled documents), retry with idempotency guard, re-send of removed acts, UI controls for manual send/retry/status-refresh. Covers FR-EDO-01..12, TC-INTEG-02, TC-INTEG-13, NFR-PERF-04..06.

## Requirements

### Requirement: Auto-send act to DubiDoc after creation

For acts with `edo_provider = dubidoc`, the system SHALL automatically send the act to DubiDoc via `POST /api/v1/documents` after the PDF has been successfully generated. The request SHALL include: `file` (base64-encoded PDF), `filename`, `title`, `date` = `act_date`, `number`, `amount`, `signatureType = "external"`, `workflowType = "sequential"`. The `amount` field SHALL be the act's stored total `amount` expressed in **kopiykas** (integer minor units) — i.e. `round(act.amount × 100)` — because DubiDoc interprets the value in kopiykas (sending hryvnias makes the displayed sum 100× too small). The `amount` SHALL be derived from `act.amount` (the actual paid total), NOT from `unit_price × quantity`, so discounted annual acts carry the correct sum. On successful response, the system SHALL set `Act.status = sent_to_edo`, `Act.edo_doc_id = <response.id>`, `Act.sent_to_edo_at = now()`.

Covers: FR-EDO-01, FR-EDO-04, NFR-PERF-04.

#### Scenario: Successful auto-send after classification

- **WHEN** a payment is classified for a client with `edo_provider = dubidoc` and the PDF is generated successfully
- **THEN** the system SHALL call DubiDoc `POST /documents` with the act's PDF and metadata, and the act SHALL transition from `draft` to `sent_to_edo` with `edo_doc_id` set

#### Scenario: Amount sent in kopiykas from the stored total

- **WHEN** an act with `amount = 200.00` is sent to DubiDoc
- **THEN** the payload `amount` SHALL be `20000` (kopiykas), so DubiDoc displays `200.00`

#### Scenario: Annual act amount is the paid total, not the product

- **WHEN** an annual act with `unit_price = 200.00`, `quantity = 12`, `amount = 2000.00` is sent to DubiDoc
- **THEN** the payload `amount` SHALL be `200000` (kopiykas of 2000.00), NOT `240000` and NOT `2400`

#### Scenario: Auto-send skipped for vchasno_external

- **WHEN** a payment is classified for a client with `edo_provider = vchasno_external`
- **THEN** the system SHALL NOT call the DubiDoc API; the act SHALL remain in `draft`

### Requirement: DubiDoc participants inline

The `participants[]` array in the DubiDoc request SHALL contain exactly one element: `{ action: "sign", email: <client_snapshot.email>, edrpou: <client_snapshot.legal_id>, priority: 1, isSignatureRequired: true }`. No separate contacts sync SHALL be performed.

Covers: FR-EDO-02, FR-EDO-03.

#### Scenario: Participant assembled from act snapshot

- **WHEN** an act is sent to DubiDoc with `client_snapshot = { email: "test@example.com", legal_id: "12345678", ... }`
- **THEN** `participants` SHALL be `[{ action: "sign", email: "test@example.com", edrpou: "12345678", priority: 1, isSignatureRequired: true }]`

#### Scenario: No contacts sync call

- **WHEN** an act is sent to DubiDoc
- **THEN** the system SHALL NOT call `/api/v1/contacts`

### Requirement: DubiDoc send retry with backoff

On `5xx` or timeout from DubiDoc `POST /documents`, the system SHALL retry up to 3 times with backoff delays of 1s, 5s, 30s. If all retries fail, `Act.status` SHALL remain `draft`. The act SHALL display a "Не відправлено" indicator in the UI with a "Спробувати ще раз" button.

Covers: FR-EDO-09.

#### Scenario: Transient 500 error — retry succeeds

- **WHEN** DubiDoc returns `500` on the first attempt but `200` on the second
- **THEN** the act SHALL transition to `sent_to_edo` after the successful retry

#### Scenario: All retries exhausted

- **WHEN** DubiDoc returns `500` on all 3 retry attempts
- **THEN** `Act.status` SHALL remain `draft`, and the UI SHALL show a "Не відправлено" indicator with a retry button

### Requirement: DubiDoc send idempotency

Before sending to DubiDoc (including retries), the system SHALL verify `Act.edo_doc_id IS NULL`. If `edo_doc_id` is already set, the send SHALL NOT execute.

Covers: FR-EDO-10, TC-INTEG-13.

#### Scenario: Retry skipped when edo_doc_id already set

- **WHEN** the admin clicks "Спробувати ще раз" on an act that already has `edo_doc_id` set
- **THEN** the system SHALL NOT call DubiDoc API and SHALL return without error

#### Scenario: Race condition — concurrent sends

- **WHEN** two concurrent send attempts fire for the same act
- **THEN** only one SHALL succeed in calling DubiDoc; the other SHALL see `edo_doc_id IS NOT NULL` and skip

### Requirement: DubiDoc status polling cron

A cron job SHALL run at the interval defined by `Settings.dubidoc_poll_interval_hours` (default 6 hours). It SHALL query all acts that are still pending in DubiDoc — `status ∈ {sent_to_edo, waiting_for_client_sign} AND edo_provider = dubidoc` — and call `GET /api/v1/documents/{edo_doc_id}` for each. Acts in `waiting_for_client_sign` MUST remain in the polled set so they can advance to `signed`.

Covers: FR-EDO-05.

#### Scenario: Polling cron runs on schedule

- **WHEN** the cron fires at the configured interval
- **THEN** the system SHALL fetch status for every act with `status ∈ {sent_to_edo, waiting_for_client_sign} AND edo_provider = dubidoc`

#### Scenario: Awaiting-client act keeps being polled

- **WHEN** an act has `status = waiting_for_client_sign` and the client then signs in DubiDoc
- **THEN** the next poll SHALL include that act and update its `status` to `signed`

#### Scenario: No pending acts

- **WHEN** the cron fires but no acts have `status ∈ {sent_to_edo, waiting_for_client_sign}`
- **THEN** the system SHALL complete successfully without making any DubiDoc API calls

### Requirement: DubiDoc status mapping

The polling/status response SHALL be mapped to act status from **per-node signing statuses**, NOT the document-level `state`. DubiDoc leaves `state = "sent"` even after the FOP (owner) and the client have both signed — verified 2026-06-05/06 on docs `10cdf21d-…` and `bb0cb857-…` — so `state = "signed"` is treated only as a fast-path, never the sole gate.

Inputs: the document detail (`GET /api/v1/documents/{id}`) and, when needed, the participants list (`GET /api/v1/documents/{id}/participants`). The **FOP** (owner) signing state is read from the detail's `currentUser.status` (the authenticated org is the document owner/FOP). The **client** signing state is read from the participants list (`status`, `isSignatureRequired`).

Mapping (evaluated in order):

- `status = "cancelled"` (the document was cancelled/анульовано in DubiDoc) → `Act.status = deleted`, `Act.edo_status = "cancelled"`. The payment SHALL remain attached (`Payment.act_id` unchanged).
- `refused = true` OR any participant `status = "rejected"` → `Act.edo_status = "refused"` (`Act.status` unchanged).
- `state = "signed"` (fast-path) → `Act.status = signed`. No participants fetch.
- `currentUser.status ≠ "signed"` (FOP has not signed) → `Act.status = sent_to_edo`, `Act.edo_status = "new"`. No participants fetch.
- `currentUser.status = "signed"` (FOP signed): fetch participants — if at least one `isSignatureRequired` participant exists AND all such participants have `status = "signed"` → `Act.status = signed`; otherwise → `Act.status = waiting_for_client_sign`.

`archived = true` SHALL NOT be treated as a removal: an archived document is a normal (typically signed) document filed into an archive folder, so it SHALL derive its status through the same signature-based branches above (resolving to `signed` once both parties have signed). The payment SHALL NOT be freed for an archived document.

The participants fetch SHALL occur ONLY when the FOP has already signed (the last branch), to bound API volume, and SHALL run under the existing poll concurrency throttle (`POLL_CONCURRENCY = 4`). When `currentUser` is absent (older responses / mocks), the mapper SHALL fall back to the document-level `state` (`signed → signed`; `sent → waiting_for_client_sign`; `new → sent_to_edo`), with `cancelled`/`refused` still taking precedence.

`Act.edo_status` is `text` type, not enum. The same mapping SHALL be applied by both the polling cron and the manual refresh, via a single shared mapper that takes the detail plus a participants-fetcher.

Covers: FR-EDO-06, FR-EDO-07.

#### Scenario: FOP + client signed but DubiDoc state stuck at "sent"

- **WHEN** the detail is `{ state: "sent", currentUser: { role: "ROLE_OWNER", status: "signed" } }` and `GET /participants` returns every `isSignatureRequired` participant with `status = "signed"`
- **THEN** `Act.status` SHALL be updated to `signed`

#### Scenario: Fully signed via fast-path state

- **WHEN** the detail is `{ state: "signed" }`
- **THEN** `Act.status` SHALL be `signed` and the system SHALL NOT call `GET /participants`

#### Scenario: FOP signed, client signature still pending

- **WHEN** the detail is `{ state: "sent", currentUser: { status: "signed" } }` and a required participant has `status = "pending"`
- **THEN** `Act.status` SHALL be `waiting_for_client_sign`

#### Scenario: FOP has not signed yet

- **WHEN** the detail is `{ state: "new", currentUser: { status: "new" } }`
- **THEN** `Act.status` SHALL remain `sent_to_edo`, `Act.edo_status` SHALL be `"new"`, and the system SHALL NOT call `GET /participants`

#### Scenario: Document cancelled in DubiDoc

- **WHEN** the detail includes `{ status: "cancelled" }` (e.g. a signed document voided via a cancellation act, with `state = "sent"`, `archived = false`)
- **THEN** `Act.status` SHALL be updated to `deleted`, `Act.edo_status` SHALL be `"cancelled"`, and `Payment.act_id` SHALL remain unchanged

#### Scenario: Archived document is not a removal

- **WHEN** the detail includes `{ archived: true }` and the signature branches resolve to signed (FOP and all required participants signed)
- **THEN** `Act.status` SHALL be `signed`, the act SHALL NOT be marked `deleted`, and `Payment.act_id` SHALL remain unchanged

#### Scenario: Document refused in DubiDoc

- **WHEN** the detail includes `{ refused: true }`, or a participant has `status = "rejected"`
- **THEN** `Act.edo_status` SHALL be `"refused"` and `Act.status` SHALL remain unchanged

#### Scenario: Shared mapper for cron and manual refresh

- **WHEN** either the polling cron or the manual refresh evaluates a document
- **THEN** both SHALL produce identical act-status outcomes from the same shared mapper

### Requirement: Removed-document detection

A DubiDoc document that no longer represents a live act — because it was **deleted** before signing (status polling returns HTTP 404) or **cancelled/анульовано** after signing (`status = "cancelled"`) — SHALL cause the corresponding act to be marked `Act.status = deleted` ("Видалено"). On detection the system SHALL clear `edo_doc_id`, `edo_status` (set to `"cancelled"` for the cancelled case before/at clearing of the live link), and `sent_to_edo_at` as appropriate, and SHALL **retain** the act and its payment link (`Payment.act_id` unchanged, `Payment.status` unchanged). A removed act SHALL NOT be polled (it is excluded from `EDO_PENDING_STATUSES`) until it is re-sent. The reason a document is gone (deleted vs cancelled) SHALL NOT be distinguished by a separate status — a single `deleted` status covers both.

Covers: FR-EDO-06, FR-EDO-07.

#### Scenario: Deleted (unsigned) document detected via 404 during polling

- **WHEN** the polling cron calls `GET /documents/{edo_doc_id}` for a pending act and receives HTTP 404
- **THEN** `Act.status` SHALL be set to `deleted`, `edo_doc_id`/`edo_status`/`sent_to_edo_at` SHALL be cleared, and `Payment.act_id` SHALL remain unchanged

#### Scenario: Cancelled document detected during polling

- **WHEN** the polling cron evaluates a document with `status = "cancelled"`
- **THEN** `Act.status` SHALL be set to `deleted` and `Payment.act_id` SHALL remain unchanged

#### Scenario: Removed act is not polled

- **WHEN** the polling cron selects pending acts
- **THEN** acts with `status = deleted` SHALL NOT be included in the poll

### Requirement: Re-send a removed act to DubiDoc

A removed act (`status = deleted`, `edo_provider = dubidoc`) SHALL be re-sendable to DubiDoc as a brand-new document. Re-send SHALL forget any prior hash (clear `edo_doc_id` and `edo_status`), regenerate the PDF from the act's current snapshots, create a new document via `POST /documents`, and set `Act.status = sent_to_edo` with the new `edo_doc_id`. Re-send SHALL NOT auto-sign the document — it lands awaiting the FOP's signature. The act's payment link SHALL be unchanged throughout. After re-send the new hash SHALL resume normal status polling.

A removed act SHALL also receive **draft-like editing affordances** on the act detail page so a corrected document can be produced before re-sending: editing the service description, editing the manual act (when eligible), and regenerating the PDF.

Regenerating the PDF for an editable act (`status ∈ {draft, deleted}`) SHALL first refresh the act's client and contract snapshots from the live client/contract before rendering. This flows current client data — including the curated **short name** used for the DubiDoc document title — into the regenerated PDF and the subsequent send. A client has exactly one contract, so the contract resolves unambiguously. Acts in any other status (`sent_to_edo`, `waiting_for_client_sign`, `signed`) SHALL NOT have their snapshots refreshed — their content must remain as sent/signed.

Covers: FR-EDO-09, FR-EDO-11.

#### Scenario: Re-send creates a new document and resumes polling

- **WHEN** the admin clicks "Надіслати в Дубідок" on an act with `status = deleted`
- **THEN** the system SHALL clear the prior `edo_doc_id`/`edo_status`, create a new DubiDoc document, set `Act.status = sent_to_edo` with the new `edo_doc_id`, and the act SHALL again be eligible for status polling

#### Scenario: Re-send does not auto-sign

- **WHEN** a removed act is re-sent to DubiDoc
- **THEN** the new document SHALL await the FOP's signature (`Act.status = sent_to_edo`) and SHALL NOT be signed automatically

#### Scenario: Removed act exposes edit and regenerate affordances

- **WHEN** an act has `status = deleted` and `edo_provider = dubidoc`
- **THEN** the act detail page SHALL allow editing the service description, regenerating the PDF, and (when eligible) editing the manual act, in addition to the re-send button

#### Scenario: Regenerate refreshes snapshots so the short name reaches the title

- **WHEN** the admin regenerates the PDF of an editable act (`status ∈ {draft, deleted}`) whose client has since been given a curated short name absent from the act's snapshot
- **THEN** the act's client/contract snapshots SHALL be rebuilt from the live client/contract, and the next DubiDoc document's title SHALL use the short name

#### Scenario: Regenerate does not refresh snapshots of a sent/signed act

- **WHEN** the admin regenerates the PDF of an act in `sent_to_edo`, `waiting_for_client_sign`, or `signed`
- **THEN** the act's snapshots SHALL remain unchanged

### Requirement: No webhook registration

The system SHALL NOT pass `callbackUrl` in the DubiDoc `POST /documents` request. Status updates SHALL be obtained exclusively via polling.

Covers: FR-EDO-08, BC-SCOPE-08.

#### Scenario: No callbackUrl in request

- **WHEN** a document is created via DubiDoc API
- **THEN** the request body SHALL NOT contain a `callbackUrl` field

### Requirement: Manual status refresh from act card

The admin SHALL be able to trigger a single `GET /api/v1/documents/{edo_doc_id}` from the act detail page via an "Оновити статус" button, available while the act is still pending in DubiDoc (`status ∈ {sent_to_edo, waiting_for_client_sign}`). The result SHALL be mapped using the same shared mapper as the polling cron. When the request returns HTTP 404 (the document was deleted in DubiDoc before signing), the act SHALL be marked removed per "Removed-document detection".

Covers: FR-EDO-11.

#### Scenario: Manual refresh updates status

- **WHEN** the admin clicks "Оновити статус" on an act with `status = sent_to_edo`
- **THEN** the system SHALL call `GET /documents/{edo_doc_id}` and update `Act.status` / `Act.edo_status` accordingly

#### Scenario: Manual refresh on an awaiting-client act

- **WHEN** the admin clicks "Оновити статус" on an act with `status = waiting_for_client_sign` and the client has since signed
- **THEN** `Act.status` SHALL be updated to `signed`

#### Scenario: Manual refresh on a deleted document

- **WHEN** the admin clicks "Оновити статус" and `GET /documents/{edo_doc_id}` returns HTTP 404
- **THEN** `Act.status` SHALL be set to `deleted`, `edo_doc_id`/`edo_status`/`sent_to_edo_at` SHALL be cleared, and `Payment.act_id` SHALL remain unchanged

### Requirement: DubiDoc document link in UI

For acts with `edo_doc_id` set, the act detail page SHALL display a link to `https://my.dubidoc.com.ua/documents/{edo_doc_id}` labeled "Перейти в Дубідок".

Covers: FR-EDO-12.

#### Scenario: Link displayed for sent act

- **WHEN** the act has `edo_doc_id = "abc123"`
- **THEN** the UI SHALL show a link to `https://my.dubidoc.com.ua/documents/abc123`

#### Scenario: No link for draft act without edo_doc_id

- **WHEN** the act has `edo_doc_id = NULL`
- **THEN** no DubiDoc link SHALL be displayed

### Requirement: Manual retry for failed DubiDoc send

For dubidoc acts that are not yet live in DubiDoc — `edo_provider = dubidoc`, `pdf_file_url IS NOT NULL`, and `status ∈ {draft, deleted}` — the act detail page SHALL display a "Надіслати в Дубідок" button that triggers `sendActToDubidoc`. For a `deleted` act this re-send SHALL first clear any stale `edo_doc_id`/`edo_status` before creating a new document (see "Re-send a removed act to DubiDoc").

Covers: FR-EDO-09.

#### Scenario: Retry button triggers send for a draft act

- **WHEN** the admin clicks "Надіслати в Дубідок" on a draft dubidoc act with PDF
- **THEN** the system SHALL attempt to send the act to DubiDoc

#### Scenario: Send button available for a removed act

- **WHEN** an act has `status = deleted` and `edo_provider = dubidoc`
- **THEN** the act detail page SHALL display the "Надіслати в Дубідок" button

#### Scenario: Retry button hidden when no PDF

- **WHEN** the act has `status = draft` and `pdf_file_url = NULL`
- **THEN** the "Надіслати в Дубідок" button SHALL NOT be displayed

### Requirement: DubiDoc refused indicator

When `Act.edo_status = "refused"`, the act detail page SHALL display a "Клієнт відмовився від підпису" banner.

#### Scenario: Refused banner shown

- **WHEN** the act has `edo_status = "refused"`
- **THEN** the UI SHALL display a warning banner with text "Клієнт відмовився від підпису"

#### Scenario: Banner not shown for other statuses

- **WHEN** the act has `edo_status = "sent_for_sign"`
- **THEN** the refused banner SHALL NOT be displayed

### Requirement: Dashboard DubiDoc poll trigger

The dashboard SHALL include a "Опитати статуси Дубідок" button that triggers the same polling logic as the cron, outside of the cron schedule. Because a full poll takes tens of minutes (DubiDoc rate limiting), the button SHALL start the poll in the background and return immediately with a message that the poll has been started; it SHALL NOT wait for the poll to finish. If a poll (started by the cron or by the button) is already running, the button SHALL NOT start another one and SHALL tell the admin that a poll is already in progress. The cron endpoint and the button SHALL share one in-flight guard.

Covers: FR-UI-03.

#### Scenario: Manual poll from dashboard

- **WHEN** the admin clicks "Опитати статуси Дубідок" on the dashboard and no poll is running
- **THEN** the system SHALL start polling DubiDoc in the background for all acts with `status ∈ {sent_to_edo, waiting_for_client_sign} AND edo_provider = dubidoc`, and the button SHALL immediately report that the poll has been started

#### Scenario: Poll already in progress

- **WHEN** the admin clicks the button while a poll started by the cron or by an earlier click is still running
- **THEN** no second poll SHALL start and the button SHALL report that a poll is already in progress

### Requirement: Integration health tracking for DubiDoc

Both the send and polling operations SHALL update `integration_health` for `service = 'dubidoc'`. On success: `last_success_at = now()`. On failure: `last_error_at = now()`, `last_error_code`, `last_error_message`.

#### Scenario: Successful send updates health

- **WHEN** `POST /documents` succeeds
- **THEN** `integration_health` for `dubidoc` SHALL have `last_success_at` updated

#### Scenario: Failed polling updates health

- **WHEN** the polling cron encounters a DubiDoc API error
- **THEN** `integration_health` for `dubidoc` SHALL have `last_error_at`, `last_error_code`, and `last_error_message` updated

### Requirement: In-app FOP signing via embedded DubiDoc link

For acts with `edo_provider = dubidoc` and `status = sent_to_edo` (the FOP's own signature is still pending, raw DubiDoc `edo_status = new`), the system SHALL let the FOP place their signature without leaving the app. The act detail page SHALL show a **«Підписати тут»** button alongside the existing «Перейти в Дубідок» link. Activating it SHALL open a modal containing an `<iframe>` whose source is the DubiDoc public signing URL obtained from `POST /api/v1/documents/{edo_doc_id}/links` with body `{ action: "sign" }` (response `{ link }`). The DubiDoc signing UI inside the iframe SHALL handle the cryptographic signature (ІІТ/Дія/Mono/SmartID); the app SHALL NOT implement its own signing cryptography and SHALL NOT call `POST /documents/{id}/sign`.

The signing link SHALL be generated server-side (in a server action), never exposing the DubiDoc access token to the client; the client component SHALL receive only the resolved URL.

The «Підписати тут» button SHALL NOT be shown for `edo_provider = vchasno_external`, nor for acts in `draft`, `waiting_for_client_sign`, `signed`, or `deleted` status.

Covers: in-app signing (підхід A — iframe + public sign-link).

#### Scenario: Sign button visible for a sent, unsigned DubiDoc act

- **WHEN** an act has `edo_provider = dubidoc` and `status = sent_to_edo`
- **THEN** the act detail page SHALL display a «Підписати тут» button next to «Перейти в Дубідок»

#### Scenario: Opening the modal generates a sign link

- **WHEN** the user clicks «Підписати тут»
- **THEN** the system SHALL call DubiDoc `POST /documents/{edo_doc_id}/links` with `{ action: "sign" }` and render the returned `link` inside an `<iframe>` in a modal

#### Scenario: Access token stays server-side

- **WHEN** the signing link is generated
- **THEN** the request to DubiDoc SHALL be made server-side and the client SHALL receive only the resolved URL, never `DUBIDOC_TOKEN` or `DUBIDOC_ORGANIZATION_ID`

#### Scenario: Button hidden for non-eligible acts

- **WHEN** an act is in `draft`, `waiting_for_client_sign`, `signed`, or `deleted`, or has `edo_provider = vchasno_external`
- **THEN** the «Підписати тут» button SHALL NOT be shown

#### Scenario: No own-cryptography signing call

- **WHEN** the FOP signs through the embedded iframe
- **THEN** the system SHALL NOT call `POST /api/v1/documents/{id}/sign` from the app

### Requirement: Revoke public sign link and refresh status after signing

When the signing modal is closed (after the FOP has signed or dismissed it), the system SHALL run a finalize step that: (1) forwards the document to the client when needed, (2) revokes the public signing link via `DELETE /api/v1/documents/{edo_doc_id}/links`, and (3) refreshes the act status, then re-renders the act detail page.

Signing via the public link applies ONLY the FOP's (owner) signature — unlike the website's "Підписати та надіслати", it does NOT advance the sequential route. Therefore, when the document status shows the FOP has signed but the flow has not advanced (document `state = new` and org-relative `status = signed`), the finalize step SHALL call `POST /api/v1/documents/{edo_doc_id}/send` to forward the document to the client (`isSignatureRequired` participant), so the client receives the signing request. Forwarding and link revocation SHALL be best-effort (logged, never blocking); the status refresh result is authoritative.

If the FOP signed, the act SHALL transition `sent_to_edo → waiting_for_client_sign`; if the FOP closed the modal without signing, the act SHALL remain `sent_to_edo` and a subsequent «Підписати тут» click SHALL generate a fresh signing link.

Covers: forward-to-client + link revocation + status sync after in-app signing.

#### Scenario: Sign forwards to client, revokes link, advances status

- **WHEN** the FOP completes signing in the iframe and closes the modal, and the document is `state = new` with org `status = signed`
- **THEN** the system SHALL call `POST /documents/{edo_doc_id}/send`, then `DELETE /documents/{edo_doc_id}/links`, then refresh status, and the act SHALL transition from `sent_to_edo` to `waiting_for_client_sign`

#### Scenario: No forward when the FOP has not signed

- **WHEN** the modal is closed while the document is `state = new` with org `status = new` (FOP has not signed)
- **THEN** the system SHALL NOT call `/send`, and the act SHALL remain `sent_to_edo`

#### Scenario: No forward when the document is already fully signed

- **WHEN** the modal is closed while the document is `state = signed`
- **THEN** the system SHALL NOT call `/send`, and the act SHALL be `signed`

#### Scenario: Forwarding failure does not block finalize

- **WHEN** `/send` fails during finalize
- **THEN** the failure SHALL be logged, the link SHALL still be revoked, and the status refresh SHALL still run

### Requirement: Upload-to-DubiDoc flow is unchanged

The existing act upload flow (`POST /api/v1/documents` via `send-to-dubidoc.ts`) SHALL remain unchanged by this capability. Both outcomes SHALL be supported: (a) an act is uploaded to DubiDoc and left for the FOP to sign later, and (b) an act is uploaded and then signed in-app immediately via the modal. The in-app signing SHALL be purely additive and SHALL NOT alter how or when acts are sent to DubiDoc.

Covers: non-regression of the upload path.

#### Scenario: Upload without immediate signing

- **WHEN** an act is sent to DubiDoc and the FOP does not open the signing modal
- **THEN** the act SHALL remain in `sent_to_edo` exactly as before this change, with no behavioral difference in the send path

#### Scenario: Upload then sign in-app

- **WHEN** an act has been sent to DubiDoc (`sent_to_edo`) and the FOP signs via the modal
- **THEN** the act SHALL advance to `waiting_for_client_sign` without any change to the original send logic

### Requirement: DubiDoc document title identifies client and contract

The DubiDoc `title` field SHALL be composed so the operator can distinguish documents in
the DubiDoc UI without opening them. The title SHALL be:

`{display name} {contract number} Акт {number} від {act_date}`

where:

- **display name** is the client snapshot's short name when present, otherwise the client
  snapshot's full name — i.e. `clientSnapshot.shortName ?? clientSnapshot.name`. The short
  name is the value frozen into the act's client snapshot at act creation; casing is
  preserved exactly.
- **contract number** is `contractSnapshot.number` (bare, no "дог." label).
- **number** and **act_date** are the act's number and date, with `act_date` left as the
  raw ISO date.

The fields are space-separated. The PDF `filename` field SHALL remain unchanged
(`act_<contract>_<YYYY-MM>[_N].pdf`). Because the title is set when the document is sent,
documents already created in DubiDoc keep their original title; only newly sent or re-sent
acts use the new title.

Covers: FR-EDO-01.

#### Scenario: Title uses the client short name

- **WHEN** an act is sent for a client whose snapshot short name is `Молодіжний Новомосковськ`, contract number `556848`, act number `02/2026`, act date `2026-02-28`
- **THEN** the DubiDoc `title` SHALL be `Молодіжний Новомосковськ 556848 Акт 02/2026 від 2026-02-28`

#### Scenario: Title falls back to the full name

- **WHEN** an act is sent for a client whose snapshot short name is empty/NULL, with full name `ТОВАРИСТВО З ОБМЕЖЕНОЮ ВІДПОВІДАЛЬНІСТЮ "УПРАВЛЯЮЧА КОМПАНІЯ "ЛАД"`, contract number `557001`, act number `03/2026`, act date `2026-03-31`
- **THEN** the DubiDoc `title` SHALL be `ТОВАРИСТВО З ОБМЕЖЕНОЮ ВІДПОВІДАЛЬНІСТЮ "УПРАВЛЯЮЧА КОМПАНІЯ "ЛАД" 557001 Акт 03/2026 від 2026-03-31`

#### Scenario: PDF filename is unchanged

- **WHEN** an act with contract number `556609` and act date `2024-11-30` is sent
- **THEN** the DubiDoc `filename` SHALL remain `act_556609_2024-11.pdf`, independent of the title
