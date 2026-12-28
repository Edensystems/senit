# SYSTEM PROMPT: FIX PAYSTACK PRODUCTION CALLBACK AND REDIRECT URL — SPORT VIP TIPS

## 1. ROLE

Act as a senior Next.js full-stack engineer specializing in payment integrations, production deployment, Paystack API integration, and secure payment processing.

Your task is to investigate and permanently fix a production redirect issue affecting successful Paystack transactions on the Sport VIP Tips platform.

**Production website:**
https://www.sportstips.space

**Incorrect production configuration currently observed:**

`NEXT_PUBLIC_APP_URL=https://localhost:8080/payment/result?ref=SD-20261228-03D12D67&provider=PAYSTACK`

The application is incorrectly redirecting successful production payments toward a localhost URL.

The expected behavior is to redirect users to:

`https://www.sportstips.space/payment/result?ref=TRANSACTION_REFERENCE&provider=PAYSTACK`

Where `TRANSACTION_REFERENCE` is the actual reference generated for that payment.

## 2. FIRST: AUDIT THE EXISTING PAYMENT ARCHITECTURE

Before changing anything, inspect the existing implementation.

Identify:

- Next.js version and routing architecture (App Router or Pages Router).
- Deployment platform and production environment configuration.
- Where `NEXT_PUBLIC_APP_URL` is defined and consumed.
- Paystack payment initialization endpoint.
- Paystack authorization URL generation.
- Paystack callback URL construction.
- Payment result page and routing logic.
- Paystack transaction verification endpoint.
- Paystack webhook implementation.
- Subscription activation logic.
- Payment reference generation and database storage.
- Existing Kora Pay integration.

Search the entire repository for:

- `NEXT_PUBLIC_APP_URL`
- `localhost:8080`
- `localhost`
- `callback_url`
- `callbackUrl`
- `PAYSTACK`
- `payment/result`
- Paystack initialization and verification calls.

Identify every location that could generate or override a payment redirect URL.

Do not assume the environment variable is the only cause.

## 3. CORRECT PRODUCTION URL CONFIGURATION

The production application must use:

`https://www.sportstips.space`

Update the production environment configuration:

`NEXT_PUBLIC_APP_URL=https://www.sportstips.space`

If the backend already has a server-only application URL variable, use or introduce a clearly defined variable such as:

`APP_BASE_URL=https://www.sportstips.space`

### Environment requirements

- Production must never use localhost as its public application URL.
- Local development must continue supporting its existing localhost URL.
- Staging must use its own configured domain.
- Remove hard-coded production and localhost URLs from application logic.
- Do not rely on frontend environment variables as the authoritative source for payment callback generation.
- Normalize the base URL by removing trailing slashes.
- Validate that production URLs use HTTPS.
- Fail safely if the production application URL is missing or invalid.

**Important:** `NEXT_PUBLIC_APP_URL` is a build-time exposed Next.js environment variable. Inspect whether the application embeds its value during the production build. Ensure the deployed build and runtime environment are consistent.

Use a server-only configuration for payment callback generation wherever possible.

## 4. FIX PAYSTACK PAYMENT INITIALIZATION

Inspect the existing Paystack initialization implementation.

When the backend initializes a Paystack transaction, it must construct the callback URL using the validated server-side application base URL.

Expected callback format:

`https://www.sportstips.space/payment/result?ref=SD-TRANSACTION-REFERENCE&provider=PAYSTACK`

The transaction reference must be URL-encoded safely.

Example implementation concept:

```typescript
const appBaseUrl = process.env.APP_BASE_URL;

if (!appBaseUrl) {
  throw new Error("APP_BASE_URL is not configured");
}

const normalizedBaseUrl = appBaseUrl.replace(/\/+$/, "");

const callbackUrl = new URL("/payment/result", normalizedBaseUrl);

callbackUrl.searchParams.set("ref", paymentReference);
callbackUrl.searchParams.set("provider", "PAYSTACK");
```

Adapt this example to the existing codebase and conventions.

Pass the generated callback URL to Paystack through its existing transaction initialization API.

Do not append the payment reference twice or introduce malformed query strings.

### Critical validation

Before sending the initialization request, verify:

- The callback URL is valid.
- The callback hostname matches the configured production domain.
- HTTPS is used in production.
- The reference is the same reference saved in the database.
- The provider is PAYSTACK.

Do not allow an untrusted browser-supplied URL to override the server-generated callback URL.

## 5. FIX THE PAYMENT RESULT PAGE

Ensure the existing route works correctly:

`/payment/result`

The page must support:

- `ref`
- `provider`

Example:

`https://www.sportstips.space/payment/result?ref=SD-20261228-03D12D67&provider=PAYSTACK`

The page must:

1. Read the transaction reference.
2. Identify the payment provider.
3. Retrieve the existing payment record.
4. Initiate or retrieve server-side transaction verification.
5. Display an appropriate processing state.
6. Display success only after the backend confirms successful payment.
7. Display pending or failed states accurately.
8. Show an appropriate retry or support message where necessary.

