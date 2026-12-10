# PRD: Design system consistency fixes for wjsutton.github.io

| | |
| --- | --- |
| **Owner** | Will Sutton |
| **Status** | Ready for implementation (open questions resolved 10 Dec 2026) |
| **Date** | 10 December 2026 |
| **Source of truth** | The "Will Sutton" design system: 6 core colours plus an alternative blue; text sizes 10, 11, 12, 15 and 17px plus five heading styles on the 1.5 modular scale; spacing 4, 8, 12, 14, 16 and 22px; Saira and Saira Semi Condensed; 14px corner cut |
| **Scope** | `src/styles/`, `src/components/`, `src/pages/`, `src/layouts/Base.astro`, `src/scripts/gantt.ts` |

## 1. Summary

The site has a token file (`src/styles/tokens.css`), but most of the styling skips it. Colours, font sizes, spacing, label tracking and motion are mostly hard-coded in components. As a result:

1. The approved palette can't be rolled out by editing `tokens.css` alone, because about 60 colour values are literals.
2. The type and spacing scales have drifted well beyond the approved steps.
3. Several components are copy-pasted in two places and have already started to differ.

This PRD lists each issue with evidence, the required change and acceptance criteria.

## 2. Goals and non-goals

**Goals**

- Every colour, text size and spacing value comes from a token that matches the design system.
- Changing a value in `tokens.css` changes it everywhere, including the D3 chart and the browser `theme-color`.
- Shared patterns exist once.
- No text is smaller than 10px.

**Non-goals**

- No visual redesign, new sections or new content.
- No light theme.
- Layout-level fluid values (`--edge`, `--rail`, section padding `clamp()`s) stay as they are, apart from being named as layout tokens where they're reused.

## 3. Findings and requirements

Priority: **P0** blocks the palette update. **P1** is a visible inconsistency. **P2** is clean-up.

### P0-1. The palette doesn't match the approved colours

`tokens.css` still has the old values:

| Token in code | Current | Approved | Note |
| --- | --- | --- | --- |
| `--hud-dark` | #040b1c | **#001122** | |
| `--hud-mid` | #0a1a38 | **#001133** | Currently unused (0 references) |
| `--hud-card` | #081430 | **#001133** | Used 5 times; same role as `--hud-mid` |
| `--paper` | #faf7f2 | **#ffffee** | |
| `--accent` | #5cc2f2 | **#55bbee** | |
| `--peri` | #a9b6e6 | **#aabbee** | |
| `--frame-hi` | #d6e4ff | **#ddddff** | |
| `--accent-2` | #2f7fc1 | **#2f7fc1** (approved as the alternative blue) | Never used as a token, but its literal appears twice (see P0-2) |

The derived tints (`--muted`, `--muted-stronger`, `--frame`, `--rule`, `--rule-strong`) are written as `rgba()` of the old colours, so they won't follow the change.

**Requirements**

