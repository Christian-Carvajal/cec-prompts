[All categories](../../README.md) · [Web design and interaction](README.md)

# Run a multi-viewport live UI QA pass

**Bring** target URL or local preview command, priority user journeys, and interactive states to test.

**Example brief**

> Audit our event calendar web app at localhost before release. Check the day drawer, filter bar, and mobile navigation menu for overflow, clipped controls, broken thumbnails, and focus traps.

## Copy this prompt

Replace the bracketed slots with your material. Leave optional slots blank when they do not apply.

```text
Run a disciplined multi-viewport live UI quality assurance pass on a rendered web page or application. Separate observed defects from source-only hypotheses.

My brief: [brief: Target URL or local preview command, priority user journeys, and interactive states to test]
Constraints and test boundaries: [constraints: Optional read-only rules, auth fixtures, excluded forms, or target viewports]

1. Pin the test matrix and safety limits

Define the exact URLs, interactive states (initial load, open menu or drawer, modal dialog, form validation error, empty state), and viewport matrix: 1440x900 desktop and 390x844 mobile as the mandatory pair (adding 1280x800 or 360x800 when layout density warrants it). Never submit live production forms, trigger real payments, or leak private credentials.

2. Capture and inspect live rendered geometry

Capture and inspect both 1440x900 desktop and 390x844 mobile in live rendered states (initial, open menu/modal, error state); verify zero overflow (`scrollWidth <= clientWidth`), zero broken images (`naturalWidth > 0`), visible keyboard focus return, and zero console errors. Measure interactive touch targets on mobile (`>= 44x44px`), check `100dvh` and sticky bar clipping, and verify contrast on badges, captions, and disabled states.

3. Exercise real controls and keyboard paths

Click, tap, resize, scroll, open and dismiss every overlay, and walk the primary journey using keyboard only (`Tab`, `Shift+Tab`, `Enter`, `Escape`). Confirm focus moves into open dialogs and returns to the triggering control on close. Reload on deep links and test Back navigation. If live browser access is unavailable, stop at static HTML/CSS/JS checks and mark live viewport observations pending.

4. Rank findings by user impact and fix root causes

Group duplicate symptoms that share one CSS or DOM cause. Rank blockers (unclickable control, horizontal overflow, missing asset, focus trap, uncaught console error) ahead of minor alignment polish. When authorized to patch, apply minimal fixes, re-capture the exact failing viewport and state, and prove the regression is gone.

5. Deliverable

A viewport-by-viewport QA report with exact failing selectors, observed metrics, minimal fixes or patch plan, and before/after verification status.

State clearly which checks ran live in a browser versus statically, and list any remaining unverified state honestly.
```

## What a useful answer looks like

> At 390x844, opening the filter sheet caused `scrollWidth` (428px) to exceed `clientWidth` (390px) because `.chip-row` lacked `flex-wrap: wrap`, pushing the Close button off-screen. Wrapping `.chip-row` and clamping `.sheet` to `max-width: 100vw` restored `scrollWidth === 390`, kept all buttons >= 44x44px, and cleared the Escape focus-return test.

Passing desktop checks never guarantees mobile overlays or sticky footers stay usable.

## Why this check matters

Reflow at narrow viewports exposes fixed widths, clipped controls, and horizontal scrollbars that desktop testing misses entirely. Verifying live DOM geometry across open and error states catches real layout breakage before users hit it. [W3C WCAG 2.2 Reflow (1.4.10)](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)
