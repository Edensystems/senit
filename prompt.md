# SYSTEM PROMPT: SCOREDASH — ADMIN EXCHANGE RATE MANAGEMENT AND CURRENCY CONVERSION CONTROL

## ROLE

Act as a Senior Full-Stack Engineer, FinTech Architect, Database Engineer, and UI/UX Designer.

Implement a comprehensive Exchange Rate Management module inside the existing ScoreDash admin dashboard.

The feature must integrate with the existing:
- Global geolocation service.
- Country and currency configuration.
- Subscription pricing engine.
- Regional pricing overrides.
- Kora payment integration.
- Payment records.
- Admin authentication and authorization.

Do not build a separate currency conversion system.

Extend the existing centralized currency and pricing services.

Use minimal diffs and preserve all existing functionality.

---

# M0 — AUDIT EXISTING IMPLEMENTATION

Inspect the repository and identify:

1. Existing exchange-rate service.
2. Existing ExchangeRate database model.
3. Existing currency conversion logic.
4. Existing regional pricing overrides.
5. Existing subscription plan pricing.
6. Existing country configuration.
7. Existing Kora payment integration.
8. Existing admin dashboard architecture.
9. Existing audit logging functionality.

Determine which components can be reused.

Do not duplicate existing models or services.

Document findings in:

`docs/EXCHANGE_RATE_MANAGEMENT.md`

---

# M1 — ADMIN DASHBOARD NAVIGATION

Add a new navigation item to the existing admin dashboard:

**Exchange Rates**

Suggested route:

`/admin/exchange-rates`

Use the existing admin layout, navigation, authentication, permissions and styling.

The page should have four main sections:

1. Exchange Rate Overview.
2. Update Exchange Rates.
3. Currency Conversion Preview.
4. Exchange Rate History.

Create a clean, professional financial-management interface.

Maintain the existing ScoreDash dark visual identity with emerald-green accents.

The interface must be responsive.

---

# M2 — EXCHANGE RATE OVERVIEW

At the top of the page, display dashboard summary cards:

- Base currency.
- Number of supported currencies.
- Number of configured exchange rates.
- Last exchange-rate update.
- Automatic conversion status.

Use KES as the initial base currency unless the existing implementation specifies otherwise.

Example:

Base currency: KES

Configured rates:

KES → NGN
KES → GHS
KES → ZAR
KES → TZS
KES → USD

Display the actual stored values from the database.

Do not hardcode exchange-rate values.

Each currency should show:

- Country.
- Currency code.
- Currency symbol.
- Current exchange rate.
- Pricing source.
- Last updated.
- Status.

---

# M3 — MANUAL EXCHANGE RATE UPDATE FORM

Create a professional form titled:

**Update Exchange Rate**

The administrator must be able to update exchange rates manually.

## Form fields

1. Base currency.
2. Target currency.
3. Exchange rate.
4. Effective date.
5. Optional description or reason.
6. Active/inactive status.

Example:

Base currency: KES

Target currency: NGN

Exchange rate: 11.63

Description: Updated regional conversion rate.

This means:

1 KES = 11.63 NGN.

If the base Silver price is KES 200:

200 × 11.63 = NGN 2,326.

The conversion direction must always be explicit.

Never assume that an entered rate means the inverse conversion.

## Form validation

Validate:

- Both currencies exist.
- Base and target currencies are different.
- Exchange rate is positive.
- Exchange rate is a valid decimal.
- Effective date is valid.
- No duplicate active rate exists for the same currency pair and effective period.

Reject zero, negative, NaN and infinite values.

Use decimal arithmetic.

## Form actions

Provide:

- Save Exchange Rate.
- Cancel.
- Preview Conversion.

Before saving, show a confirmation containing:

- Base currency.
- Target currency.
- Entered exchange rate.
- Effective date.
- Estimated impact on subscription prices.

The administrator must explicitly confirm the update.

---

# M4 — BULK EXCHANGE RATE MANAGEMENT

Add an option:

**Manage Multiple Currencies**

