# Authorship & Attributions

## Original Work by Christian Ezekiel Carvajal (MIT)

`cec-prompts` is authored and maintained by Christian Ezekiel Carvajal ([@Christian-Carvajal](https://github.com/Christian-Carvajal)) under the MIT License (`Copyright (c) 2026 Christian Ezekiel Carvajal and cec-prompts contributors`, see `LICENSE`). Original components include:
- The zero-dependency Node.js 20+ ESM CLI (`bin/cec-prompts.mjs`), pure-English brain-dump digester (`lib/digest.mjs`), negation-aware intent router (`lib/route.mjs`), multi-stage chain planner, zero-spawn live capability scanner (`lib/env-scan.mjs`), phased `[DMI]` skill bridge (`lib/bridge.mjs`), private local-first overlay engine, static security scanner (`lib/scan.mjs`), deterministic validator (`lib/validate.mjs`), frozen routing evals, and `install-skill` installer.
- Original prompts: `blank-slate-ui`, `responsive-qa`, `brand-tokens`, `launch-audit`, and `video-production`.
- Downstream clones, forks, or adaptations of `cec-prompts` must preserve the MIT copyright notice in `LICENSE` attributing Christian Ezekiel Carvajal alongside the upstream MIT notice below.

## Upstream Attribution: PromptWicket (MIT)

Fifty prompts across 9 categories (marked `"origin": "adapted-promptwicket"` in `catalog.json`) and 4 review exercises in `CASES.md` were adapted and upgraded from [NotKaede-11/PromptWicket](https://github.com/NotKaede-11/PromptWicket) under the MIT License:

```text
MIT License

Copyright (c) 2026 PromptWicket contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Upgrades applied in `cec-prompts` include:
- Standardized `[key: hint]` CLI-fillable slots and zero-em-dash writing hygiene.
- Enhanced web-design prompts with concrete `1440x900` and `390x844` viewport gates, WCAG 2.2 AA numerical checks (`44x44px` touch targets, `4.5:1`/`3:1` contrast), Hallmark anti-AI-slop criteria, and modern native web APIs.
- Structured `intent` routing signals, `tags`, and live-checked `bridge` execution contracts for Antigravity, Codex, Claude Code, and `cec-harness`.
