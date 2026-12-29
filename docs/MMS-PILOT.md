# MMS common architecture pilot — 29 December 2026

## Available now

- Classroom AS app: `/physics-trainer/` (unchanged).
- Isolated AS pilot: `/physics-trainer/pilot/`.
- Dashboard preview: `/physics-trainer/pilot/dashboard.html`.
- Source remains in `jspiece/physics-trainer`. This is a preparatory local pilot,
  not a deployed Microsoft 365 integration. GitHub Pages serves the public UI.
- PDFs stay local. No PDF is uploaded, fetched from a new source or added to Git.
- No school login, Graph token, SharePoint request, remote synchronisation,
  student directory, analytics or new telemetry has been implemented.
- The dashboard starts with explicitly fictional data. Its local-practice mode
  reads only the pilot's results on this browser. It is not a secure teacher dashboard.

## Architecture and integration

`pilot/core.mjs` contains hosting-independent state/result contracts, schema
validation, an interchangeable local storage adapter and shared score summaries.
`pilot/runtime.mjs` supplies local AS integration and result export. It has no
network operation. A remote adapter currently throws instead of pretending to sync.
`scripts/build-pilot.cjs` generates pilot HTML/JS from the existing AS app with
explicit, checked integration hooks; it fails if the source changes unexpectedly.
The classroom app and question index are not rewritten or duplicated in this change.
The pilot reads `../questions.json` and uses the existing PDF.js and MathJax CDNs.

AS pilot progress uses `mms:pilot:v1:as-state`; its PDF folder handle uses
`mms-pilot-folders-v1` in IndexedDB. Legacy classroom progress is never imported,
reset or written by the pilot. Path separation is not a security boundary: these
pages share the same GitHub origin and its local browser storage.

Result events are individual localStorage records (`mms:pilot:v1:result:<id>`),
so different event IDs do not overwrite each other across tabs. Replay of the same
event is idempotent; a conflicting payload for the same ID is rejected. Practice
state itself follows the existing last-write-wins single-browser approach; do not
run two practice sessions in separate tabs concurrently. Export backups regularly.
No local identity is claimed: these records belong to “this browser”, not to a
verified pupil. A local score is learner-controlled and unsuitable for high-stakes grading.

Events contain version, unique ID, application/question/session IDs, timestamp,
assessment kind, score/barème, chapter numbers and review flag. Unknown fields are
discarded; no pupil name/email, credentials or PDF bytes are included. MCQ scores
and structured self-assessments remain separate. Repeated P2 assessments of one
question in one session use the latest timestamp for summaries; events are preserved.
An equal-time tie uses event ID order. No automatic import/restore UI exists yet.

IGCSE is not migrated in this release. The common schema and dashboard accept its
application ID; a future adapter can instrument that app's assessment actions without
changing the core. The IGCSE dashboard data currently consists of fictional fixtures only.

## Hosting decision still open

GitHub is the source repository and current public local-mode host. The private
SharePoint site can link to the pilot, but a link does not make GitHub private or
authenticate its JavaScript. Uploading `index.html` to Documents does not constitute
an installed SharePoint application. There is deliberately no immediate SPFx migration.

For the connected mode, select one after the permission pilot:

1. A SharePoint/SPFx host using the signed-in SharePoint context, with storage
   selected after validation; or
2. A separately hosted UI using an approved Entra registration and protected API.

Do not call SharePoint REST from GitHub using copied cookies/tokens, add a client
secret, use a JavaScript password gate for real data, or equate hiding rows with
authorization. A cross-origin secure sign-in/API design is a separate task.

## Existing tenant pilot (configuration, not yet validated)

The site `MMSScienceTrainersTest` and list `TrainerResultsTest` have been prepared.
The list has ApplicationId, QuestionId, AssessmentKind, Score and MaxScore fields
plus SharePoint's built-in Created/Created By. Only fictional records are present.
Read/edit is configured for the creator's own items; list Members have Contribute,
Owners Full Control. The list has unique permissions. Do not rely on an editable
StudentId field for authorization. Owners and elevated principals can bypass item
restrictions, so normal pupils must have only the intended effective permissions.
This list is a minimal permission experiment, not the final result-event schema.

Before enabling remote writes:

1. Obtain two normal, non-owner test accounts A and B. Use no real pupil records.
2. Verify each account's effective permissions, including nested groups, direct
   grants, sharing, and permission levels that override own-item restrictions.
3. Each account creates a record with its own authenticated SharePoint identity.
   Teacher-created rows labelled A/B are not a valid test of Created By isolation.
4. A must read/update its own record. B must read/update its own record.
5. A must not read/update/delete B's known item ID via list UI, direct item URL,
   REST collection, REST item lookup, export or search; repeat B → A.
6. A/B must not change list permissions or settings. Test item sharing and ability
   to acquire access through all actual groups. Disable member sharing where needed.
7. Verify teacher access and separation of two fictional classes. Current own-item
   settings alone do not define the teacher-to-class authorization model.
8. Test sign-out/account switch, browser restart, retries, duplicate event replay,
   offline recovery, conflict handling and retention/restoration.
9. Record HTTP results and identities in a private validation report; have school IT
   review it. Failure means redesigning the storage adapter, not concealing the UI.
10. Confirm document-hosting rights and retention requirements with Steffi before
    changing PDF distribution or using real personal data.

The final backend must derive identity server-side, minimize scope, enforce class
access, deduplicate event IDs per principal/application, and distinguish untrusted
client scores from server-verified marking. Do not automatically upload existing
local history when a school account first signs in. Obtain an explicit import decision
and avoid cross-account queues. No backend has passed these tests yet.

## Maintenance / local checks

Requires Node.js with its built-in test runner; no npm dependencies:

```sh
node scripts/build-pilot.cjs
node --test tests/*.test.cjs
python3 -m http.server 8000
```

Open `/pilot/` and `/pilot/dashboard.html`. After classroom code changes, regenerate
the pilot and commit both generated files. For deployment, use an additive pilot-only
branch/PR; do not change the root app, legacy keys or Pages source. Roll back by
reverting the pilot-only merge; local practice data is not deleted by that revert.

References:
- https://learn.microsoft.com/en-us/sharepoint/dev/spfx/connect-to-sharepoint
- https://learn.microsoft.com/en-us/sharepoint/dev/spfx/web-parts/guidance/governance-considerations
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
