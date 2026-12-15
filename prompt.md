# MANDATORY ARCHITECTURAL UPGRADE: SCOREDASH GLOBAL GEOLOCATION AND SITE-WIDE REGIONALIZATION

## OBJECTIVE

Upgrade ScoreDash so that country detection and regional configuration happen automatically whenever a visitor loads the website.

Geolocation must be a foundational application service available to the entire application.

This is NOT a pricing-page-only feature.

Every component, page, form, API and business function that depends on the user's country, currency, timezone, phone format or available payment methods must use the centralized regional configuration.

The system must automatically identify the visitor's country and apply the appropriate regional settings without requiring manual configuration.

Preserve the existing authentication, subscription, payment, admin and match management systems.

Use minimal diffs.

---

# M1 — GLOBAL GEOLOCATION INITIALIZATION

Implement a centralized geolocation initialization service.

Suggested architecture:

`lib/geo/`

- `geo.service.ts`
- `country-config.ts`
- `currency.service.ts`
- `regional-context.ts`
- `geo.types.ts`

Adapt these paths to the existing repository architecture.

## Execution requirements

When a visitor opens any ScoreDash route:

1. Identify the visitor's IP address using trusted server-side request information.
2. Determine their country using a reliable IP geolocation provider.
3. Resolve the country's ISO code.
4. Retrieve the country's regional configuration.
5. Initialize the application's regional context.
6. Make regional settings available to the frontend and backend.
7. Apply the appropriate currency and regional formatting.

This initialization must happen before pricing-dependent content is rendered wherever possible.

Avoid displaying KES temporarily to Nigerian visitors while their localized pricing loads.

Implement server-side regional detection to reduce incorrect initial rendering and currency flicker.

Do not rely exclusively on browser locale or JavaScript geolocation.

Do not require GPS permissions.

Use trusted proxy headers where available. Never trust arbitrary user-supplied IP or country headers.

## Detection fallback hierarchy

Use:

1. Valid saved user country preference.
2. Current IP-based country detection.
3. Existing verified account country, where appropriate.
4. Browser locale as a weak fallback.
5. Configured platform default country and currency.

The system should re-check IP-based location on new visits and sessions.

If a user explicitly selects a different country, preserve that preference until they change it.

A manually selected country must not be silently overwritten by automatic detection on every page navigation.

For authenticated accounts, provide a way to update the saved country preference.

For new visitors, initialize the detected country automatically.

---

# M2 — CENTRALIZED REGIONAL CONFIGURATION

Create a single source of truth for regional information.

Every part of ScoreDash must obtain its regional information through this service.

Each country configuration should support:

- Country name.
- ISO alpha-2 code.
- ISO alpha-3 code.
- Currency code.
- Currency symbol.
- Currency display name.
- Currency decimal precision.
- Currency formatting locale.
- International dialing code.
- Timezone.
- Date format.
- Number format.
- Supported Kora payment methods.
- Regional pricing configuration.
- Country availability status.

Example:

KENYA:
Country: Kenya
Country code: KE
Currency: KES
Symbol: KSh
Dialing code: +254
Timezone: Africa/Nairobi

NIGERIA:
Country: Nigeria
Country code: NG
Currency: NGN
Symbol: ₦
Dialing code: +234
Timezone: Africa/Lagos

GHANA:
Country: Ghana
Country code: GH
Currency: GHS
Symbol: GH₵
Dialing code: +233
Timezone: Africa/Accra

SOUTH AFRICA:
Country: South Africa
Country code: ZA
Currency: ZAR
Symbol: R
Dialing code: +27
Timezone: Africa/Johannesburg

Use maintained country and currency datasets rather than manually maintaining incomplete lists.

Only enable payment countries and currencies supported by the configured Kora merchant account.

Keep country availability separate from country identification.

A visitor may be detected in a country where payments are not yet supported.

In that case, still display appropriate regional information while presenting a clear payment availability message.

---

# M3 — SITE-WIDE REGIONAL CONTEXT

Create a centralized regional context/provider.

Suggested frontend component:

`RegionalProvider`

Expose:

- country
- countryCode
- currency
- currencySymbol
- currencyLocale
- timezone
- dialingCode
- paymentMethods
- detectionSource
- isInitialized
- updateCountry()
- refreshRegion()

All relevant application components must consume this centralized context.

Do not independently detect country inside individual React components.

Do not create separate currency conversion implementations in different pages.

Create reusable utilities:

- formatCurrency(amount)
- formatDate(date)
- formatDateTime(date)
- formatPhoneNumber(number)
- getCountryConfig(countryCode)
- getLocalizedPrice(planId, countryCode)
- getAvailablePaymentMethods(countryCode)

All financial values must be formatted using the active regional configuration.

The backend must remain the authoritative source for financial calculations.

Frontend regional context is for presentation and user experience, not payment authorization.

