# Security Policy

## Local-First & Zero-Telemetry Guarantee

`cec-prompts` runs 100% offline and locally using Node.js 20+ standard library APIs (`"dependencies": {}`). It sends zero network requests, collects zero telemetry, and keeps private prompt overlays strictly inside `.gitignore`d local directories (`local/` or `~/.cec/prompts/`).

## Supported Versions

| Version | Supported |
| :--- | :---: |
| `1.1.x` | Yes |
| `< 1.1.0` | Upgrade to latest |

## Reporting a Vulnerability

Please do **not** open public GitHub Issues for security vulnerabilities (such as `<user_brief>` delimiter breakouts, local overlay path traversal, or Unicode smuggling bypasses).

Instead, submit a private report via **GitHub Security Advisories** (`Security -> Advisories -> Report a vulnerability`) with:
- Affected command or module (`lib/*.mjs`)
- Minimal reproduction input
- Expected vs observed output

We will acknowledge reports and ship a fix paired with a regression test in `tests/prompts.test.mjs`.
