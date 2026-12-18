# Gravis landing

Static GitHub Pages site with a Cloudflare Worker, Turnstile and D1. Addresses are unverified. There is no automated mailing or confirmation. Limit use to closed beta invitations and honor removals sent to the published support address.

## Local checks

Use Node 26. Run npm ci, npm run check, npm test, npm run build, npx playwright install chromium webkit and npm run test:e2e. Browser tests mock Turnstile and D1. Worker tests exercise the schema with SQLite. npm run dev starts a preview which does not send email addresses unless configured.

## Deployment

1. In Cloudflare create a D1 database gravis-waitlist. Set its real database_id in worker/wrangler.jsonc in place of the local placeholder. From this directory apply the idempotent schema with `npx wrangler@4 d1 execute gravis-waitlist --remote --config worker/wrangler.jsonc --file worker/schema.sql`.
2. Create a managed Turnstile widget for gravisapp.github.io. Deploy with `npx wrangler@4 deploy --config worker/wrangler.jsonc`. Set the private key only via `npx wrangler@4 secret put TURNSTILE_SECRET --config worker/wrangler.jsonc`. Requests fail closed without it.
3. Set the GitHub Actions variables TURNSTILE_SITE_KEY (public key only) and WAITLIST_ENDPOINT (full HTTPS Worker URL ending in /waitlist). Run the Pages workflow on main. To pause registrations remove the endpoint variable, set WAITLIST_CLOSED=1 and rerun. PR checks do not publish.
4. Verify on the published domain. Check that the test email is stored once and delete only the synthetic row. Inspect status counts from the authenticated D1 console with `SELECT status, COUNT(*) FROM waitlist GROUP BY status`. Never put database exports or real email addresses into source, issues or logs.
5. To export unverified requests privately, select email and created_at from waitlist where status is unverified. Protect CSV files from spreadsheet formula execution. Use the controlled admin script in tools. After an authorized invitation mark the row invited and set invited_at. For opt-outs set status to withdrawn. Erasure requests require deleting the individual row. No public endpoint can list contacts or change their status.

Public Sans is bundled under the [SIL Open Font License](public/OFL.txt). The English screen and journal data are previews. Copyright 2026 Chapanyan David. See [LICENSE](LICENSE).
