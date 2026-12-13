# Protected MVP acceptance checklist

Run on the main production URL while deployment protection is enabled. Use only synthetic names, documents and answers. Do not enter real sensitive personal or financial information. Do not expose test links outside the authorized test group.

| Journey | Pass criterion |
| --- | --- |
| Login and recovery | Any valid email can register; verified accounts sign in, reset passwords and sign out; unverified or unauthenticated accounts cannot use creator APIs. |
| Owner isolation | Account B cannot open, modify, download or list account A's activities or notices by guessing identifiers. |
| Simple request | Create, copy link, receive, update status, complete; creator inbox reflects changes. |
| Saved recipient workspace | Save explicitly, sign in on another device, reopen; remove saved reference without deleting request. |
| Tracked project | Accept commitment, submit milestones, request corrections, report and resolve issue, accept final outcome only when eligible. |
| File collection | Upload a synthetic small PDF or PNG; creator downloads matching bytes; another participant cannot access it. Invalid types and oversized files rejected. |
| Survey | Create reusable and named surveys, submit, repeat with same response key, confirm counts and privacy; close early and check strict deadline. |
| Relay | Only reusable links are shareable after submission; responses never travel with link. |
| Deadline scan | Confirm deployed cron and actual successful run from health heartbeat. Do not confuse an on-open catch-up or database QA transaction with a scheduled run. |
| Device alerts | Verify actual device display after sending a test, then opt in to automatic delivery separately. |
| Security | Verify 429 limits, session expiry, input handling, old protected deployments, and no raw tokens or client IP stored in rate buckets. |
| UX | Mobile and desktop; keyboard navigation; reduced-motion setting; loading/error/empty states. |

Before public launch: prove application and hosting access controls; remove or restrict superseded deployments without losing activity history; rotate/revoke compromised links; complete malware scanning, file retention/deletion, abuse monitoring, rate-limit tuning, privacy/terms and suitable commercial hosting. Automatic email remains unconfigured. 

## Refined interface checks
Test at 360px, 390px, tablet and desktop widths; no horizontal overflow. Complete and backtrack through each creation wizard, including named participants beyond page one, ten questions, and twenty milestones. Validate hidden editor items before review. Backtrack through survey response questions and confirm previously entered answers remain. Check final submission, duplicate protection and Relay. Review zero-response and multi-option charts, long question labels, paginated comments, named responses, and manual closure. Verify two-step signup, email verification, sign-in/reset, workspace tabs and register pagination. Check keyboard and reduced-motion behavior. No screenshot-based visual approval yet.

## Appearance QA
Check light/dark/system on desktop and mobile, guest survey links, project and upload pages, auth and composer, charts and status labels. Switch OS appearance while System is selected; manual override must remain fixed and persist after reload. Reset to System. Check browser storage blocked and keyboard focus. Verify contrast and all screenshots manually before public launch.

## Navigation QA
Verify New Waitly opens a fresh composer; manual templates remain available from it. My activities opens Overview and All activities with search/filter. Received and Inbox open directly with correct titles; Inbox updates visible initially. Check browser back/forward, reload of #workspace/created, #workspace/received and #workspace/updates, sign-in, old links, selected sidebar recent item, and mobile drawer. Confirm that no recipient or owner token route changes.

## Measured Relay QA
Create an open collection with Relay explicitly enabled. From a separate browser, open the original link, generate a Relay link before responding, open it in another browser, verify attributed visit, submit response, compare stats, and repeat visit/share to check dedup. Test not interested/undo, closed/expired/disabled links, wrong/cross-campaign source, named and private links; confirm no raw keys, identities or answers in share link or guest analytics. Test all five new text-only outreach templates, mobile layouts and light/dark. Never use real personal contact data during protected pilot. Before public rollout, review privacy consent, retention/deletion, link revocation, abuse controls and recipient access.

### Outreach follow-up
Test explicit typed outreach commands, no fabricated names/deadlines/targets, review/opt-in before create, and private project/document flows. Verify grouped anonymous answers and voluntarily supplied contact details are visible only to the authenticated owner. Simulate failed initial visit and rapid submission on a valid open Relay link; the response must still be accepted even if measurement is unavailable. Retry tracking, validate last response attribution, and check that non-Relay/named flows do not register visits.

## Visual studio QA
Test Services and Templates as distinct routes including back/forward and reload. Browse, preview and use each sample; edit all sample content before publish. Test product cards, theme change, photo upload and no-cover choice, invalid/oversize image handling, page vs recipient consistency, phone preview toggle, dark/light shell, responses and target/deadline, explicit sharing approval. Verify only owner or valid recipient token can read presentation. Test invalid presentation types/remote URL/SVG, storage quota, legacy private flows, and named prompt drafts without visual conversion. No sensitive or real customer photos during protected pilot.

