# Gravis landing

English landing page for the Gravis closed beta. GitHub Pages serves the static site. A separate Cloudflare Worker requests a Brevo double opt-in email. The site has no analytics or client-side email storage.

## Local preview

Use Node 26 and npm from this directory.

```sh
npm ci
npm run dev
```

With no WAITLIST_ENDPOINT, submitting a valid address only displays a local preview notice. The address is never sent. For a real test, provide the HTTPS endpoint in the build environment and use an authorized origin and a controlled email address. Do not put API keys in public variables, GitHub Pages or the repository.

## Verify before release

```sh
npm run check
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
npx wrangler@4 deploy --dry-run --config worker/wrangler.jsonc
```

Browser tests use a separate .e2e build and intercept requests. They exercise the Worker logic with a simulated Brevo response. They cannot verify domain authentication, email delivery or confirmation. The normal build goes to dist. Pages supports both an organization root and a project subpath via relative links.

## Enable invitations

1. Choose the final Pages URL and verify the contact, privacy notice, invitation policy and supported countries. Use a separate list in Brevo solely for Gravis beta invitations. Configure a verified sender and an active double opt-in template. The confirmation button must use `{{ params.DOIurl }}`. See the [Brevo API](https://developers.brevo.com/reference/create-doi-contact). Include a way to opt out of invitations.
2. Edit [worker/wrangler.jsonc](worker/wrangler.jsonc). Use the exact HTTPS site root including its trailing slash and any project path. Set both numeric IDs. These are configuration values, not credentials. Only the site's origin is allowed by CORS. The Worker applies [rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) per IP and hashed address. Review namespace IDs for your account. Monitor abuse before opening a wider beta.
3. With authorization, sign in to Cloudflare, deploy the Worker and set its [secret](https://developers.cloudflare.com/workers/configuration/secrets/) through the interactive prompt. It will refuse applications until configured.

```sh
npx wrangler@4 login
npx wrangler@4 deploy --config worker/wrangler.jsonc
npx wrangler@4 secret put BREVO_API_KEY --config worker/wrangler.jsonc
```

4. In the website repository choose Settings → Pages → GitHub Actions. Add the Actions **variable** WAITLIST_ENDPOINT containing the Worker's full HTTPS URL ending in /waitlist. No trailing slash or query. Do not add the Brevo key to GitHub. See the [Pages deployment guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Publishing the site makes its content publicly accessible. Check the [Pages usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) before changing its purpose.
5. After approval, push this repository alone to main or manually run the Pages workflow on main. Pull requests run checks only. Public builds require a valid endpoint. Only dist is uploaded. Deploy Worker changes separately. If the public URL changes, update SITE_URL and redeploy the Worker.
6. Before sharing the URL, submit one controlled address. Check the confirmation email and ensure the address is not an active list member until confirmed. Click the link, check the redirect to welcome.html, the list membership and the opt-out process. Test duplicate submission and unsubscribe. Remove the test contact. Do not log addresses in issues or CI.

## Invite the group

Send an invitation campaign from Brevo only to the confirmed beta list, excluding unsubscribed and suppressed contacts. Preview the links and send a test to yourself. Use the platform and availability described on the page at that time. The Worker never sends bulk invitations. Close intake at the end of recruitment, retire the list according to the privacy notice and revoke unused credentials.

## Materials

The exercise previews and brand belong to Gravis. The English screen is a web preview. The progression example matches the standard push-up test in the mobile client. The month is sample data. Public Sans is bundled under the [SIL Open Font License](public/OFL.txt).

Copyright 2026 Chapanyan David. All rights reserved. See [LICENSE](LICENSE).
