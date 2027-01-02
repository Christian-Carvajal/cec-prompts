[All categories](../../README.md) · [Web design and interaction](README.md)

# Direct an interaction sequence

**Bring** screen states, purpose, device constraints, and motion budget.

**Example brief**

> The search results panel expands from a compact field. Users often type, clear, reopen, and dismiss it before an animation ends.

## Copy this prompt

Replace the bracketed slots with your material. Leave optional slots blank when they do not apply.

```text
Direct an interaction sequence where motion clarifies cause and continuity without blocking input.

My brief: [brief: Screen states, purpose, device constraints, and motion budget]
Stack and async constraints: [constraints: Optional current framework, asynchronous events, and preferred output]

Direct one meaningful transition

Name the element the eye should follow. Decide which state change is instant, which may animate, and which must wait for data. If only a sketch is provided, use an isolated HTML example with synthetic data. Keep the surrounding interface stable so the effect can be judged on its own.

Describe what the viewer should notice at each state change. Prototype a simple cut first. Add one signature effect only where it improves orientation, picking from concrete role-based treatments rather than generic fade-ins: openings (`video text mask`, `image stack`, `kinetic headline`, `dithered transition`), exploration (`hover index`, `X-ray reveal`, `split comparison`, `slow 3D parallax`), personality (`cursor-aware illustrations`, `pixel creatures`, `ASCII animation`, `halftone shifts`), and route continuity (`editorial page turn`, `shared-image transition`, `section color shift`). Specify trigger, duration, easing, cancellation, focus behavior, touch equivalent, and a `prefers-reduced-motion` equivalent. Prefer GPU-composited `transform` and `opacity` plus native View Transitions or Web Animations API until the effect genuinely requires another renderer.

1. Map transitions and focus

List the stable states and valid transitions, including interrupted ones. Define the focal object and what should remain anchored. Say whether timing should emphasize cause, continuity, or confirmation. Decide which state owns focus, which elements are interactive, and when assistive technology should hear the update. Provide a working static version before enhancement.

2. Benchmark against an immediate cut

Compare the animated transition against a zero-latency cut on both desktop and mobile touch. Keep a direct cut whenever motion adds perceived latency, hides text, steals scroll, or requires an unnecessary dependency without improving comprehension.

3. Specify timing and interruption

Specify a timeline for the hardest transition. Include start and end values, units, easing (or spring stiffness/damping), delay, duration, and behavior on reversal. Explain how a new event cancels stale completion callbacks. Favor `opacity` and `transform` when they preserve layout. If content changes size, explain when measurements happen and how to avoid repeated layout thrashing. Give an explicit non-animated `prefers-reduced-motion` equivalent.

4. Test reversal and recovery

Compare a quick tap, repeated open-close-open, and dismissal during loading. Confirm stale results cannot reopen the panel. Show how disabling motion preserves focus movement, selection, and confirmation. Include a minimal runnable example with the relevant markup and style.

5. Interrupt mid-frame

Run a race between a new input and an old completion. Open, close halfway, reopen, and deliver the first response last. Also test pressing Back mid-transition (including while assets are loading) and verify stale callbacks cancel cleanly while restoring the selected item, focus, and scroll position. The current state owns focus, pending work, and visible data. Make completion handlers ignore obsolete work. Test cancellation when the page is hidden, the route changes, or the component unmounts.

Interrupt a transition while a completion callback is pending. With the Web Animations API, cancel a running animation, account for rejection of its current finished promise and handle only the expected cancellation. In another stack use its documented cancellation signal. Trigger a second transition before the old one settles. Verify that stale completion cannot move focus or commit old data, and that genuine errors still surface. Compare with the immediate cut on a slow device.

6. Implementation and playback evidence

A state table, minimal implementation and a playback checklist covering the busiest moment.

Use a transition table with current state, event, next state, visual response, duration, interruption rule, focus, and reduced-motion response. Include the code that handles the cancellation edge case and name the exact event sequence that proves it.
```

## What a useful answer looks like

> At 0 ms the panel starts opening. Escape arrives at 70 ms and returns focus to search. At 100 ms the visitor opens it again. The first request completes at 190 ms. Its result must never overwrite the second query or dismiss the new panel.

A smooth opening that loses keystrokes or steals focus on close is a defect.

## Why this check matters

A visual reversal can look perfect while leaving a rejected promise or obsolete completion handler behind. MDN documents how cancelling a non-idle animation affects its current completion promise. [MDN on Animation.cancel()](https://developer.mozilla.org/en-US/docs/Web/API/Animation/cancel)