---

# M4 — REGISTRATION PAGE INTEGRATION

Geolocation must be available before the registration form is initialized.

Update the registration experience.

When a visitor opens `/register`:

Automatically prefill:

- Country.
- Country dialing code.
- Phone number country selection.
- Currency preference where applicable.
- Timezone preference.

Example:

A Nigerian visitor should see:

Country: Nigeria
Phone: +234
Currency: NGN

A Kenyan visitor should see:

Country: Kenya
Phone: +254
Currency: KES

## Registration form requirements

1. Automatically preselect the detected country.
2. Automatically configure the phone input's dialing code.
3. Use appropriate international phone validation.
4. Allow manual country changes.
5. Preserve the selected country when navigating between registration steps.
6. Save the selected country to the user's profile.
7. Save the user's regional preferences.
8. Validate country and phone information on the server.

Do not require users to enter their country manually when it has already been detected.

Do not assume the phone number's country must always match the IP-detected country.

A user must be able to register using a valid international phone number.

The registration country should be treated as a user-confirmed account preference rather than proof of physical residence.

---

# M5 — LOGIN AND AUTHENTICATION INTEGRATION

Regional configuration must remain available throughout login and authentication.

Ensure:

- Login page uses the active regional context.
- Login does not reset currency preferences.
- Login does not overwrite saved country preferences.
- Authenticated user profile loads the saved regional settings.
- Page refresh preserves regional configuration.
- Logout clears authenticated state without breaking visitor geolocation.
- Registration and login redirects preserve regional settings.

Do not modify the underlying authentication architecture unnecessarily.

---

# M6 — HOMEPAGE AND MATCH EXPERIENCE

Apply regional settings throughout the homepage.

Update:

- Pricing sections.
- Subscription cards.
- Date and time displays.
- Match kickoff times.
- Countdown timers.
- Winning history dates.
- Transaction displays.

## Match times

Store match kickoff timestamps in UTC.

Display kickoff times using the visitor's configured timezone.

Example:

A match scheduled for 15:00 UTC should display at the appropriate local time for the visitor.

Do not modify stored match timestamps when displaying regional times.

Keep the original event timestamp consistent across all users.

---

# M7 — SUBSCRIPTION AND CURRENCY INTEGRATION

Every subscription price must use the active country configuration.

Examples:

Kenya:
Silver: KES 200

Nigeria:
Silver: NGN 2,326

The above Nigerian price is an initial configurable regional price.

Apply the same localization to Gold and Platinum.

Use the existing pricing precedence:

1. Administrator-defined country-specific price.
2. Automatically converted price using a valid exchange rate.
3. Explicitly configured fallback pricing.

All subscription pages must retrieve prices from the centralized pricing service.

Apply this to:

- Homepage pricing.
- Subscription page.
- Subscription comparison.
- Checkout.
- User subscription dashboard.
- Admin transaction views.
- Payment history.
- Payment receipts.

Never hardcode localized amounts in frontend components.

Preserve immutable payment snapshots.

---

# M8 — PAYMENT AND KORA INTEGRATION

The active regional configuration must determine the appropriate payment experience.

When a user proceeds to checkout:

1. Resolve the active country.
2. Resolve the supported currency.
3. Retrieve the correct localized plan price.
4. Retrieve payment channels supported by Kora for that country.
5. Validate merchant account availability.
6. Display the available payment methods.
7. Initialize payment using the server-calculated amount and currency.

Examples:

Kenya:
Display supported KES payment options, including M-Pesa where enabled.

Nigeria:
Display supported NGN payment options.

Ghana:
Display supported GHS payment options where enabled.

Never assume every currency supports every payment method.

Do not rely on the country code sent by the frontend.

The backend must validate the actual selected country and payment configuration.

Keep payment reference, currency, amount and country immutable after checkout initialization.

Do not allow country switching to modify an existing pending transaction.

If the user changes country during checkout, cancel or abandon the old checkout safely and create a new payment attempt using the newly calculated regional pricing.

Maintain existing Kora webhook verification and idempotency.

---

# M9 — OTHER LOCATION-DEPENDENT FEATURES

Audit the entire ScoreDash application and identify every feature that depends on country or location.

Apply regional configuration where appropriate.

Examples:

- Registration forms.
- Phone number fields.
- Country selectors.
- Subscription pricing.
- Payment methods.
- Currency formatting.
- Checkout.
- Payment receipts.
- Transaction history.
- User profile.
- Account settings.
- Match kickoff time display.
- Date and time formatting.
- Notification timestamps.
- Regional payment availability.
- Admin customer records.
- Financial reporting.

Do not localize football prediction content itself unnecessarily.

Do not change the underlying financial amount of historical transactions.

Do not assume that country determines language.

Language localization can be introduced separately.

---

# M10 — USER PROFILE AND COUNTRY PREFERENCES

