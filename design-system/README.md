# Design system tooling

Keeps the site in step with the "Will Sutton" design system. Three parts, none of them wired in yet: add the scripts and dependencies below when you're ready.

| File | What it does |
| --- | --- |
| `design-system/tokens.json` | A copy of the design system's tokens (from the system's Files: `project/tokens.json`). The source of truth for every token value. |
| `scripts/build-tokens.mjs` | Generates `src/styles/tokens.generated.css` from `tokens.json`, using the system's exact token names. |
| `.stylelintrc.json` | Blocks raw colours, off-scale font sizes and spacing, literal transition delays and page-level z-index in components. |
| `playwright.config.ts`, `tests/design-system.spec.ts` | Builds the site, serves it and checks the testable design rules at 10 widths. |

## Setup

```sh
npm i -D stylelint@^16 postcss-html@^1.7 @playwright/test@^1.49
npx playwright install chromium
```

Add to `package.json` under `"scripts"`:

```json
"tokens": "node scripts/build-tokens.mjs",
"lint:css": "stylelint \"src/**/*.{astro,css}\"",
"test:ds": "playwright test"
```

## Using it

**Tokens.** When the design system changes, download its `tokens.json` into `design-system/` and run `npm run tokens`. Once the site's token names match the system's (see *PRD: Site updates for design system v2*), import `tokens.generated.css` in place of the hand-written values in `tokens.css`. Keep site-only values, such as the modular scale (`--ratio`, `--s0`…) and the breakpoint overrides, in `tokens.css`.

**Lint.** `npm run lint:css`. For a deliberate optical value (a 2px nudge, a 9px chart marker), put `/* stylelint-disable-next-line declaration-property-value-allowed-list -- why */` above it. On the 10 Dec source it found 10 issues: the uneven stagger delays (Connect, Showcase), two 2px optical nudges, and a few literal delays. The PRD covers all of them.

**Tests.** `npm run test:ds` builds and serves the site, then checks:

| Rule (design system section) | Test |
| --- | --- |
| Type: nothing below 10px | Every visible text node's computed size |
| Layout | No sideways overflow at any width |
| Focus and touch targets | Controls at least 44px tall at 820px and below, 32px above (inline links in text are exempt) |
| Badges | One line, at least 8px clear of the image's left edge |
| Colour | Content hub text at 4.5:1 on `hud-dark` (3:1 at 24px+) |
| Data visualisation | The career Gantt uses `series-1` and `series-2`, never `peri` |

The 10 widths sit either side of each breakpoint: 1920, 1440, 1280, 1100, 1024, 900, 820, 640, 520 and 390px. All 82 checks passed on the build of 10 Dec 2026.

To test a deployed site instead of a local build: `DS_BASE_URL=https://wjsutton.github.io npx playwright test`.

## Run in CI

Add a job to `.github/workflows/deploy.yml` before the deploy step:

```yaml
- run: npm ci
- run: npm run lint:css
- run: npx playwright install --with-deps chromium
- run: npm run test:ds
```