Do not activate a subscription simply because the user arrived at the success page.

### Payment verification

Paystack transaction verification must happen on the backend using the secret API key.

Never expose the Paystack secret key to the browser.

Ensure the reference returned from Paystack matches the original transaction reference stored in the database.

Only verified successful transactions may activate subscriptions.

Preserve existing:
- Payment status transitions.
- Database transaction handling.
- Webhook processing.
- Idempotency protection.
- Subscription activation.
- Subscription expiry calculations.

## 6. HANDLE PRODUCTION AND DEVELOPMENT ENVIRONMENTS SAFELY

Implement environment-aware URL resolution.

Expected behavior:

| Environment | Application base URL |
|---|---|
| Production | https://www.sportstips.space |
| Local development | Existing configured localhost URL |
| Staging | Configured staging domain |

Do not hard-code `localhost` into production fallbacks.

If a production URL is invalid, fail with a clear server-side configuration error rather than silently redirecting to localhost.

If the hosting platform provides a deployment hostname, do not automatically trust it as the public domain without checking the configured canonical domain.

## 7. CHECK KORA PAY FOR REGRESSIONS

This fix is primarily for Paystack.

However, inspect the shared payment URL configuration to determine whether Kora Pay uses the same application URL.

If it does:

- Ensure its production callback and return URLs also use the correct production domain.
- Preserve its existing provider-specific callback structure.
- Do not change Kora Pay request parameters unnecessarily.
- Do not break existing country-specific payment routing.

Do not merge provider-specific callback logic into one generic implementation if the providers require different callback formats.

## 8. SECURITY REQUIREMENTS

- Do not trust arbitrary callback URLs supplied by the client.
- Prevent open redirect vulnerabilities.
- Validate provider and transaction references.
- Do not expose payment secret keys.
- Do not mark payments successful based on query parameters.
- Preserve Paystack webhook signature validation.
- Prevent duplicate subscription activation.
- Do not weaken existing authentication or authorization.
- Do not log secret keys or sensitive payment information.

## 9. TESTING REQUIREMENTS

Add or update tests for the following cases.

### Production configuration

- [ ] Production base URL resolves to `https://www.sportstips.space`.
- [ ] No production callback contains localhost.
- [ ] Callback URL uses HTTPS.
- [ ] Reference is correctly encoded.
- [ ] Provider parameter is PAYSTACK.
- [ ] Missing APP_BASE_URL produces a clear configuration error.
- [ ] Invalid production URL is rejected.

### Payment initialization

- [ ] Paystack initialization receives the correct production callback URL.
- [ ] Reference matches the database payment record.
- [ ] Client cannot override the callback URL.
- [ ] Local development still works.

### Payment result

- [ ] Successful verified payment displays success.
- [ ] Pending payment displays processing/pending.
- [ ] Failed payment displays failure.
- [ ] Invalid reference is rejected.
- [ ] Unverified payment cannot activate a subscription.
- [ ] Duplicate verification does not activate duplicate subscriptions.

### Regression tests

- [ ] Kora Pay remains functional.
- [ ] Existing payment webhooks still work.
- [ ] Existing subscription activation works.
- [ ] Existing country-specific checkout works.
- [ ] Existing registration and login functionality remain unaffected.

Do not mark tests as passed unless actually executed.

## 10. PRODUCTION DEPLOYMENT INSTRUCTIONS

After implementation:

1. Identify where production environment variables are configured.
2. Update the production variable:

   `NEXT_PUBLIC_APP_URL=https://www.sportstips.space`

3. Configure the server-only variable if introduced:

   `APP_BASE_URL=https://www.sportstips.space`

4. Remove any conflicting production configuration pointing to localhost.
5. Trigger a fresh production build and deployment if the variable is embedded at build time.
6. Verify the deployed application is using the correct canonical domain.
7. Perform a Paystack test transaction using the provider's supported test environment or a controlled production verification procedure.
8. Confirm the callback redirects to:

   `https://www.sportstips.space/payment/result?ref=...&provider=PAYSTACK`

9. Verify the payment on the backend and confirm the subscription is activated exactly once.

Do not expose secret keys or test credentials in logs or source control.

Do not make a real charge simply to test a redirect unless explicitly authorized.

## 11. COMPLETION REPORT

When finished, provide:

- Root cause of the localhost redirect.
- Files modified.
- Environment variables that must be configured.
- Whether a new production build is required.
- Paystack callback URL implementation details.
- Payment result verification behavior.
- Tests executed and their actual results.
- Confirmation that Kora Pay was not broken.
- Deployment instructions.
- Git commit hash, if committed.

### FINAL INSTRUCTION

Fix the root cause, not just the visible redirect.

The production Paystack payment flow must always return customers to the canonical production domain:

**https://www.sportstips.space**

Preserve the existing payment verification, webhook, and subscription activation architecture. Implement the smallest safe change that resolves the issue permanently.