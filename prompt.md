# CODEX SYSTEM PROMPT: Upgrade ScoreDash Winning History to an Animated, Date-Aware Carousel

## Role

Act as a senior full-stack developer specializing in database-driven interfaces, React animations, and responsive UI design.

Upgrade the existing ScoreDash Winning History section into a slowly animated horizontal carousel that displays actual matches marked as **WON** in the database.

This is an enhancement to the existing application. Preserve the current database architecture, match management system, admin dashboard, and existing visual design.

## 1. Audit Existing Implementation

Before making changes:

1. Inspect the current Winning History component.
2. Inspect the existing matches database model and schema.
3. Identify how administrators mark matches as won.
4. Identify the exact database status or result field representing a winning match.
5. Inspect the existing API endpoints used to retrieve matches and results.
6. Identify how match dates and kickoff times are stored.
7. Determine whether results are stored individually per match or grouped by date.

Reuse the existing database fields and status conventions.

Do not invent a new winning status if the application already has one.

Do not modify the admin match-entry workflow unnecessarily.

## 2. Database Query Requirements

The Winning History must retrieve actual records from the database.

Only include matches that have been explicitly marked as WON according to the existing database status/result field.

Do not include:

- Pending matches.
- Upcoming matches.
- Lost matches.
- Cancelled matches.
- Matches without verified results.
- Matches whose status is unknown.

### Sorting

Retrieve records in descending chronological order, starting with the latest winning results.

The intended sequence is:

1. Yesterday's winning matches, where available.
2. Earlier winning matches.
3. Older winning matches.

If yesterday has no winning matches, automatically retrieve the latest available winning date.

Do not display empty dates as winning history entries.

Use the actual match date, not the date on which an administrator updated the record.

Use the correct timezone conventions already established by ScoreDash.

### Query optimization

- Retrieve only the fields required by the carousel.
- Use database-side filtering and sorting.
- Add pagination or a reasonable result limit.
- Avoid retrieving the entire matches table.
- Use the existing API and database service architecture.

The query should return enough information to render each winning match, including:

- Match ID.
- Home team.
- Away team.
- Match date.
- Match kickoff time, where available.
- Predicted outcome.
- Odds.
- Actual result or score, where available.
- Winning status.

Only display fields that actually exist in the current schema.

## 3. Winning History Layout

Redesign the existing Winning History section as a horizontal animated carousel.

Keep the ScoreDash visual identity:

- Dark background.
- Emerald-green highlights.
- Rounded match cards.
- Clear team names.
- Readable match outcomes.
- Attractive but restrained animations.

The carousel should have:

### Section heading

Winning History

### Dynamic date indicator

Display the date associated with the currently visible match or group of matches.

For example:

WINNING HISTORY

Yesterday — 18 December 2026

As the carousel moves to records from another date, update the displayed date automatically.

Use actual database dates. The example is illustrative.

### Match cards

Each card should display:

- Home team vs Away team.
- Predicted outcome.
- Odds, if available.
- Actual result or score, if available.
- A clear WON indicator.

Do not fabricate scores or match outcomes.

## 4. Automatic Animation

Implement a slow, continuous horizontal movement from left to right.

The movement should be smooth and visually unobtrusive.

Requirements:

- Automatically scroll through winning match cards.
- Move slowly enough for users to read the information.
- Avoid abrupt jumps.
- Avoid unnecessary flashing or bouncing.
- Provide a seamless looping experience when enough records exist.
- Maintain a consistent card size and spacing.

Choose an appropriate animation duration based on the number of cards and total content width.

Do not advance so quickly that users cannot read the match details.

If there are not enough records to create a meaningful continuous carousel, display the available records without artificial duplication or excessive movement.

### Animation direction

The carousel should move horizontally from left to right.

When the end of the available records is reached, continue smoothly from the beginning.

If implementing a seamless loop requires duplicated visual elements, ensure the duplicated elements are not duplicated in the underlying data or accessibility tree.

## 5. Dynamic Date Changes

This is a mandatory requirement.

The displayed date must change as the visible winning matches change.

For example:

- Carousel initially displays matches from 18 December.
- As the carousel moves to matches from 17 December, the date indicator changes to 17 December.
- As it moves to 16 December, the indicator changes to 16 December.