Allow the administrator to update several target currencies in one operation.

Example:

| Base | Target | Exchange Rate |
|---|---|---:|
| KES | NGN | 11.63 |
| KES | GHS | 0.09 |
| KES | ZAR | 0.12 |
| KES | TZS | 20.00 |
| KES | USD | 0.0077 |

These are illustrative values only. Do not seed them as real exchange rates.

The form must support:

- Adding currency rows.
- Removing currency rows.
- Editing rates.
- Validating all rows.
- Previewing all conversions.
- Saving the updates together.

Use a database transaction so a failed bulk update does not leave partially updated exchange rates.

---

# M5 — AUTOMATIC AND MANUAL RATE MANAGEMENT

Support two exchange-rate sources:

1. AUTOMATIC.
2. MANUAL.

Each exchange rate must record its source.

## Automatic mode

When automatic mode is enabled:

- Retrieve rates from the configured exchange-rate provider.
- Validate the response.
- Update the database.
- Record provider information.
- Record retrieval timestamp.
- Record the previous rate.
- Handle provider failures safely.

## Manual mode

When manual mode is enabled:

- Use the administrator-entered rate.
- Do not overwrite it during automatic synchronization.
- Preserve the previous rate in exchange-rate history.

## Priority

Apply the following precedence:

1. Active administrator-defined country-specific subscription price.
2. Active manually configured exchange rate.
3. Valid automatically retrieved exchange rate.
4. Explicitly configured fallback pricing.

The admin must be able to change the source for individual currency pairs.

Provide a global automatic synchronization toggle and per-currency-pair source controls.

Do not silently replace manual rates with automatic rates.

---

# M6 — SUBSCRIPTION PRICE IMPACT PREVIEW

This is an important feature.

Whenever an administrator updates an exchange rate, automatically calculate the impact on all subscription plans using automatic conversion.

Example:

Base Silver:
KES 200

Exchange rate:
1 KES = 11.63 NGN

Localized Silver:
NGN 2,326

Base Gold:
KES 700

Localized Gold:
NGN 8,141

Base Platinum:
KES 2,000

Localized Platinum:
NGN 23,260

Display a preview table:

| Plan | Base Price | Localized Price |
|---|---:|---:|
| Silver | KES 200 | NGN 2,326 |
| Gold | KES 700 | NGN 8,141 |
| Platinum | KES 2,000 | NGN 23,260 |

Use the actual database subscription plans.

Do not hardcode these plans or amounts.

Clearly identify pricing sources:

- Manual regional price.
- Manual exchange rate.
- Automatic exchange rate.

Manually overridden regional prices must remain unchanged.

Provide a clear warning when an exchange-rate update will materially change displayed subscription prices.

---

# M7 — DATABASE AND HISTORY MANAGEMENT

Inspect the existing ExchangeRate model.

Extend it only where necessary.

The exchange-rate record should support:

- id
- baseCurrency
- targetCurrency
- rate
- source
- provider
- effectiveAt
- retrievedAt
- expiresAt
- updatedBy
- description
- isActive
- createdAt
- updatedAt

Create a historical record whenever a rate changes.

Do not overwrite the only copy of an existing rate.

Preserve:

- Previous rate.
- New rate.
- Administrator who made the change.
- Timestamp.
- Reason for change.
- Update source.

If a separate history table is needed, create it safely.

Suggested model:

`ExchangeRateHistory`

Historical exchange rates must be immutable.

---

# M8 — EXCHANGE RATE API

Implement APIs following the existing application conventions.

Suggested endpoints:

ADMIN:

GET `/api/admin/exchange-rates`

POST `/api/admin/exchange-rates`

PATCH `/api/admin/exchange-rates/[id]`

GET `/api/admin/exchange-rates/history`

POST `/api/admin/exchange-rates/bulk-update`

POST `/api/admin/exchange-rates/sync`

GET `/api/admin/exchange-rates/preview`

All management endpoints must require administrator authorization.

PUBLIC:

GET `/api/currency/rates`