## Multi-product and plans QA
Create an offer from blank and from example. Add and save at least two products, edit the second, remove one, add another, upload distinct photos, then preview and publish. Check the recipient link shows every saved item and product-choice question; send a test inquiry and verify owner sees the selected product. Test six-item limit, cancel unsaved edit, no accidental form submission, mobile preview, both themes, media cap and old one-product pages. Verify Plans & pricing sidebar route, free return action and unavailable paid checkout; no payment or AI access changes.

## Free-first and paid separation QA
Verify authenticated #compose and home show the manual creation hub only; all service and template routes work and no old composer mounts. Sign out/in and use back/forward/reload. Verify no visible AI input for Free, no network request to composer from manual navigation, and an authenticated direct composer POST returns 403 before any provider call (both useAI=true and false, even if request body asserts Pro/Business). Confirm health does not claim AI available when billing inactive. Plans cards explicitly show proposed prices and unavailable paid purchases. Pro and Business examples only switch local illustrative content and never create outcomes, send data, or grant roles. Before paid release, implement and test billing-derived entitlements, verified tenant membership, active/expired/canceled access, quotas and model spending controls. Old protected deployments still require review before public launch.

## Account access foundation QA
Verify migration, no real grant rows, authenticated same-origin POST /api/account access read, rejection of unauthenticated/cross-origin/mutation/uid/plan requests, own-user query only and no billing reference in returned JSON. Verify valid/expired/future/canceled/past-due/revoked synthetic records and independent release gates. Current billing and assistant/organization gates stay false. Confirm account switch and visibility refresh clear stale access, failed read falls back to manual, and direct composer requests cannot invoke models. Check full Pro and Business examples through Plans & pricing and hash reload/back; exercise sample revisions/approval/filter/role exploration, confirm no DB writes or paid access changes. Live paid execution, tenant isolation, verified billing and spend limits remain launch blockers.


## Connected outcome foundation QA
Run unit and build checks. Confirm Free and Pro cannot obtain continuous Business monitoring even under hypothetical paid release; all new release gates default closed and no account can self-grant access. Check Business Pulse in Business example: source filtering, alert and product views, planned connection catalog, clear synthetic data and no connect/send controls. Exercise complete 50-day zero activity, incomplete/duplicate/invalid tracking, data gaps, high views and low purchases, purchase trends and stable alert keys. Verify plan allowances are explicitly provisional and current pilot submission behavior is unchanged. Before live deployment of integrations or quotas, require signed event/credential handling, server-side tenant ownership, atomic usage reservations, verified billing, cost budgets, durable job deduplication and controlled notification testing.


## Commercial engine QA
Run Commercial database QA on a disposable PostgreSQL service: apply 016, verify dormant defaults, grandfather links and nonresearch categories, block the third Free research collection and 101st new research response transactionally, preserve duplicates and previous data, isolate account counters, verify paid entitlements and idempotent cost reservation/settlement, record overruns and reject concurrent overspending. Verify protected browser account usage display, generic guest quota errors and legacy deployments. Confirm the schema readiness field before activation. Production activation requires agreed UTC-period/cap and grandfather policy, actual operating-cost validation, reviewed database permissions, provider hard caps, verified billing, tenant-level quotas, budget reconciliation, and user notification before changing live limits. Do not enable any paid gate or activate research limits merely because tests pass.


## Assistant workflow QA
In protected Pro example, enter a new instruction, review/edit, revise target/duration/title/question/milestone, reject unsupported revisions, return from final review and approve locally. Verify no API/provider/outcome side effects in example. Verify Free home remains manual and authenticated Free assistant_publish and composer requests return 403. With disposable paid fixtures only, verify explicit approval, validated payload, current entitlement, owner isolation, same-operation retry, concurrent duplicate publish, changed payload conflict, encrypted receipt metadata hidden, normal manual creation, research quota rollback and link sharing. Verify a lost response does not create a duplicate on retry. Do not enable live provider execution until budget and provider settlement tests pass. Signed-in visual QA remains required.


## Connect foundation QA
Run Connect JavaScript and disposable database checks. Verify closed release, signed raw-body bytes, freshness, isolated encrypted secrets, Business-only owner scope, connection caps, immutable daily totals, duplicates and conflicts, revocation without data deletion, and missing-day reports. Browser check Business / Connections local example. No live ingress until migrations, trusted service roles, approved public endpoint configuration, retention, race and authenticated end-to-end checks pass. Never relax hosting protection to test.