The date indicator must be derived from the actual match date of the currently active or most prominently visible card.

Do not use the current system date as a permanent heading.

Do not simply cycle dates using a timer independently of the displayed cards.

The date and carousel position must remain synchronized.

If multiple matches share a date, display the date once while those matches are the active visible group.

## 6. Animation and Interaction

Implement:

- Smooth automatic movement.
- Pause animation when the user hovers over the carousel on desktop.
- Resume when the pointer leaves.
- Pause or reduce movement when the page is not visible, where supported by the existing architecture.
- Support touch-based horizontal swiping on mobile.
- Allow users to manually navigate through the records.
- Respect the user's reduced-motion accessibility preference.

Ensure that manually interacting with the carousel does not cause sudden jumps or incorrect date indicators.

Use the application's existing animation library if one is already installed.

Do not add a new dependency unless necessary.

## 7. Responsive Design

Desktop:
- Display multiple match cards simultaneously.
- Keep the date indicator clearly visible.
- Use smooth continuous movement.

Tablet:
- Display fewer cards according to available width.
- Maintain readable match details.

Mobile:
- Display appropriately sized cards.
- Avoid horizontal overflow outside the carousel.
- Support touch swiping.
- Keep date and match information readable.

## 8. Data Refresh

The carousel must reflect changes made by administrators.

When a match is marked WON:

- It should become eligible for Winning History.
- It should appear according to its actual match date.
- It should be sorted into the correct chronological position.

When a winning result is corrected or changed:

- Refresh the affected record.
- Remove it if it no longer qualifies as WON.
- Update its displayed details.

Use the existing data-fetching and caching conventions.

If realtime database subscriptions already exist, reuse them where appropriate. Otherwise, use reasonable cache invalidation or periodic refresh without excessive requests.

## 9. Empty and Error States

If no winning matches exist:

Display a clean empty state:

"No winning results available yet."

If data loading fails:

Display a non-disruptive error message and provide a retry mechanism.

While loading, use skeleton cards or the existing loading component.

Do not display hard-coded winning records as fallback content.

## 10. Performance and Accessibility

- Animate using efficient CSS transforms or the existing animation framework.
- Avoid unnecessary React re-renders.
- Avoid continuously updating state on every animation frame.
- Update the active date only when the active visible date changes.
- Keep the carousel accessible to keyboard and screen-reader users.
- Use appropriate labels for manual navigation.
- Respect reduced-motion settings.
- Avoid duplicate accessible announcements from cloned loop elements.

## 11. Testing Requirements

Test:

1. Winning matches are retrieved from the actual database.
2. Only matches marked WON are displayed.
3. Latest winning date appears first.
4. Yesterday's records appear first when available.
5. If yesterday has no wins, the latest available date is used.
6. Records are ordered correctly within dates.
7. The date indicator changes as the visible date changes.
8. Multiple matches on the same date display the same date heading.
9. The carousel moves smoothly from left to right.
10. The carousel loops correctly.
11. Hover pauses animation.
12. Touch scrolling works on mobile.
13. Reduced-motion preferences are respected.
14. Empty and error states work.
15. Newly marked winning matches appear after refresh.
16. Corrected or removed winning records disappear appropriately.
17. Existing match management and subscription functionality remain unchanged.

Use actual database records in integration tests or controlled test fixtures.

## 12. Implementation Constraints

- Inspect before modifying.
- Minimal diffs.
- Reuse existing components and APIs.
- Do not hard-code match data.
- Do not hard-code dates.
- Do not invent scores or odds.
- Do not change how administrators mark matches as WON.
- Do not modify unrelated database fields.
- Do not break existing match history functionality.
- Do not introduce unnecessary dependencies.

## 13. Completion Report

Provide:

1. Existing Winning History architecture.
2. Database fields used to identify winning matches.
3. API or query changes.
4. Files modified.
5. Carousel animation implementation.
6. Date synchronization implementation.
7. Mobile behavior.
8. Tests performed and results.
9. Performance considerations.
10. Any remaining limitations.

Begin with the repository audit. Implement incrementally and verify the database filtering, chronological ordering, animation, and date synchronization before declaring the work complete.