# CODEX SYSTEM PROMPT: Redesign ScoreDash Checkout UI Using the Attached Reference Image

## Role

Act as a senior UI/UX engineer and full-stack payment integration engineer.

Redesign the existing ScoreDash subscription checkout page using the attached image as the primary visual reference.

This is a UI and interaction enhancement to the existing payment system. Preserve all existing Kora and Paystack integrations, payment orchestration, country-specific gateway configuration, localized pricing, and subscription functionality.

**Reference image:** Use the image attached to this conversation as the design reference. Inspect it before implementation.

## 1. Design Objective

Recreate the visual structure and interaction style of the reference image.

The entire checkout experience must be contained inside **one unified checkout card**, rather than displaying separate disconnected cards for payment methods, subscription plans, and payment actions.

### Visual design requirements

Use:

- Dark charcoal/near-black background.
- One large rounded checkout container.
- Subtle border around the main card.
- Emerald-green accent color.
- Blue-highlighted active payment selections where appropriate.
- Muted gray inactive selections.
- Rounded subscription plan selection rows.
- Clear typography and spacing.
- Prominent Pay Now button.
- Subtle hover, focus, and selected states.
- Responsive layout for desktop, tablet, and mobile.

Follow the reference image's visual hierarchy:

1. Select Payment Method heading.
2. Payment gateway selection.
3. Available payment channels.
4. Subscription plan selection.
5. Selected subscription summary.
6. Phone number field when required.
7. Pay Now button.
8. Payment security and instruction text.

Do not reproduce the screenshot's sample prices or plan names as hard-coded values. Use the actual subscription plans and regional prices retrieved from ScoreDash.

## 2. Unified Checkout Card

Create one main checkout container.

Everything must be visually grouped inside it:

- Payment gateway selection.
- Payment channel selection.
- Subscription plan selection.
- Selected plan price.
- Phone number input when required.
- Pay Now button.
- Payment instructions.

Do not create separate outer cards for each section.

The individual selectable options can use smaller rounded surfaces inside the main card.

## 3. Payment Gateway Selection

Display the payment gateways available to the user based on the administrator's country-specific configuration.

Examples:

- Paystack.
- Kora.

Only display gateways that are:
- Enabled by the administrator for the user's selected country.
- Supported by the provider for the applicable transaction.
- Properly configured and available.

Use selectable gateway options.

The active gateway must have a clearly visible selected state.

If only one gateway is available, select it automatically.

If multiple gateways are available, allow the user to switch between them.

When the gateway changes, refresh the available payment channels and any provider-specific requirements.

Do not allow a previously selected channel to remain active if it is not supported by the newly selected gateway.

## 4. Payment Channels Below Each Gateway

Immediately below the selected payment gateway, display its available payment channels.

For example, depending on country and actual provider capabilities:

**Paystack**
- Card
- Mobile Money
- Bank Transfer
- USSD

**Kora**
- Card
- Mobile Money
- Bank Transfer
- Other supported channels.

These are examples, not hard-coded availability.

Retrieve the actual channels from the existing provider and country configuration services.

### Channel selection behavior

- If only one channel is available, automatically select it.
- If multiple channels are available, automatically select the first available channel.
- Clearly highlight the active channel.
- Allow users to select another available channel.
- Ensure only one channel is active at a time for a given checkout selection.
- Update the checkout form whenever the selected channel changes.

Use compact rounded selection chips or buttons.

The selected channel should have a clear visual distinction from inactive channels.

Do not display unavailable or unsupported channels.

If the gateway changes, load the new gateway's channels and automatically select the first available channel.

## 5. Subscription Plan Selection

Display all subscription plans inside the same main checkout card.

Use the existing subscription plan records and country-specific pricing engine.

Each plan should appear as a full-width selectable row.

Each row must display:

- Plan name.
- Subscription duration.
- Localized price.
- Currency.

Use the reference image's style:

- Rounded rectangular plan rows.
- Subtle dark-gray background for inactive plans.
- Emerald-green border and suitable highlighted background for the selected plan.
- Price aligned to the right.
- Clear typography.

If there is a recommended plan, use a subtle label without making the layout cluttered.

### Selection behavior

- Automatically select the existing default plan if one is configured.
- Otherwise select the first available plan.
- Allow the user to switch plans.
- Update the selected plan summary and price immediately.
- Never calculate or hard-code plan prices in the frontend.

All amounts must come from the authoritative backend pricing service.

## 6. Selected Subscription Summary

Below the subscription options, display a clear summary of the currently selected plan.

For example:

GET 7-DAY SUBSCRIPTION FOR KES 700

The text must update dynamically when the user selects another plan.

Display the correct localized currency and amount.

Do not use hard-coded currency symbols or prices.

## 7. Conditional Phone Number Input

This is a mandatory functional requirement.

When the selected payment gateway and channel require a customer phone number, display an editable phone number field immediately before the Pay Now button.

Example:

**Phone Number**

[ +254 7XX XXX XXX ]

### Requirements

1. Automatically prefill the field using the user's saved phone number, where available.
2. If no phone number exists, display an appropriate empty input.
3. Allow the customer to edit the number.
4. Allow the customer to enter a different number from the one used during registration.
5. Preserve the edited number while the user remains on the checkout page.
6. Validate the number using the selected country and appropriate international phone-number rules.
7. Display the country calling code and allow editing where appropriate.
8. Provide clear validation errors.
9. Do not force a phone number for channels that do not require one.

### Critical phone number handling

The phone number entered in the checkout field is the authoritative number for that payment attempt.

When the user clicks Pay Now:

