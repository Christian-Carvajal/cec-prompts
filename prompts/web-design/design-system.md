[All categories](../../README.md) · [Web design and interaction](README.md)

# Extract a design system

**Bring** screens, component source, brand rules, and platform.

**Example brief**

> Two teams use six different buttons, several spacing scales, and inconsistent error colors across checkout and account pages.

## Copy this prompt

Replace the bracketed slots with your material. Leave optional slots blank when they do not apply.

```text
Extract the smallest reusable design system grounded in real screens and component code rather than speculative variants.

My brief: [brief: Screens, component source, brand rules, and platform]
Migration constraints: [constraints: Optional naming conventions and limits on migration]

Find the smallest useful system

Use the screens and component source as evidence. Annotate a dense view and a sparse view with component role, state, and actual value. Identify one change the system should make easy, such as increasing control contrast without altering marketing illustrations. Avoid publishing packages or changing consumers outside the requested scope.

Group repeated decisions by function. Identify near-duplicate colors, spacing, and type styles. Propose a small semantic CSS custom property token set, a concise DESIGN.md contract, component states, and usage boundaries. Map two real screens (at 1440x900 and 390x844) onto it before adding exceptions.

1. Separate roles from coincidences

Inventory actual repeated values and states. Group by purpose before matching appearance. Distinguish a value reused accidentally from a relationship that should stay synchronized. Identify private component tokens, semantic aliases, and base primitives. For example, a destructive action and an invalid input can share a red today but require separate roles. Verify every foreground/background pair against >= 4.5:1 text and >= 3:1 UI contrast.

Before recommending a third-party component library, compare its public props, naming, focus contract, bundle cost, and styling escape hatches against native HTML/CSS (`<dialog>`, Popover, CSS Grid). A similar appearance is insufficient reason for a dependency.

2. Define a minimal component contract

Specify a minimal token tree with names, units, defaults, and a real use. Define the public API of one component, including content limits, keyboard behavior, touch target size (>= 44x44px), and supported combinations of loading, disabled, and error states. State which combinations are invalid. Apply the system to one dense screen and one sparse screen before freezing it.

3. Migrate and check exceptions

Show the migration of a real instance, the legacy alias period, and the point at which an old token can be removed. Provide a small visual regression matrix and a rule for accepting exceptions. Avoid designing unused variants or inventing an unrequested dark theme.

4. Break one proposed abstraction

Find two values that match today but must be able to change independently, and two values that differ only through accidental drift. Simulate a change to the base token. Trace affected consumers and show which ones should remain stable. Split aliases when ownership or behavior diverges.

Before promoting a local pattern, find two real uses and one counterexample. Show which behavior must stay consistent, which states need variation and whether an existing component already solves it. Test busy, disabled, error, focus and high-contrast states. Keep a one-off implementation local when the second use is hypothetical. Identify the evidence that would justify revisiting it.

5. Migration example

Token definitions, reusable component contracts and a migration sequence with the first example.

Show one real migration as old value, new alias, component state, and consuming screen. Include a small code sample using the requested platform and name the cases where consumers must retain a custom value.
```

## What a useful answer looks like

> Suppose a destructive action and an overdue status both use the same red. Give them distinct semantic aliases over one primitive. Changing the action's hover shade must leave the overdue status unchanged. Include that pair in the regression fixture.

Identical current values are insufficient reason to merge tokens with unrelated future uses.

## Why this check matters

GOV.UK asks for evidence of usefulness across teams or services and evidence that a replacement improves on the existing option. A proposed shared component should have a stronger case than two matching colors. [GOV.UK Design System contribution criteria](https://design-system.service.gov.uk/community/contribution-criteria/)
