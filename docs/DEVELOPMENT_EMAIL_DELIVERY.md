# Development Email Delivery with Resend

**Scope:** FolkTuk Development only  
**Status:** Integration implemented; live delivery verification remains outstanding

FolkTuk's existing email service can send its existing email workflows through
Resend's HTTPS email API. No Resend SDK or SMTP credentials are required. The
API sends a bearer-authenticated HTTPS request to Resend, adapting FolkTuk's
existing message payload into Resend's `from`, `to`, `subject`, `text` and
`html` fields. Resend requests include an explicit `User-Agent` header as
required by the provider API.

This procedure configures only the local Development environment. Do not copy
these settings or a Development API key into Test, Staging, Production, CI or
source control.

## Prerequisites

1. A Resend account and a Development API key permitted to send email.
2. A verified sender identity/domain accepted by Resend. Resend may restrict
   recipient addresses when using an unverified or testing sender; check the
   provider's current sender and recipient requirements.
3. Access to the intended Development recipient inbox.
4. The local API Development environment file at `apps/api/.env.development`.
   It is ignored by Git. Do not overwrite it with an example file; preserve its
   existing database and application settings.

## Local configuration

Add or update the following entries in `apps/api/.env.development`:

```dotenv
APP_ENV=development
EMAIL_VERIFICATION_WEBHOOK_URL=https://api.resend.com/emails
EMAIL_VERIFICATION_WEBHOOK_SECRET=<Resend Development API key>
EMAIL_VERIFICATION_FROM="FolkTuk Development <noreply@your-verified-domain.example>"
WEB_APP_URL=http://localhost:3001
```

Replace the sender placeholder with the sender identity verified in Resend.
`EMAIL_VERIFICATION_WEBHOOK_SECRET` retains the existing shared-secret setting
name; when using Resend, its value is the Resend API key and is sent only as the
HTTPS bearer authorization header to `api.resend.com`. Never put the key in
code, documentation, shell command arguments, logs, or chat. Do not add a
Resend key to any other environment file.

The application requires the Resend endpoint to be exactly
`https://api.resend.com/emails` and requires `EMAIL_VERIFICATION_FROM` when
that endpoint is selected. Resend is explicitly rejected unless
`APP_ENV=development`; this integration does not configure or enable it for
Test, Staging or Production. The service rejects HTTP and redirects. For
Development, verification links point to `http://localhost:3001`; they must be
opened on the same computer where the web frontend is running.

## Development delivery verification

Use these steps for a controlled Development delivery check.

1. Confirm the local environment file still selects `APP_ENV=development` and
   its database configuration identifies only the approved Development
   environment. Do not print or share any environment values.
2. Confirm Resend shows the configured sender as verified and that the
   intended recipient is permitted by the account's sending restrictions.
3. Start the API from the repository root with
   `npm run start:dev --workspace @folktuk/api`. API startup connects to the
   configured Development database; do not use this command unless that
   environment has been independently confirmed and its use is authorized.
4. Start or use the local web frontend at `http://localhost:3001`.
5. On `/verify-email`, request a resend for the intended Development account.
   The endpoint keeps its generic acknowledgement and rate limits. It can
   issue an activation link for an eligible unverified account in either
   `PENDING_VERIFICATION` or `ACTIVE` status; confirming the link does not
   otherwise change an already-active account.
6. Check the recipient inbox and Resend delivery status. Open the link in the
   local browser, confirm the page consumes the fragment token, and verify the
   account using the existing verification flow.
7. Do not copy verification links or tokens into logs or reports. Record only
   whether delivery and verification succeeded, without unnecessary personal
   data.

## Troubleshooting

If a resend fails, inspect the Resend Dashboard's Emails/Logs before retrying;
the application intentionally returns a generic delivery error. A read-only
Development request to Resend's domains endpoint on 2026-11-27 returned
`400 validation_error` with `API key is invalid`. No email was sent by that
check. Replace only `EMAIL_VERIFICATION_WEBHOOK_SECRET` in the ignored
Development env file with a valid, non-revoked Resend API key that has sending
permission, then restart the API so it reloads the setting. Never paste or log
the key. Check the recipient inbox and provider logs before authorizing another
send, since an upstream response failure can leave acceptance uncertain.

The email service uses purpose-specific subjects and text/HTML bodies for
activation, both email-change confirmations, email-change completion,
account-lifecycle notices, recovery notices, and MFA/password security
notices. Token-bearing links remain in URL fragments, retain their existing
expiry, and are not added as standalone fields to the Resend request. Other
configured HTTPS webhook endpoints retain the existing FolkTuk webhook
request-body contract.

## Verification performed in this repository

Focused mocked tests cover Resend request formatting, activation links,
recovery links and HTML escaping, email-change notices, bearer authorization,
the required Resend `User-Agent`, HTTPS endpoint validation, sender
configuration, and the existing generic webhook contract. These tests do not
contact Resend.

On 2026-11-27, one authorized Development resend attempt failed according to
the application delivery audit, and no event appeared in the Resend dashboard.
The request implementation was then updated to include the provider-required
`User-Agent`; focused tests passed. The read-only domains check subsequently
identified the invalid API key. Live delivery remains unverified; check the
recipient inbox and provider dashboard before authorizing a retry.
