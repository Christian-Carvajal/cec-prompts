[All categories](../../README.md) · [Web design and interaction](README.md)

# Extract live brand tokens and design constraints

**Bring** target URL or local build, brand goals, and the new product or surface that will consume the tokens.

**Example brief**

> Extract the color palette, typography scale, border radii, and spacing rhythm from our existing marketing site so our new docs portal feels related without copying its promotional layout.

## Copy this prompt

Replace the bracketed slots with your material. Leave optional slots blank when they do not apply.

```text
Extract live computed brand tokens and layout constraints from an existing web surface or approved reference set, then translate them into a reusable token contract.

My brief: [brief: Target URL or local build, brand goals, and the new product or surface that will consume the tokens]
Constraints and exclusions: [constraints: Optional licensing limits, contrast minimums, or elements that must diverge]

1. Measure computed values instead of guessing

Inspect computed styles on real rendered elements (body text, headings, surfaces, borders, primary and secondary buttons, links, focus rings, form inputs) at desktop and mobile widths. Record exact font families, font weights, sizes, line heights, letter spacing, hex or OKLCH color values, radii, shadows, and container max-widths. If live inspection is blocked or only screenshots exist, label every extracted value as an estimate pending computed inspection.

2. Separate primitives from semantic roles

Audit computed styles on a live target (never guessing from a static screenshot), map primitives to semantic CSS custom properties, and prove one deliberate departure so the resulting DESIGN.md serves the new content instead of cloning the reference. Separate raw primitives (`--color-ink-900`) from semantic roles (`--surface-page`, `--text-primary`, `--border-subtle`, `--accent-action`). Check foreground/background pairs against 4.5:1 body text contrast and 3:1 UI contrast; flag any upstream contrast failures instead of copying them blindly.

3. Document rhythm, density, and deliberate departures

Capture how the reference handles content density, vertical spacing, image framing, and narrow-screen reflow. Name at least three rules to carry forward and two explicit departures required by the new product's actual tasks (for example, tighter table density or stronger focus indicators).

4. Emit a drop-in token contract

Produce clean, copy-ready CSS custom properties (`:root { ... }`) plus a compact `DESIGN.md` usage guide showing which token governs each component state (default, hover, active, focus-visible, disabled, error). Avoid inventing unused theme toggles or speculative tokens.

5. Deliverable

A verified CSS custom property block, a concise DESIGN.md token contract with contrast notes, and an explicit borrow-versus-depart table.

Keep every measured value traceable to the inspected element or clearly flagged as pending live DOM verification.
```

## What a useful answer looks like

> Computed styles on the marketing homepage showed `#6b7280` muted copy on `#f8fafc` (4.6:1 pass), while the secondary badge `#94a3b8` on `#ffffff` measured 2.5:1 (fail). The extracted `--text-muted` token preserves the cool slate hue but darkens to `#475569` (7.5:1) for the documentation portal, and drops the 72px hero display size in favor of a compact 32px technical heading scale.

Blindly copying upstream hex codes often imports low-contrast accessibility bugs into a new product.

## Why this check matters

CSS custom properties let teams separate raw visual primitives from semantic component roles so contrast fixes or surface updates happen cleanly in one place without breaking unrelated views. [MDN on Using CSS custom properties](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascading_variables/Using_CSS_custom_properties)
