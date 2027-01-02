# Six ways to check a prompt's answer

Each exercise applies a concrete lesson from a published failure or standard to a fictional review task. Use it to spot what a polished-sounding answer can miss. No external service or real record is needed.

## Design: Will the form keep every digit?

The [GOV.UK Design System team](https://technology.blog.gov.uk/2020/02/24/why-the-gov-uk-design-system-team-changed-the-input-type-for-numbers/) found that browsers could round long numbers when someone pressed an arrow key. A numeric keypad makes an account code easier to enter, but a single changed digit identifies a different account.

**Try it.** In a local test form, enter `001234567890123456`. Press the up arrow, submit, then reopen the record. Compare every digit with the original, including both leading zeros.

Try [redesign](prompts/web-design/redesign.md) or [accessibility](prompts/web-design/accessibility.md).

## Web QA: Does the mobile overlay actually fit?

[W3C WCAG 2.2 Reflow (1.4.10)](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) requires content to reflow without horizontal scrolling at narrow widths, yet filter bars and sheets frequently pass desktop inspection while pushing close buttons off-screen at `390x844`.

**Try it.** Open the navigation drawer and a filter modal at `390x844`, check `document.documentElement.scrollWidth <= document.documentElement.clientWidth`, measure every tap button against `>= 44x44px`, and press Escape to confirm focus returns to the button that opened the overlay.

Try [responsive-qa](prompts/web-design/responsive-qa.md) or [blank-slate-ui](prompts/web-design/blank-slate-ui.md).

## Web Security: Did staging ship missing headers or leaked metadata?

The [OWASP Secure Headers Project](https://owasp.org/www-project-secure-headers/) documents how missing `Content-Security-Policy`, `X-Content-Type-Options`, and `Referrer-Policy` headers leave otherwise clean static sites vulnerable to injection and sniffing, while build folders routinely leak `.env` files or personal emails inside inline JSON-LD.

**Try it.** Inspect `dist/` and `_headers` before deploy. Confirm zero `.env*` or private emails exist in built HTML/JS, confirm `innerHTML` is never interpolated with untrusted input, and verify `robots.txt` matches public vs private intent.

Try [launch-audit](prompts/web-design/launch-audit.md) or [security](prompts/software-engineering/security.md).

## Engineering: What did the tests miss?

Before [Cloudflare's July 2019 outage](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/), automated tests checked which requests a firewall rule allowed or blocked. The rule passed. The tests missed how much processing power it could consume.

**Try it.** Review a release plan for a new search filter. Suppose every result is correct, but processor use climbs from 30% to 95% during a small trial. Can the operator find the threshold for stopping the rollout and the steps to restore the previous filter?

Try [release readiness](prompts/software-engineering/release.md) or [performance](prompts/software-engineering/performance.md).

## Research: Did the question change?

In a [Pew Research Center survey experiment](https://www.pewresearch.org/short-reads/2019/01/29/good-jobs-vs-jobs-survey-experiments-can-measure-the-effects-of-question-wording-and-more/), 60% of one group said local jobs were plentiful. Among those randomly assigned a question about *good* jobs, 48% said so.

**Try it.** Review the headline "Local job availability fell 12 percentage points." Check whether the figures come from different dates or different versions of the same survey. Rewrite the headline so readers can tell which group saw more opportunities and how the questions differed.

Try [conflicting sources](prompts/research/conflict.md) or [experiment design](prompts/data/experiment.md).

## Teaching: Can the learner solve a fresh problem?

In a [randomized physics study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6765278/), students who actively worked on problems scored higher on independent tests even though they felt they had learned less. A confidence rating alone would have favored the lecture.

**Try it.** After a lesson on average speed, hide the worked example. A cyclist travels 6 km in 20 minutes, then rests for 10 minutes. Ask for the average over the full trip and an explanation. A complete answer gives 12 km/h and includes the rest in the half-hour total.

Try [tutoring](prompts/learning/teach.md) or [study planning](prompts/learning/study.md).
