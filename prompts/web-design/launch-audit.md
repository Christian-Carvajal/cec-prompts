[All categories](../../README.md) · [Web design and interaction](README.md)

# Run a pre-launch web security and discoverability audit

**Bring** built web directory or staging URL, hosting platform, public vs private intent, and release constraints.

**Example brief**

> Audit our static portfolio build in dist/ before deploying to Netlify. Confirm security headers, verify no private keys or school email leaked into HTML/JS, and check OpenGraph tags, canonical URLs, robots.txt, and sitemap.xml.

## Copy this prompt

Replace the bracketed slots with your material. Leave optional slots blank when they do not apply.

```text
Run a pre-launch web security, static integrity, and public discoverability audit on a web build or staging deployment before publishing.

My brief: [brief: Built web directory or staging URL, hosting platform, public vs private intent, and release constraints]
Constraints and scope: [constraints: Optional private/noindex requirements, host header syntax, or excluded paths]

1. Verify security headers and secret isolation

Verify response headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy), scan for leaked secrets/unsafe DOM sinks (innerHTML/eval), and confirm canonical/OG/robots/sitemap reachability on the built output before release. Inspect hosting config (`_headers`, `netlify.toml`, `vercel.json`, middleware) and scan the entire deployable folder for forbidden files (`.env*`, `*.key`, `*.pem`, private notes, rubrics, unredacted personal emails or local machine paths).

2. Audit client-side DOM and third-party exposure

Search built HTML and JS for unsafe sinks (`eval`, `new Function`, `document.write`, interpolated `innerHTML`, `dangerouslySetInnerHTML`, unsanitized URL redirects). Verify external links using `target="_blank"` include `rel="noopener noreferrer"` and check whether third-party scripts or fonts leak unnecessary user data or weaken the Content Security Policy.

3. Check discoverability, metadata, and broken assets

If the site is public, verify unique `<title>` and `<meta name="description">`, canonical `<link rel="canonical">`, OpenGraph and social preview image reachability, valid `robots.txt` and `sitemap.xml`, `<html lang>`, viewport meta, and non-empty `alt` text on meaningful images. If the site is private or staging, verify `noindex, nofollow` is enforced instead. Confirm zero broken internal links, zero missing local assets, and clean JS syntax.

4. Separate blockers from post-launch polish

Classify every finding as Blocker (leaked secret, missing CSP/unsafe sink, broken asset, wrong indexability) or Advisory (optional structured data, minor compression savings). Provide exact file-and-line remediation patches for every blocker. Never deploy or push changes without explicit authorization.

5. Deliverable

A pre-launch pass/fail audit covering security headers, secret isolation, DOM safety, asset integrity, and SEO/indexability, with exact remediation steps for every blocker.

Distinguish checks verified on the live host or built files from checks still pending staging header inspection.
```

## What a useful answer looks like

> Blocker 1: `_headers` lacked `Content-Security-Policy` and `X-Content-Type-Options: nosniff`. Blocker 2: `dist/contact.html` exposed an unredacted `.edu` address inside inline JSON-LD. Advisory: `og:image` uses a 2.4 MB PNG that can be compressed to a 95 KB WebP. Both blockers have ready-to-apply patches; live HTTP header check remains pending until staging deploy.

A site that looks clean in local dev can still ship missing security headers, broken social cards, or leaked personal metadata in `dist/`.

## Why this check matters

HTTP security headers provide low-cost, defense-in-depth protection against XSS, clickjacking, MIME sniffing, and referrer leakage, yet they are routinely forgotten until after a public launch. [OWASP Secure Headers Project](https://owasp.org/www-project-secure-headers/)