Extend the existing user profile if necessary.

Support:

- Country.
- Country code.
- Currency preference.
- Timezone.
- Phone number.
- Country preference source.

Allow users to change their country and regional preferences through account settings.

When the user changes country:

- Update regional context.
- Refresh localized subscription pricing.
- Refresh supported payment methods.
- Update phone country selection.
- Update regional formatting.
- Persist the preference.

Changing a user's display preference must not retroactively alter previous payments, subscription transactions or account history.

For payment compliance, use the actual verified transaction country and provider requirements where necessary.

---

# M11 — ADMIN CONTROL

Upgrade the admin dashboard with a Regional Settings section.

Administrators must be able to:

- View detected customer countries.
- View customer currency preferences.
- Enable or disable supported countries.
- View supported currencies.
- View supported Kora payment channels.
- Configure country-specific pricing.
- Configure fallback currency.
- View regional payment statistics.
- View exchange-rate status.
- Manage regional pricing overrides.

Provide a searchable country management interface.

Do not expose users' full IP addresses unnecessarily.

Use privacy-conscious geolocation logging.

---

# M12 — PERFORMANCE AND RELIABILITY

The global regionalization system must not slow down every page.

Implement:

- Server-side geolocation.
- Cached country configurations.
- Cached exchange rates.
- Efficient regional context initialization.
- Request deduplication.
- Appropriate cache expiration.
- Graceful fallback.
- Avoidance of repeated geolocation API calls during navigation.

Use an appropriate detection cache.

Do not cache one visitor's country configuration globally in a way that causes other visitors to inherit the wrong country.

Avoid exposing sensitive geolocation information in public cache keys or shared server-rendered responses.

Prevent hydration mismatches.

Ensure the site renders correctly when geolocation services are unavailable.

---

# M13 — SECURITY AND PRIVACY

Country detection must not be used as an authentication mechanism.

Do not treat IP location as proof of identity or residence.

Do not expose raw IP addresses to frontend components.

Do not trust client-supplied country codes for financial transactions.

Use server-side validation for:

- Country.
- Currency.
- Pricing.
- Payment methods.
- Transaction amount.

Minimize storage of geolocation information.

Respect applicable privacy and data-protection requirements.

---

# M14 — AUTOMATED TESTING

Create automated tests for the entire regionalization lifecycle.

## Geolocation tests

- Nigerian visitor detected correctly.
- Kenyan visitor detected correctly.
- Ghanaian visitor detected correctly.
- South African visitor detected correctly.
- Unknown location uses fallback.
- Geolocation provider failure.
- Saved country preference.
- Manual country override.
- New session re-detection.

## Registration tests

- Country prefilled correctly.
- Dialing code selected correctly.
- User can change country.
- International phone number accepted.
- Country saved correctly.
- Registration survives refresh.

## Currency tests

- Correct currency throughout homepage.
- Correct currency throughout registration where relevant.
- Correct subscription pricing.
- Correct checkout amount.
- Correct payment history formatting.
- Correct receipt formatting.
- Correct currency rounding.

## Payment tests

- Country-specific currency.
- Supported Kora channels.
- Unsupported channel rejection.
- Incorrect country rejection where applicable.
- Immutable payment snapshot.
- Successful verification.
- Failed payment.
- Duplicate webhook.

## Regression tests

Verify existing:

- User registration.
- User login.
- Admin login.
- Subscription management.
- Payment verification.
- Match management.
- Free match access.
- Paid match access.
- Session persistence.

---

# M15 — FINAL ACCEPTANCE CRITERIA

The implementation is complete only when:

1. Every new visitor receives automatic country detection when loading ScoreDash.
2. Regional configuration initializes before dependent content renders.
3. The homepage uses the detected country.
4. Registration automatically preselects the appropriate country and phone dialing code.
5. Login preserves regional preferences.
6. Subscription prices use the appropriate local currency.
7. Checkout uses the correct localized amount.
8. Kora payment methods are selected according to supported country and currency combinations.
9. Payment receipts use the transaction's original currency.
10. User dashboards display regional information correctly.
11. Match kickoff times use the user's timezone.
12. Users can manually change their country preference.
13. Country preferences persist across sessions.
14. The backend validates all financial information.
15. Existing authentication and subscription functionality remains intact.
16. Geolocation failure does not prevent users from accessing ScoreDash.
17. The application works on mobile and desktop.
18. All automated tests pass.

FINAL DIRECTIVE:

Geolocation is a global application capability.

Do not implement isolated country detection in individual pages.

Build one centralized, reliable regionalization service and integrate it throughout ScoreDash.

A user from any supported country should experience a locally configured ScoreDash application from the moment they open the website through registration, authentication, subscription purchase, payment, account management and subsequent visits.

Start by auditing the existing implementation and then integrate this architecture incrementally.