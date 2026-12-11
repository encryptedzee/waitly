# Waitly product direction

Approved direction: Outcome Management Platform. The link is an access mechanism; the outcome is the product.

**Value proposition:** Less chasing. More getting things done.

## Core loop
1. Define an expected outcome (request or progress update).
2. Share the link via a private conversation using the creator's chosen messaging channel.
3. Let the recipient respond or view progress without a Waitly account, subject to current preview hosting restrictions.
4. Track outstanding responses, deadlines and completion in the creator workspace.
5. Notify opted-in creators of relevant updates after delivery is verified.
6. Record the result and give recipients the option to create their own outcome.

## MVP priorities
- Validate the recipient journey on an appropriately secured pilot host. Keep deployment protection on the existing private preview until an approved access plan is in place.
- Verify actual device notifications, explicit automatic-alert opt-in and cloud scheduling. Do not claim delivery until tested.
- Verify account isolation, group responses, link revocation, abuse limits, mobile experience, and privacy controls before opening a pilot.
- Test repeated use with students, freelancers, small businesses and everyday users. Start with a narrow cohort; measure creation, sharing, recipient response, completion and repeat creation. Treat adoption and willingness to pay as hypotheses, not established facts.
- Keep direct email delivery and automated business messaging separate from user-initiated sharing; require consent and provider validation. No billing or new paid service until explicitly approved.

## Scope guard
Do not turn Waitly into a messenger, generic task board or payment gateway. New functionality must improve the core outcome loop. No production launch, paid integration or public access change is authorized by this document.

## Workspace management design
The workspace opens with account-wide active, overdue, due within 24 hours, completed and total counts. A deadline priority queue shows the first eight active outcomes requiring attention, across the entire account. The recent outcome register retains the latest-100 search/filter boundary and explicitly labels it. Activity updates and device configuration follow the management views. Due-within-24-hours is the existing deadline reminder window; no new outcome types or billing changes.

## Refined global product direction (December 2026)
Waitly is geography-neutral. One creation flow, no separate new progress link: progress is reported against a request. Preserve legacy progress records and routes. Template-based creation: request, approval, attendance, task; future tracked milestones, uploads, surveys/statistics, feedback, polls and Relay are visibly unavailable until implemented. Created by me and Received by me use the same persistent outcome engine. Explicitly saved recipient tokens are encrypted per user/record and resolved against current access when reopened; bearer access is not verified identity. Guest responses remain account-free subject to private hosting. Server scheduling, milestone checklists, accepted/reported progress, evidence, private storage, issue reports, expiry/extension policies, open/targeted/sequential Relay, automated email and external integrations are next-stage work. No forced splash delay; loading animation respects reduced motion. Development moves directly to protected main/production with CI. Existing preview remains only for old links. No public launch or paid service.

## Tracked projects, stage one
One recipient; 1–20 unique equal-weight milestones. Recipient accepts the commitment and submits each milestone; creator accepts or requests corrections. Reported/accepted progress differ; final creator acceptance requires all milestones accepted and no open issue. An issue can be reported and resolved with a recorded explanation. The database serializes transitions and blocks legacy direct completion. Creator dashboard shows up to 20 actionable projects. Deadlines remain overdue warnings, not strict expiry. Notes and recorded history are supported; uploaded evidence, automatic milestone notifications, extensions, group projects and integrations remain future work.

## Collection and analysis (first implementation)
Survey, feedback and poll templates use the shared outcome register. Reusable collections take 1–200 responses, or named collections use 2–20 individual links and count exactly which invitations responded. All questions required; up to 10 single-choice or written questions. The deadline is a strict submission cutoff, not a background job; creator can close early and targets close atomically. The creator can view counts, percentages, written answers and named submissions. The browser key reduces accidental repeated anonymous submissions, not unique-human verification. Relay is voluntary for reusable links only, without referral attribution. Sequential handover, automatic email, real-time streaming, exports, deduplication across devices and advanced analytics remain future work.

## Durable follow-ups
In-app notices are recorded by database triggers for recipient responses, milestones, issues and files. This is event-driven while browsers are closed; a separate daily production cron checks deadlines, not external project work. New notices group repeated events by outcome and kind. Near-deadline reminders retain the 24-hour window. Automatic device push and email remain independently gated. Public pilot still requires rate limiting, revocation, storage lifecycle, isolation and browser acceptance tests.

## Protected pilot hardening
Use purpose-separated hashed identifiers and atomic database limits to reduce abuse on response, authentication and storage routes. New limits are provisional and should be adjusted using authorized pilot observations. Preserve optional recipient accounts, current records and explicit opt-out. Do not enable public access until acceptance tests, revocation, data lifecycle and deployment security are complete.

## Compact glass-style interface
Forest green identity with restrained frosted cards and blue/violet/amber accent colors. Creator wizard separates template, details, audience, questions/checklist (when needed), and review; editors paginate long participant and milestone lists and show one survey question at a time. Recipients answer one question at a time with back/continue, preserving answers in the current session until submission. Workspace uses Overview, Created, Received, and Updates; register pages seven activities. Survey analysis uses actual response counts, a color-coded donut and labeled bars, question selection, and paginated named responses/comments. Signup has two steps before existing email verification. No new backend behavior, payment features, or public access in this UI update. Browser visual QA remains required.