- Update the six base colours to the approved values.
- Merge `--hud-card` into `--hud-mid` (#001133) and update its 5 references (Backdrop, Media, Showcase ×3).
- Derive every tint from its base token, for example `--muted: color-mix(in srgb, var(--paper) 55%, transparent)`.
- Keep `--accent-2` (#2f7fc1) as the approved alternative blue, and replace its two literals with the token (see P0-2). It's 4.47:1 on `--hud-dark`, so it's for gradients, tints and text 24px or larger only.

**Acceptance criteria**

- `tokens.css` holds exactly the six approved base colours and `--accent-2`, plus tints derived from them with `color-mix()`.
- Changing `--accent` in one place changes every blue on the site, including the tints.

### P0-2. About 60 hard-coded colours bypass the tokens

| Literal | Count | What it really is | Where |
| --- | --- | --- | --- |
| `rgba(3,9,24,…)` | 17 | An extra navy (#030918) that isn't in the palette | Showcase, index, Backdrop scrims |
| `rgba(4,11,28,…)` | 14 | The old `--hud-dark` | Brand, NavRail, HubCard, Showcase |
| `rgba(4,14,36,…)` | 3 | A third navy (#040e24) | Backdrop left scrim |
| `rgba(2,7,20,…)` | 1 | A fourth navy (#020714) | Backdrop grade |
| `rgba(92,194,242,…)` | 8 | The old `--accent` | NavRail, HubCard, Showcase, Media, Backdrop |
| `rgba(47,127,193,…)` | 2 | `--accent-2` (approved) | NavRail gradient, Backdrop grade |
| `rgba(214,228,255,…)` | 2 | The old `--frame-hi` | Showcase `.feat`, `.tile` |
| `rgba(250,247,242,0.07)` | 1 | The old `--paper` | Connect gantt grid |
| `'#5CC2F2'`, `'#A9B6E6'` | 2 | The old accent and peri | `scripts/gantt.ts` line 5 (`COLOR`) |
| `#040B1C` | 1 | The old hud-dark | `layouts/Base.astro` line 53 (`theme-color` meta) |

Black shadows and vignettes (`rgba(0,0,0,…)`, 9 uses) and the scanline white are fine as effects, but should still be named.

**Requirements**

- Replace every literal with a token, or with `color-mix()` on a token.
- Merge the four scrim navies into `--hud-dark`, with alpha. Add named scrim tokens if they help, for example `--scrim-strong` and `--scrim-soft`.
- `gantt.ts` reads its colours from CSS at draw time: `getComputedStyle(document.documentElement).getPropertyValue('--accent')`, and the same for `--peri`.
- Set `theme-color` to #001122, and keep it in step with `--hud-dark` (a shared constant or a comment pointing to it).

**Acceptance criteria**

- Searching `src/components`, `src/pages` and `src/scripts` for `#[0-9a-f]{3,8}` and for `rgba(` with non-black channels returns nothing. The only exceptions are documented effect values.

### P1-3. Text sizes are off the approved scale

The approved sizes are 10, 11, 12, 15 and 17px, plus five heading styles on the 1.5 modular scale:

| Style | Token | Desktop | Under 820px | Line height | Used by |
| --- | --- | --- | --- | --- | --- |
| `display` | `--s3` | 57.375px | about 29px | 1 | content.astro `h1` |
| `heading-1` | `--s2` | 38.25px | about 23px | 1.1 | Intro `.i-h`, Connect `.c-h` |
| `heading-2` | `--s1` | 25.5px | about 19px | 1.2 | Connect `.c-h3`, mobile `.sec-title` |
| `lead` | `--s1` | 25.5px | about 19px | 1.35 | Intro `.i-sub`, Connect `.w-sub` |
| `item-title` | `--s-half` | 20.82px | about 18px | 1.2 | Showcase `.st-title` |

The code uses 13 different hard-coded sizes on top of these:

| Size | Where | Problem |
| --- | --- | --- |
| **7px** | HubCard `.m-ph .label` (≤820px) | Too small to read |
| **8px** | Media `.m-badge` | Too small to read (uppercase, on peri) |
| **9px** | Media `.m-ph .label`; HubCard `.cap` (≤820px) and `.m-ph .label` (≤520px) | Too small to read |
| 11.5px | Connect `.g-label` (gantt) | Off scale |
| 13px | Connect `.g-dur` | Off scale |
| 14px | HubCard `.cap` when hovered | Off scale |
| 16px | Media `.m-ph b` | Off scale |
| 22px | Showcase `.f-media .m-ph b`, `.f-more b` | Off scale |
| 17px | content.astro `.search input` | On scale, but hard-coded, so it stays 17px on mobile while body text drops to 15px |

**Requirements**

- Add size tokens to `tokens.css`, for example `--text-10`, `--text-11`, `--text-12`, `--text-15` and `--text-17`, alongside the modular `--s*` scale for headings.
- Give each heading style a shared class (for example `.t-display`, `.t-h1`, `.t-h2`, `.t-lead`, `.t-item`) that sets size, line height and tracking, and use it instead of local `font-size` and `line-height` pairs. The line heights in the table are the approved ones.
- Map each off-scale size to the nearest token. Sizes below 10px go up to 10px. For the badge, follow P1-7, which is based on rendering tests.
- Use `var(--s0)` for the search input.

**Acceptance criteria**

- Every `font-size` in components is a `var()`, or a `clamp()` built from tokens.
- No rendered text is below 10px at any breakpoint.

### P1-4. The label style is fragmented

The global `.label` sets 10px with 0.22em tracking, but most uses override it:

- **Sizes:** 11px in `.cta`, `.go`, `.chip`, `.count`, `.back`, `.search .label` and `.scroll-cue`; 9px and 7px in placeholders; 8px in the badge.
- **Tracking:** four different values for the same uppercase label: 0.22em (2 uses), 0.2em (7), 0.16em (3) and 0.1em (gantt axis).
- **Font family:** `.c-sub`, `.social`, `.g-when`, `.g-axis` and `.m-badge` re-declare `font-family: var(--font-label)` and uppercase instead of using `.label`.

**Requirements**

- Define three variants:
  - `.label`: 10px, 0.22em, for tags and meta.
  - `.label--action`: 11px, 0.2em, for CTAs, chips, back links and the count.
  - `.label--badge`: 10px, weight 600, 0.16em, on a solid fill (see P1-7).
- Use one of the three everywhere. Remove the local overrides of size, tracking and family.

**Acceptance criteria**

- `letter-spacing` on uppercase labels takes one of three values (0.22, 0.2 or 0.16em). Nav (0.08em) and caption (0.08em) are their own type styles.
- No component re-declares `font-family: var(--font-label)` together with `text-transform: uppercase`.

### P1-5. There are no spacing tokens

`tokens.css` defines no spacing scale. Components use **31 different px values** for gap, padding and margin. The approved steps are 4, 8, 12, 14, 16 and 22px; 8px was added because it's the most common value in the code (12 uses).

Examples where the drift is visible:

- Showcase `.thumbs` has a 22px row gap but a 20px column gap.
- The hub card caption padding is 28px top, while the Showcase thumb caption (`.t-cap`) is 26px.
- The brand stack gap is 9px, and NavRail padding is 9px 30px 9px 14px.
- Card details stack 8px apart, and the Showcase text stack is 10px.

**Requirements**

- Add `--space-4`, `--space-8`, `--space-12`, `--space-14`, `--space-16` and `--space-22` to `tokens.css`.
- Inside components, use only these tokens (and `--cut`).
- Move page-level values (40, 48, 56, 84, 96, 116, 140px and the `clamp()`s) into named layout tokens rather than literals.
- Map near-misses to the nearest step: 6, 7 and 9px go to 8px; 10px goes to 8 or 12px; 18 and 20px go to 16 or 22px; 24px goes to 22px. Check each visually.

**Acceptance criteria**

- Component `gap`, `padding` and `margin` values are tokens. Any remaining literal is commented with its reason.

### P1-6. Duplicated components have drifted apart

| Pattern | Copy A | Copy B | Drift |
| --- | --- | --- | --- |
| Triangle-marker list | `Intro.astro` `.i-list` | `Connect.astro` `.w-list` | Identical CSS kept in two places |
| Intro grid and photo | `index.astro` `.intro-wrap`, `.w-photo` | `Connect.astro` `.w-intro`, `.w-photo` | Photo `max-height` 64vh vs 70vh |
| Inline link underline | Connect `p a`: offset 3px | Intro `.i-role a`: 4px; `.i-welcome a`: 6px | Three offsets. Showcase `.cta` uses `border-bottom` instead |
| Caption over media | HubCard `.cap` | Showcase `.t-cap` | Padding 28 vs 26px; line height 1.3 vs 1.35; gradient 0.95→0.6 at 60% vs 0.95→0.7 at 55%; 2-line clamp vs 1-line ellipsis |
| Active frame glow | HubCard hover: inset 40px, 0.18 | Showcase `.feat`: ring + 40px, 0.18; `.tile[aria-current]`: ring + 30px, 0.22 | Three versions of one state |
| Visually hidden | Global `.sr-only` | Showcase `.sec-title`; Connect `.gantt > [data-ssr]` | Bespoke copies of `.sr-only` |

**Requirements**

- Move the marker list, the intro block, the inline link, the media caption and the frame's active state into shared classes in `global.css`, or into components.
- Pick one value for each difference above. Suggested: 70vh photo, 4px underline offset (6px for the end-of-section CTA), and one caption treatment with the line clamp as a modifier.
- Replace the bespoke hidden styles with `.sr-only`.

**Acceptance criteria**

- Each pattern is defined once.
- The visual check (section 5) shows no difference between the home page and hub versions of the same element.

### P1-7. Badges don't fit in small thumbnails (tested)

Only one item has a badge today: "Iron Viz 2022 · Champion" on "Closing the Youth Literacy Gap", the first data viz item. `Media.astro` renders it wherever the item's media appears:

- the featured image
- the desktop thumbnail column (`.tile`)
- the mobile swipe cards (`.f-card`)
- the content hub grid (`HubCard`, already hidden at 820px and narrower)

**How it was tested:** the badge was rendered in Chromium with the site's own Saira Semi Condensed 600 woff2 and the site's own container sizes (`--H` and `--thumb-w` from `Showcase.astro`, the 5-column hub grid, the feed card width). It was measured at 15 screen sizes from 1920×1080 down to 320×568. A pass means the badge fits on one line with at least 9px clear on its left (matching its 9px inset on the right), and stays clear of the thumbnail caption.

**Results** (`room` = space left of the badge; it needs to be 9px or more)

| Screen | Thumbnail width | Current: 8px | 10px, full text | 10px, "Iron Viz Champion" |
| --- | --- | --- | --- | --- |
| 1920×1080 | 307px | Pass | Pass | Pass |
| 1440×900 | 230px | Pass | Pass | Pass |
| 1366×768 | 210px | Pass | Pass | Pass |
| 1280×720 | 194px | Pass | Pass (18px) | Pass |
| 1100×800 | 164px | **Fail** (2.5px) | **Fail** (wraps) | Pass |
| 1024×768 | 152px | **Fail** (wraps) | **Fail** (wraps) | Pass |
| 900×700 | 131px | **Fail** (wraps) | **Fail** (wraps) | **Fail** (wraps) |

| Screen | Hub card width | Current: 8px | 10px, full text |
| --- | --- | --- | --- |
| 1280px and wider | 222–226px | Pass | Pass |
| 1100×800 | 193px | Pass | Pass (17px) |
| 1024×768 | 179px | Pass | **Fail** (3px) |
| 900×700 | 156px | **Fail** (wraps) | **Fail** (wraps) |

- **Mobile swipe cards** (223–360px wide): the full text at 10px passes at every phone and tablet size tested.
- **Featured image:** always far wider than the badge, so it passes.
- **Key finding:** the badge already fails in the desktop thumbnail column today, at 8px, on any screen 1100px wide or narrower. It covers the full width of the thumbnail. So raising it to 10px doesn't create the problem, but shortening the text alone doesn't fix it either: even "Iron Viz Champion" wraps at 900px. Using the 0.2em CTA tracking makes it worse (the short text then fails from 1100px).

**Requirements**

- Set the badge to `.label--badge`: Saira Semi Condensed 600, 10px, 0.16em, `--peri` fill, `--hud-dark` text, padding `--space-4` × 7px.
- Keep the full text "Iron Viz 2022 · Champion".
- Hide the badge in the desktop thumbnail column (`.tile .m-badge { display: none; }`). The thumbnail already has a caption, and the same badge shows on the featured image when that item is selected, which is the default for this item.
- Hide the badge on hub cards at 1100px and narrower, extending HubCard's current 820px rule.
- Keep badge text to 24 characters or fewer. Note this in `CONTENT.md` next to the `badge` field.

**Acceptance criteria**

- At 1920, 1440, 1280, 1100, 1024 and 900px wide, no badge wraps or touches the left edge of its image.
- The badge is visible on the featured image and on mobile cards at every size.
- No badge text is smaller than 10px.

### P2-8. Unused tokens and fonts

- **Unused tokens:** `--hud-mid` (fixed by P0-1), `--rule` and `--s-2`. `--accent-2` is defined but only ever used as a literal.
- **Unused font weights:** `global.css` imports Saira **300** and **600**, but no rule uses them. Weight 600 appears once, on `.m-badge`, which uses Saira Semi Condensed. Removing the two imports saves about 27 KB of woff2, plus their woff fallbacks.

**Requirement**

- Remove the unused tokens and font imports, or start using them deliberately.

### P2-9. Responsive scaling only partly works

- At 820px or narrower, `--ratio` and `--s0` shrink, but the hard-coded px sizes from P1-3 don't.
- The 520px breakpoint (content.astro, HubCard) isn't listed in the breakpoint comment in `tokens.css`.

**Requirements**

- Once P1-3 is done, check that every text size follows the mobile scale or is deliberately fixed.
- Add 520px to the documented breakpoints.

### P2-10. Motion, layering and line height have no scales

- **Durations:** 13 different values (0.2, 0.22, 0.24, 0.25, 0.3, 0.35, 0.45, 0.5, 0.55, 0.6, 0.7, 0.8 and 0.9s). `index.astro` `.screen` also uses a literal `cubic-bezier(0.6, 0, 0.4, 1)` next to the `--ease-out` and `--ease-io` tokens.
- **z-index:** 12 different values (−1, 0, 1, 2, 3, 4, 5, 7, 10, 20, 30, 31, 32).
- **Line heights:** 12 different values, including 1.3 and 1.35 for the same caption.

**Requirements**

- Add duration tokens (for example `--dur-fast` 0.2s, `--dur-base` 0.3s and `--dur-slow` 0.5s), plus a named ease for screen transitions.
- Add a short layer scale (backdrop, content, card-raised, sticky, rail, overlay, brand, burger).
- Tie line heights to the text styles.

### P2-11. Focus rings vary

The global rule is a 2px `--accent` outline at 3px offset. Exceptions:

- `.search` uses offset 0.
- `.feed` uses offset −2px.
- Gantt bars use a 1.5px `--paper` stroke.

**Requirement**

- Keep the exceptions only where the outline would be clipped, and comment why.
- Make the gantt focus stroke `--accent`, 2px.

### Note: italics are disabled globally

`global.css` sets `font-style: normal !important` on every element, so `<em>` and `<cite>` can never be italic. If this is intentional, document it in the design system. Emphasis is currently weight 500 in `--paper`.

## 4. Suggested order of work

1. **P0-1 and P0-2 together:** update the palette and remove the literals. This is the visible change.
2. **P1-3, P1-4 and P1-7:** text sizes, labels and badges.
3. **P1-5:** spacing.
4. **P1-6:** shared components.
5. **P2 items** as clean-up.

## 5. QA checklist

- [ ] Screenshots at 1440, 1100, 820, 640, 520 and 375px, before and after, for the home page (each section) and `/content`. Expected differences are only the palette shift and the off-scale fixes.
- [ ] Gantt bars and key use the new accent and peri.
- [ ] Badge check from P1-7 at 1920, 1440, 1280, 1100, 1024 and 900px, and on a phone.
- [ ] The mobile browser chrome colour matches the new page background.
- [ ] Keyboard focus is visible on the nav, cards, chips, search, CTAs and gantt bars.
- [ ] Contrast on #001122: `--paper` about 18:1, `--muted-stronger` about 10:1, `--accent` about 8.8:1, `--muted` about 5.6:1. Chip pressed state (#001122 on #55bbee) is about 8.8:1.
- [ ] Reduced-motion still disables the Ken Burns zoom, the scroll cue and the section transitions.
- [ ] `tests/career.test.ts` still passes, and the build succeeds.

## 6. Decisions

Resolved with Will on 10 December 2026:

1. **`--accent-2` (#2f7fc1):** kept as the approved alternative blue. Added to the design system for gradients, tints and text 24px or larger.
2. **8px spacing:** approved as a step (`--space-8`).
3. **Heading sizes:** approved as text styles: `display`, `heading-1`, `heading-2`, `lead` and `item-title` (see P1-3).
4. **Badge at 10px:** tested by rendering (see P1-7). It fits on the featured image, mobile cards and hub cards wider than 1100px. It needs hiding in the desktop thumbnail column and on hub cards at 1100px and narrower. The thumbnail column already fails today at 8px.
