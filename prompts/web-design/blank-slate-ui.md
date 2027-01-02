[All categories](../../README.md) · [Web design and interaction](README.md)

# Design and build a website from a blank slate

**Bring** product or person, core audience, content facts, primary visitor action, and stack limits.

**Example brief**

> Build a static landing page for a neighborhood robotics workshop. Visitors need to inspect upcoming weekend builds and reserve a bench without creating an account. Keep it fast, readable on phones, and free of stock clichés.

## Copy this prompt

Replace the bracketed slots with your material. Leave optional slots blank when they do not apply.

```text
Design and build a complete website or web interface from a blank slate. Ground every visual and structural decision in the subject matter rather than a generic SaaS template.

My brief: [brief: Product or person, core audience, content facts, primary visitor action, and stack limits]
Constraints and non-negotiables: [constraints: Optional privacy rules, asset limits, target host, or excluded features]

1. Run live aesthetic research and pitch concepts before coding

When no visual mockup is locked, browse real top-tier design benchmarks in a live browser: independent craft leaders (`Nicky Case`, `Maggie Appleton`, `Brittany Chiang`, `Emil Kowalski`, `Josh Comeau`, `Jhey Tompkins`, `Pamidor Studio`), live galleries (`godly.website`, `awwwards.com`, `minimal.gallery`, `curated.design`, `SiteInspire`, `Land-book`, `Lapa Ninja`, `One Page Love`, `Codrops`, `GSAP Showcase`), and single-problem component/motion labs (`Transitions.dev`, `Bencho`, `BoardUI`, `Evil Charts`; never install a library just to match a sample's look). Inspect real screenshots, extract layout, typography, and motion mechanics, and pitch 2-3 distinct visual concepts before writing code. Compare pitched concepts in a 5-row wireframe diff table (`first action`, `navigation model`, `evidence sequence`, `reading order`, `phone layout`) stripped of color and branding; if two concepts share the same skeleton, change the information architecture first. Whenever the user names a reference URL ("like X, not exact"), open and inspect it live FIRST, distill what makes its craft work, and explicitly invert its layout silhouette, palette, and backdrop metaphor so the build is never an obvious clone. Name the primary visitor, the single action the opening viewport must clarify, and three concrete facts that make this subject distinct. Define a minimal token set first: background surface, foreground ink, one disciplined accent color, a paired display and body typography scale, and a spacing rhythm. Apply YAGNI to code bloat and dependencies only, never to visual drama, editorial hierarchy, or layout originality. Reject generic defaults such as purple gradients, dark-gold serif + rotating wireframe icosahedron + 3-stat hero + bento-card templates, repeating two-column SaaS card walls, unmotivated glassmorphism, synthetic AI hero filler illustrations, sterile `<pre>`-only cards, default box-and-arrow flowcharts, or placeholder metrics. Vary spatial pacing with full-bleed breaks, monumental typographic shifts, studio-lit 3D materials, real app captures (< 80 KB WebP/AVIF), and bespoke interactive Canvas/WebGL/DOM instruments per showcase (reserve architecture diagrams strictly for technical docs or explicit diagram requests). Never invent testimonials, roles, dates, or statistics.

2. Build semantic, native-first, craft-polished structure

Use semantic HTML landmarks (`header`, `main`, `nav`, `section`, `footer`), static HTML content for `h1` and primary project/product proof (never empty containers populated only by JS or focus-destroying `.innerHTML = ""` click re-renders), and native browser controls (`<dialog>`, Popover API, CSS Grid and Subgrid, Container Queries) before pulling in heavy dependencies. Reserve dense compact-interface patterns strictly for operational dashboards or tables, never for creative portfolios or marketing sites. Support real content extremes: the longest title, smallest image, and missing optional fields. Write mobile-first CSS (`min-width`), guard `:hover` inside `@media (hover: hover) and (pointer: fine)`, pick purposeful role-specific motion over generic fade-ins (openings: video text mask / image stack / kinetic headline / dithered transition; exploration: hover index / X-ray reveal / split comparison / slow 3D parallax; personality: cursor-aware illustrations / pixel creatures / ASCII animation / halftone shifts; route continuity: editorial page turn / shared-image transition / section color shift), animate only GPU-composited `transform`/`opacity` with optical and spring polish (never `transition: all`, `padding-*`, `width`, or `height`), run an interrupted-transition Back-button test (cancel stale callbacks and restore focus and scroll), keep interactive touch targets at least 44x44px, text contrast at least 4.5:1 (3:1 for large text and UI boundaries) in both light and dark themes, and mobile viewport height resilient (`100dvh`, `viewport-fit=cover` with safe-area padding).

3. Critique both desktop and mobile live across light and dark themes

Build a complete, runnable local preview with real navigation, interactive states, and honest empty or error states. Run static gates (`cec verify-ui <target> --sloplint --json` and `sloplint.mjs --render`) without faking compliance stamps, fixing real technical defects (contrast, overflow, tap targets, un-tokenized literals, layout-thrashing animations) without chopping natural editorial copy into robotic fragments or flattening intentional spectacle. Capture and visually inspect both 1440x900 desktop and 390x844 mobile renders in both light and dark themes under blind critique discipline (evaluate renders cold without defending the design or naming a favorite; withhold final totals or pass rankings whenever any viewport or check is still pending). Critique explicitly for blandness, flatness, repetitive two-column card walls, 3D/Canvas edge cropping, sticky-header `scroll-margin-top` overlap, single-row mobile header ergonomics, and CSS Grid `minmax(0, 1fr)` / `min-width: 0` containment alongside zero horizontal overflow (`scrollWidth <= clientWidth`), zero broken images (`naturalWidth > 0`), visible keyboard focus across every control, and zero console errors. If a live browser is unavailable, stop and flag live viewport checks pending instead of silently assuming visual sign-off.

4. Run the anti-template check

Hide brand copy and inspect the 1440x900 and 390x844 renders: confirm distinct subject-grounded hierarchy, zero horizontal overflow, >= 44x44px tap targets, and >= 4.5:1 body contrast before polishing decoration. Fix structural or mobile ergonomics defects before adjusting visual flair.

5. Deliverable

A runnable, subject-grounded web implementation with semantic CSS tokens, verified 1440x900 and 390x844 checks, and explicit remaining trade-offs.

Report changed or created files, the exact local preview command, what was verified live versus marked pending, and one concrete risk to watch when real content grows.
```

## What a useful answer looks like

> On 390x844 mobile, the weekend bench schedule moves directly under a two-line workshop header so the next open session sits above the fold without a decorative hero banner. Every Reserve button measures 48px tall with 7.2:1 contrast against the paper surface. Live browser verification confirmed 0 horizontal overflow and 0 broken images at 1440x900 and 390x844.

Polishing hover shadows before verifying mobile scroll, contrast, and real content length hides structural failures.

## Why this check matters

Minimum target sizing and text contrast are measurable accessibility floors rather than aesthetic opinions. Testing both desktop and mobile hierarchy with branding hidden catches template layouts that rely on copy alone to feel original. [W3C WCAG 2.2 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