## Prompt-first redesign
A persistent collapsible sidebar, responsive mobile drawer, actual recent activities and charcoal and warm-white monochrome styling. Home begins with the composer rather than statistics. Existing manual templates and outcome engine remain. Text-rule organizer is operational without paid inference; real structured AI integration is gated. Users review, edit and explicitly approve a draft before creating. Draft-only model access; no autonomous sharing or external execution. Future: verified model activation, image/PDF understanding, durable draft conversation, creator document library, true realtime updates and full visual/device QA.

## Noir visual direction
Replace indigo with a black/charcoal signature, warm-white canvas, a dark collapsible sidebar and restrained frosted white cards. Reserve semantic colors for actual success, warnings, and distinct survey data. Keep the prompt-first interaction and manual alternatives unchanged. App icon fallback PNGs remain unchanged for installed app compatibility; the browser uses the new black vector mark.

## Adaptive monochrome (supersedes fixed Noir)
Default follows the operating system/browser prefers-color-scheme live. The header Appearance selector offers System, Light, Dark, saved locally per browser. Light uses white and light gray, dark uses near-black and charcoal; semantic states and chart data remain distinguishable. The same theme covers creator and guest views; no account or server setting is required. No new AI, storage, or backend behavior.

## Simplified outcome navigation
New Waitly is the single creation entry (prompt-first; manual templates remain inside creation). My activities contains Overview and All activities with search/filter. Received is a separate saved-request destination. Inbox opens notices immediately and retains device settings. Recent activities are direct owner links; no redundant Home, Search, Templates or Overview top-level sidebar entries. Workspace subsections have distinct hashes for back/forward and reload, while existing #workspace, #o= and #manage= links remain supported. Search remains scoped to the latest 100 created activities, not global search. No new backend or AI feature.

## Measured outreach and Relay (protected pilot)
One shared reusable collection engine supports surveys, product/service interest, jobs, finding work and community requests. New activities explicitly opt in; existing surveys keep legacy behavior until the creator enables measured outreach. Named, document, approval and project links remain private. Guests can respond, generate a first-party Relay link before or after a response while open, or record not interested; no automatic contact access/sending. A random per-collection browser response key is hashed and used to count first recorded browser visits, referrals, prepared links, pass signals and attributed responses. Creator-only aggregate metrics; no raw contact list or cross-activity identity; 5,000 recorded browsers/campaign, rate limits, deadline/closure enforcement. Counts are not unique people, actual forwards, purchases or guaranteed reach. The first release offers text-based lead collection templates, not media catalogs, checkout, inventory, application screening, real AI or voice. Protected hosting and current billing remain unchanged. Disable stops prompts/measurement, not existing bearer link access.

### Outreach refinements
Explicit commands for selling products, offering services, sharing jobs, finding work/clients and reaching people produce editable outreach collection drafts using the existing deterministic organizer; they do not auto-publish or turn on Relay. Open and named collection owners can review complete grouped submissions, their timestamps and whether a recorded Relay source exists. No raw browser hashes, referral IDs or identity inference in the report. A best-effort visit is recorded before a valid opted-in open response to reduce attribution races, without requiring analytics to succeed for submission. Relay measurement errors can be retried.

## Workspace and visual creation studio
Services lists capabilities; Templates is a separate visual gallery of eight editable example recipient pages. The new main composer is uncluttered, with capability shortcuts in the sidebar only. Open collection instructions can continue to the visual studio. Products (up to four text product cards), service offers, jobs, job-seeker profiles, community requests, surveys, feedback and polls have a structured visual editor with five page themes, same-component live recipient preview, optional illustrated or user-provided JPEG cover, editable response questions and final review/Relay consent. Private tasks, documents, approvals and named collections keep their existing workflow. Uploaded covers are browser-downscaled and re-encoded to bounded JPEG, validated server-side, stored with the activity under existing link/owner access; no remote image fetch, HTML or SVG uploads. One cover per page, no video, checkout, catalog inventory or automatic sending. The private pilot uses a capped database presentation store (500 pages / 12MB aggregate); storage deletion, malware scanning and migration to scalable media storage remain prerequisites for public rollout. Existing URLs and records remain valid. No change to hosting access or billing.

## Catalog polish and plan cards
Product offers have a saved-item list with explicit Add, Save, Edit and Remove, a count up to six items, and one optional compressed JPEG thumbnail per product. Multiple items publish in the same presentation; product selection becomes the first survey question automatically, with up to nine custom questions. The shared page and full preview render all saved products; compact gallery previews no longer clip the product list. Product detail fields are optional and collapsed. The visual creator suggests a visible 14-day closing date with 7/14/30-day shortcuts. Existing 12 MB / 500-page aggregate pilot quota and 110,000-character aggregate image budget remain; new covers are compressed to 30,000 and individual photos to 13,000 characters. No new storage or billing infrastructure. Plans & pricing lives near the account area, with proposed Free $0, Pro $9/mo, Business $29/mo in USD. Paid cards explicitly display Coming soon; no purchases, server entitlements or faster model access are enabled. Free manual creation remains available.