- Read the current edited phone number from the checkout form.
- Validate it on the frontend.
- Submit it to the backend.
- Validate and normalize it again on the backend.
- Pass that exact validated number to the selected provider using the provider's documented phone-number field.
- Do not silently replace it with the user's registration phone number.
- Do not silently replace it with a previously saved number.

If the selected provider or channel requires a phone number but none is supplied, prevent payment initialization and show a clear validation message.

If the provider does not support passing a phone number for a particular channel, do not invent an API parameter. Follow its official integration requirements.

### Dynamic field behavior

The phone number field must react to gateway and channel selection.

Examples:

- Selected channel requires a phone number: display the field.
- Selected channel does not require a phone number: hide the field unless another documented requirement applies.
- User switches to another channel: reevaluate the requirement.
- User switches to another gateway: reevaluate the requirement.

Do not clear a customer's manually entered number unnecessarily when switching between channels that share the same phone-number requirement.

## 8. Pay Now Button

Display one prominent Pay Now button below the selected plan summary and any required phone number field.

The button should:

- Be visually prominent.
- Use a gradient inspired by the reference image, such as blue-to-purple.
- Have rounded corners.
- Provide hover and active states.
- Display a loading state during payment initialization.
- Prevent duplicate submissions.
- Be disabled when required information is invalid or missing.

When clicked:

1. Validate the selected gateway.
2. Validate the selected payment channel.
3. Validate the subscription plan.
4. Validate the phone number if required.
5. Submit the selected values to the backend.
6. Let the backend independently validate all payment configuration and pricing.
7. Initialize the payment with the selected provider.
8. Follow the provider's appropriate checkout or payment authorization flow.

The payment request must include the currently selected:
- Provider.
- Channel.
- Subscription plan.
- Country.
- Currency.
- Validated phone number, when applicable.

The frontend must never determine the final payment amount.

## 9. Payment Instructions

Below Pay Now, display concise contextual payment instructions.

Examples:

For a supported mobile-money STK push flow:

"Secure payment via [Provider]. You will receive a payment request on your selected phone number."

For card payments:

"Secure card payment processed by [Provider]."

For bank transfers:

"Follow the secure payment instructions provided by [Provider]."

Instructions must dynamically reflect the selected provider and channel.

Do not promise an STK push or a particular payment flow unless the selected provider and channel actually support it.

## 10. Responsive Design

Desktop:
- Main checkout card centered.
- Reasonable maximum width.
- Comfortable spacing.
- Plan rows displayed full width.

Mobile:
- Main card occupies available screen width.
- Avoid horizontal overflow.
- Payment gateway options wrap or scroll appropriately.
- Channel options wrap into additional rows.
- Plan prices remain visible and aligned.
- Phone number input occupies full available width.
- Pay Now button occupies full width.

Maintain touch-friendly selection controls.

## 11. State Management and Integration

Use the application's existing frontend state-management conventions.

Maintain a consistent checkout state containing:

- Selected gateway.
- Available gateways.
- Selected channel.
- Available channels.
- Selected subscription plan.
- Current localized price.
- Phone number.
- Phone number requirement.
- Checkout loading state.
- Validation errors.

Whenever gateway or channel selection changes, recompute the dependent checkout requirements.

Avoid unnecessary page reloads.

Do not duplicate country detection, payment configuration, exchange-rate conversion, or subscription pricing logic.

Use the existing backend APIs and services.

## 12. Backend and Payment Integrity

This redesign must not weaken payment security.

The backend must independently verify:

- Gateway is enabled for the selected country.
- Channel is enabled and supported.
- Plan exists and is available.
- User is authorized to purchase.
- Currency is supported.
- Price is calculated by the existing pricing engine.
- Phone number is valid when required.

The backend must not trust the frontend's submitted amount, currency, country, provider status, or plan price.

Continue using the existing payment verification, webhook, idempotency, and subscription activation systems.

Preserve immutable transaction snapshots.

## 13. Testing Requirements

Test the following scenarios:

1. Paystack only enabled.
2. Kora only enabled.
3. Both gateways enabled.
4. Only one channel available.
5. Multiple channels available, first channel automatically selected.
6. User switches channels.
7. User switches gateways.
8. Phone number required.
9. Phone number not required.
10. User edits the prefilled phone number.
11. User enters a new phone number.
12. The edited number is the exact validated number sent to the backend and provider adapter.
13. Invalid phone number prevents payment initialization.
14. Unsupported channel is rejected by the backend.
15. Country-specific pricing remains correct.
16. Payment initialization still works.
17. Existing webhook and subscription activation flows remain unchanged.
18. Responsive mobile layout works correctly.

Use mocked provider responses. Do not make live payment charges during testing.

## 14. Implementation Constraints

- Inspect the existing checkout implementation first.
- Use the attached image as the design reference.
- Make minimal, targeted changes.
- Reuse existing components and services where possible.
- Do not rebuild the payment system.
- Do not modify unrelated pages.
- Do not hard-code plans, prices, gateways, channels, or countries.
- Do not introduce duplicate payment logic.
- Preserve all existing Kora and Paystack functionality.
- Preserve authentication and subscription behavior.

## 15. Completion Report

After implementation, report:

1. Files inspected.
2. Files modified.
3. Components created or reused.
4. UI changes implemented.
5. Gateway and channel selection behavior.
6. Phone number handling and validation.
7. Confirmation that the edited number is passed through the payment flow.
8. Tests performed and their results.
9. Any remaining limitations.

Begin by auditing the existing checkout page and payment flow. Then implement the redesign incrementally and verify each requirement before completion.