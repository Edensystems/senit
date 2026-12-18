# CODEX PROMPT: Convert Subscription Benefits into Individual List Items

## Objective

Update the ScoreDash subscription benefits display.

Currently, subscription benefits are stored or returned as a single comma-separated sentence, for example:

"Every day is game day! Check out our daily tips and win big, Access 24 hours Vip Prediction, Expert Football Prediction"

Instead of displaying this as one continuous sentence, split the text using commas as separators and display each benefit as a separate list item.

## 1. Parsing Logic

Implement a reusable benefit-parsing utility.

Requirements:

1. Accept the existing benefit string.
2. Split the string using commas.
3. Trim leading and trailing whitespace from every item.
4. Remove empty items.
5. Preserve the original wording, punctuation, and capitalization.
6. Return an array of individual benefit strings.

Example:

Input:
```text
Every day is game day! Check out our daily tips and win big, Access 24 hours Vip Prediction, Expert Football Prediction
```

Expected output:
```javascript
[
  "Every day is game day! Check out our daily tips and win big",
  "Access 24 hours Vip Prediction",
  "Expert Football Prediction"
]
```

## 2. Frontend Display

Find every relevant subscription benefits display, including:

- Subscription plan cards.
- Checkout subscription summaries, where benefits are displayed.
- Any other customer-facing subscription benefits section.

Render each parsed benefit as an individual list item.

Example:

- Every day is game day! Check out our daily tips and win big
- Access 24 hours Vip Prediction
- Expert Football Prediction

Use the existing ScoreDash design system.

Prefer a clean vertical list with subtle checkmark icons or the existing benefit-list styling.

Ensure proper spacing, alignment, and responsive behavior.

## 3. Data Compatibility

Do not change the existing database structure or migrate existing benefit records unnecessarily.

Continue supporting the current comma-separated string format.

If benefits are already stored as an array, preserve and render that array directly rather than converting it into a string and splitting it again.

Handle:
- Null values.
- Empty strings.
- Leading/trailing commas.
- Consecutive commas.
- Extra whitespace.

## 4. Admin Dashboard Compatibility

Inspect the subscription plan management form.

If the administrator currently enters benefits as a comma-separated string, keep that input format working.

Do not break existing plan creation or editing.

Ensure that newly created and previously saved plans both display their benefits correctly.

Do not introduce an unrelated admin UI redesign.

## 5. Testing

Verify:

1. A single benefit displays correctly.
2. Multiple comma-separated benefits display as separate items.
3. Extra spaces are removed.
4. Empty items are ignored.
5. Existing subscription plans continue working.
6. Admin can still create and edit plans.
7. Array-based benefits, if supported, remain compatible.
8. No subscription prices, durations, or other plan properties are affected.

## 6. Implementation Constraints

- Audit the existing benefits data structure first.
- Reuse existing components where possible.
- Create one reusable parsing utility rather than duplicating split logic across components.
- Make minimal, targeted changes.
- Do not change the database schema unless absolutely necessary.
- Do not alter subscription or payment logic.
- Preserve existing benefit wording.

## Completion Report

Report the files changed, parsing utility created or reused, components updated, and test results.

Begin by inspecting the current subscription benefit data structure and its rendering components, then implement the smallest safe change.