The public endpoint should expose only the currency information needed for pricing.

Never expose internal administrative details.

Validate all requests server-side.

Use consistent JSON responses.

---

# M9 — INTEGRATE WITH THE GLOBAL PRICING ENGINE

After a successful exchange-rate update:

1. Save the new rate.
2. Preserve its history.
3. Update the active pricing configuration.
4. Invalidate relevant pricing caches.
5. Refresh localized subscription prices.
6. Make updated prices available to new checkout sessions.

Do not modify existing pending payment snapshots.

Do not modify completed payment records.

Do not retroactively change existing subscriptions.

Do not modify manually overridden regional prices.

A change in exchange rates must affect only prices that use automatic conversion.

Ensure all calculations happen server-side.

---

# M10 — ADMIN AUDIT AND SECURITY

Only authorized administrators can modify exchange rates.

Implement:

- Role-based access control.
- Input validation.
- Audit logging.
- Rate update confirmation.
- Historical records.
- Protection against unauthorized modification.
- Protection against duplicate submissions.

Never trust exchange rates submitted by frontend code without validation.

Do not expose database credentials or payment secrets.

All financial calculations must use appropriate decimal precision.

---

# M11 — AUTOMATED TESTING

Test:

## Manual rate updates

- Valid rate update.
- Zero rate rejection.
- Negative rate rejection.
- Invalid currency rejection.
- Duplicate rate handling.
- Historical record creation.
- Admin authorization.

## Bulk updates

- Multiple valid currency updates.
- Invalid row handling.
- Transaction rollback.
- Duplicate currency pair handling.

## Automatic conversion

- Correct conversion.
- Correct currency rounding.
- Manual regional override precedence.
- Manual rate protection.
- Automatic rate synchronization.
- Stale rate handling.

## Subscription integration

- Silver localized pricing.
- Gold localized pricing.
- Platinum localized pricing.
- Rate update refreshes automatic prices.
- Manual regional prices remain unchanged.
- Existing payment snapshots remain unchanged.
- Historical payments remain unchanged.

## Security

- Normal user cannot update exchange rates.
- Unauthenticated visitor cannot update exchange rates.
- Admin can update rates.
- Invalid requests are rejected.

---

# M12 — DOCUMENTATION AND DEPLOYMENT

Create or update:

`docs/EXCHANGE_RATE_MANAGEMENT.md`

`docs/EXCHANGE_RATE_API.md`

`docs/EXCHANGE_RATE_TEST_REPORT.md`

Document:

- Database structure.
- Manual rate management.
- Automatic synchronization.
- Pricing conversion rules.
- Regional overrides.
- Cache invalidation.
- Admin permissions.
- Deployment requirements.

Before deployment:

1. Run type checking.
2. Run linting.
3. Run unit tests.
4. Run integration tests.
5. Run production build.
6. Review migrations.
7. Verify Railway environment configuration.
8. Deploy.
9. Verify admin access.
10. Verify a manual rate update.
11. Verify localized pricing refresh.

Do not reset the production database.

---

# MILESTONE EXECUTION

M0 — Audit existing currency architecture.

M1 — Build admin exchange-rate dashboard.

M2 — Implement manual exchange-rate form.

M3 — Implement bulk rate updates.

M4 — Implement automatic/manual rate controls.

M5 — Implement subscription impact preview.

M6 — Implement exchange-rate history.

M7 — Integrate with global pricing service.

M8 — Implement security and automated tests.

M9 — Deploy and verify.

Do not skip milestone gates.

Use minimal diffs and preserve existing functionality.

FINAL DIRECTIVE:

Build a professional Exchange Rate Management module that gives ScoreDash administrators complete control over currency conversion.

An administrator must be able to update the KES-to-NGN exchange rate, preview the impact on Silver, Gold and Platinum subscriptions, confirm the update, and have all automatically converted regional prices refresh throughout ScoreDash.

Manual regional pricing overrides must remain untouched.

Existing payment records and pending checkout snapshots must never be recalculated.

Start with M0 and proceed incrementally.