## Autopilot foundation QA
Apply 018 in disposable DB. Verify closed defaults, current Business subscription and owned connection, explicit approval, duplicate assignment, pause/resume/cancel, 50 complete zero days vs missing data, low conversion and purchase trends, repeat alert cooldown, owner-only inbox reads, same-day idempotency, revoked access, and concurrent worker execution. Check Business Autopilot local example. Before live use, verify actual authenticated routes, full pilot caps/fairness and SQL/JS rule parity, cron-secret auth, scheduler throughput and cost, real signed source coverage, retention and organization isolation. No production migration, schedule registration or release gate activation from this package.


## Refined workspace and AI accounting QA
Verify mobile and desktop, light/dark, signed-in Core real counts and error states, direct advanced preview navigation, Business tab routing, local examples, manual creation and link management. Verify migration 019 on disposable PostgreSQL, no public grants, atomic receipt/reservation, exact generation binding, unknown outcome hold, cost reconciliation and owner isolation. Verify Free cannot call models, budget cap prevents inference, no provider call without reservation, no automatic retry, paid code gates remain false. Before release, obtain a real authorized bounded model request, compare its exact Gateway cost to ledger and validate project budget, route protection, provider routing and reconciliation operations. Manual operator process for interrupted calls with no generation ID and overrun holds remains outstanding. The Gateway budget is an outer soft cap, not a guaranteed per-request hard limit.


## Operations workspace acceptance
Check actual Core counts and operations records, account switching, zero vs unavailable states, same-origin requests, free/expired account history and disabled create controls, explicit revoke/cancel confirmation, product selection/report scoping, notice read and pause/resume. Test one-time credential visibility, no storage persistence, no example data in real management routes, keyboard and mobile layouts in Daylight/Midnight. Paid write and report paths remain gated; use only isolated fixtures until verified release. Verify production auth and existing links after deploy.


## Authentication incident diagnostics
Email invitation requirement removed from application authentication. Exact same-origin checks and verified sessions remain mandatory. Local auth rejection bodies contain a fixed top-level code, safe message and random reference. Runtime failure records use only the fixed operation, status, stage, category and reference; never log submitted email/password/OTP, request data, cookies, secrets or upstream error messages. Provider responses retain their cookies. Health exposes a boolean comparing the configured origin with the requested URL. Verify real sign-in, sign-up with a previously unlisted address, OTP verification, reset and session reads on the production alias using a controlled account. Unverified addresses must not gain creator access. Preserve hosting protection, owner isolation and commercial gates. Unit tests verify diagnostic categories but do not authenticate a real account.


## Team workspace QA
Verify migration 020 in disposable PostgreSQL, invitation email binding, single-use/expiration, role boundaries, owner revocation after downgrade, cross-team isolation, owner subscription expiry, and no access to private Core records. Verify authenticated browser invitation flow and team UI after auth incident resolved. No real invitations or paid activation before acceptance. Test concurrency and retention limits before release.


## Billing lifecycle acceptance
Exercise closed gates, exact USD price/period, receipt identity and owner binding, duplicate retry without budget reset, overlapping upgrade rejection, queued renewal, expiry, legacy isolation, customer history and reversal with cost settlement in disposable DB. Provider-specific checkout, signed notifications, independent receipt verification, least-privilege importer, payment/event reconciliation and concurrency, cancellation and refunds, rollover across workers, and real cost measurements must be verified before live billing. No live charge, provider secret, entitlement or schedule activation in this package.


## Shopify native catalog acceptance
Verify closed gates, strict store host, callback HMAC/browser state/current verified owner, one-time exchange, exact read_products scope, expiring offline credentials, encrypted token rotation, concurrent lease, revocation/downgrade and bounded catalog reads. Real Shopify app registration, security/IP allowlist, callback acceptance, install/uninstall/compliance events, refresh/recovery and authenticated browser tests remain required. No product analytics or scheduler activation from catalog access.


## Native Analytics acceptance
Verify OAuth state and PKCE, verified-session property binding, exact scope, fixed provider endpoints, grant encryption and lease/revocation, timezone boundaries, missing rows, sampling/thresholding/truncation and no automatic snapshots. Real Google consent, app verification, property permissions, refresh recovery, rate budgets and instrumentation coverage remain required. Cross-provider ID mapping and continuous monitoring are separate acceptance tasks.


## Native intelligence acceptance
Verify active current catalog, explicit mapping, exact item IDs, duplicate prevention, authorization epoch invalidation, owner isolation, shared Analytics rate bounds, removal during a report, downgrade, quality/missing-row handling and absence of monitoring snapshots. Live authorization, mapping accuracy, instrumentation evidence, scheduling and automated notifications remain required before native monitoring activation.


