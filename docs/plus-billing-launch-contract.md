# Plus launch contract (provider integration pending)

The public offer is USD 2.98 for the first paid month and USD 5.00 per subsequent monthly period. Free users may draft/test research; only a server-verified active, unexpired Plus subscription authorizes live research publication. Respondents need no subscription. Existing legacy Pro/Business history must stay readable. Never trust plan, amount, entitlement, or renewal flags supplied by a browser.

## Database compatibility reviewed on 13 December 2026

The existing subscription, billing period, live checkout attempt, Paddle binding, Paddle watch and sandbox attempt constraints still encode legacy plans/amounts. The existing billing sync, checkout and receipt import paths must remain disabled for Plus until a provider-specific, isolated migration and acceptance tests are completed. Do not simply relax a check and enable the legacy receipt writer. A provider binding must prove product/price, amount, currency, customer, unique transaction, and paid period; introductory pricing eligibility must be reserved atomically, with replay/idempotency tests. Preserve all old rows and audit history. No production SQL is included in this change.

The read-only billing history validator now accepts precisely the two Plus prices and preserves legacy prices. It does not establish first-month eligibility or grant access. No paid writer, live checkout or billing release flag has been enabled.

## Release gates

- Test the provider-specific schema and functions in an isolated database with synthetic records before any production migration.
- Verify concurrent first-month purchases, retries, duplicate events, currency mismatches, expired/reversed periods, cross-account attempts and renewal price changes.
- Verify owner-only history and live survey gates in the browser with actual verified test accounts.
- Keep the existing deployment protection and all paid gates closed until acceptance is documented and the payment provider is connected.