## Native Autopilot acceptance
Verify gated daily claim, mapping/owner isolation, one attempt per day, caps, pause/cancel and resume fencing, cooldown, private history, missing-data semantics, no fabricated snapshots. Test concurrency, crash expiry, actual provider refresh, shared rate limits, scheduled cadence, catalog renewal, billing projection rollover, data retention, and live browser/worker acceptance before activation. No schedule is registered by this package.


## Business scheduler acceptance
Verify closed code/SQL gates, explicit catalog approval, no work for paused/revoked/stale epoch assignments, daily attempt and shared provider caps, lease fencing, cache preservation, due verified billing rollover without minting a budget, tick time budget, stage isolation and unchanged follow-ups. Verify production cron registration and logs, approve commercially adequate cadence/hosting costs, live provider grant and refresh behavior and independent retention before enabling.


## Assistant release acceptance
Verify migration 028 closed default, cross-account global reservations, old unresolved holds, settlement after disabling, overrun stop, usage isolation, explicit aggregate review consent, fixed evidence and allowed steps, provider response bounds and no inference from reconciliation. Actual Gateway budget, credit/auth, provider response and cost, concurrent admission, administrator reconciliation, and signed-in browser tests remain required before activation. See docs/assistant-release.md.


## Payment sandbox acceptance
Verify isolated test records, server prices, owner and transaction binding, no automatic retry after uncertain create, completed status and amount checks, signed exact-byte notification and duplicate protection, and zero live receipts/subscriptions/spend budgets. Actual sandbox setup, protected webhook ingress, end-to-end checkout/renewal/refund verification, merchant approval, live net-settlement reconciliation and activation remain outstanding.


## Paddle live reconciliation acceptance
Verify owner binding, sandbox exclusion, monthly period and amount checks, separate net settlement evidence, idempotent payment/renewal import, pre-import reversal tombstone, cancellation retaining paid period, reversal after receipt lock, no provider writes, and no public reconciliation endpoint. Actual provider setup, live checkout/binding provisioning, settlement evidence audit, restricted operator role, automated reconciliation and partial/disputed event handling remain required.


## Live checkout pilot acceptance
Migration 031: test closed release, owner binding, provider email proof, exact transaction, hosted portal identity, lease fences, discovery pagination review, fresh approved settlement evidence, no unverified access, and refund after checkout/import lock. Actual merchant, sandbox, settlement, operator authorization, cancellation/partial adjustment, throughput, live provider and browser acceptance remain mandatory. See docs/live-commercial-pilot.md.


## Open account registration
Account invitations are no longer required for sign-up, sign-in, email OTP, password reset or authenticated creator API access. Verify a newly registered email completes OTP and can create a private outcome, original account retains its data, unrelated users cannot see each other's outcomes, rate limits and origin checks remain enforced. Vercel deployment protection stays unchanged; opening public hosting access is a separate release decision. No paid entitlement or external integration activation.


## Compact workflow refinement — phase 1
Single-screen registration fields, existing OTP and password recovery; common Home, Create directory with searchable services and templates, consolidated Activities (Overview/Created/Received), direct Assistant and grouped Business tools, Plans & billing. Preserve existing hash routes and explicit preview versus real records. Simple request, approval, task, attendance, file request, named survey and tracked project use one validated editor and inline audience/checklist/questions. Existing server API and entitlement/ownership checks unchanged. Visual collection studio places content, questions, target, deadline, optional appearance/Relay and explicit approval in one page with existing responsive preview; no mandatory intermediate tabs. Short recipient surveys (1–3 questions) render together, longer surveys remain progressive. No account required to respond at application layer; hosting protection remains. Verify all legacy deep links, plan locks, browser back, new and existing account behavior, duplicate submit, invalid form, named and reusable collection creation, files, milestones, explicit publishing and Relay, recipient mobile layouts and theme contrast. Remaining phase 2: contextual owner activity management, Amplify integration, Business product-led monitoring, unified inbox and settings. No database or provider changes.


## Contextual UX refinement — phase 2
Owner activity has Overview, contextual Responses/Progress/Documents, Share & reach and History tabs (survey history remains in response analytics). Contextual Amplify uses the owner-authorized activity ID without a second campaign picker; named/private links are excluded. Existing share links, recipient response, milestone acceptance, file operations and history remain intact. Business product report supports direct explicit daily monitoring approval for the selected mapping/source; all existing connection, mapping, report and recurring-job server checks remain authoritative. Main Inbox contains activity and business findings categories. Settings & billing contains plan, billing and notification sections; payment testing remains visible under a collapsed detail. Verify owner versus recipient access, activity switching, legacy hashes, monitoring selection and consent, stale mappings, cancellation, named links, closed campaigns, actual mobile layout and notification opt-in. No migrations, provider activation or entitlement changes. Assistant final approval snapshot and retry behavior retained.
