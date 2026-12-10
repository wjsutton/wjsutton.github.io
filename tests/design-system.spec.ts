// Checks the built site against the "Will Sutton" design system's testable rules.
// Each test names the rule it checks. Run: npm run test:ds
import { test, expect, type Page } from '@playwright/test';

/** Widths either side of each breakpoint (bp-wide 1100, bp-mobile 820, bp-chart 640, bp-phone 520). */
const WIDTHS = [1920, 1440, 1280, 1100, 1024, 900, 820, 640, 520, 390];
const PAGES = ['/', '/content/'];

async function open(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: width > 820 ? 900 : 844 });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}

for (const path of PAGES) {
  for (const width of WIDTHS) {
    test.describe(`${path} at ${width}px`, () => {
      test('Type: no visible text is smaller than 10px', async ({ page }) => {
        await open(page, path, width);
        const tooSmall = await page.evaluate(() => {
          const out: string[] = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const text = n.textContent?.trim();
            const el = n.parentElement;
            if (!text || !el) continue;
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (cs.visibility === 'hidden' || cs.display === 'none' || r.width < 2 || r.height < 2) continue;
            if (el.closest('.sr-only, [aria-hidden="true"], [hidden]')) continue;
            const size = parseFloat(cs.fontSize);
            if (size < 10) out.push(`${size}px: "${text.slice(0, 40)}" <${el.tagName.toLowerCase()} class="${el.className}">`);
          }
          return out;
        });
        expect(tooSmall, tooSmall.join('\n')).toEqual([]);
      });

      test('Layout: nothing overflows the page sideways', async ({ page }) => {
        await open(page, path, width);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });

      test('Targets: controls meet target-touch (44px) or target-pointer (32px)', async ({ page }) => {
        await open(page, path, width);
        const min = width <= 820 ? 44 : 32;
        const small = await page.evaluate((min) => {
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('a, button, [role="button"], input, select')) {
            const cs = getComputedStyle(el);
            // An input inside a taller label row is tapped through the row.
            const r = (el.tagName === 'INPUT' && el.closest('label') ? el.closest('label')! : el).getBoundingClientRect();
            if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden') continue;
            if (el.closest('[hidden], .sr-only, [aria-hidden="true"]')) continue;
            // Inline links inside running text are exempt (WCAG 2.5.8).
            if (el.tagName === 'A' && el.closest('p, li:not(.chip)') && cs.display === 'inline') continue;
            // The rule is on the tappable height; wide text links still need a tall enough row.
            if (r.height < min - 0.5) out.push(`${Math.round(r.width)}×${Math.round(r.height)} ${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`);
          }
          return out;
        }, min);
        expect(small, `Smaller than ${min}px:\n${small.join('\n')}`).toEqual([]);
      });

      test('Badges: fit on one line inside their image, with a space-8 margin', async ({ page }) => {
        await open(page, path, width);
        const bad = await page.evaluate(() => {
          const out: string[] = [];
          for (const b of document.querySelectorAll<HTMLElement>('.m-badge')) {
            const r = b.getBoundingClientRect();
            if (r.width === 0 || getComputedStyle(b).display === 'none') continue;
            const host = b.parentElement!.getBoundingClientRect();
            if (host.width === 0) continue;
            const lineH = parseFloat(getComputedStyle(b).fontSize) * 1.5;
            const oneLine = r.height <= lineH + 8 + 2;
            const clearLeft = r.left - host.left >= 8;
            if (!oneLine || !clearLeft) out.push(`"${b.textContent?.trim()}" ${Math.round(r.width)}px in a ${Math.round(host.width)}px host`);
          }
          return out;
        });
        expect(bad, bad.join('\n')).toEqual([]);
      });
    });
  }
}

test('Colour: text on the content hub reaches 4.5:1 on hud-dark (3:1 at 24px+)', async ({ page }) => {
  await open(page, '/content/', 1440);
  const fails = await page.evaluate(() => {
    // Computed colours come back as rgb()/rgba(), or as color(srgb r g b / a) with 0–1 channels (from color-mix()).
    const parse = (c: string) => {
      const n = (c.match(/[\d.]+/g) ?? []).map(Number);
      if (c.startsWith('color(')) return [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1];
      return n;
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ground = [0, 17, 34];
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!n.textContent?.trim() || !el || el.closest('.sr-only, [hidden], .media, .m-ph, [aria-pressed="true"]')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || el.getBoundingClientRect().width === 0) continue;
      const [r, g, b, a = 1] = parse(cs.color);
      const op = parseFloat(cs.opacity) * a;
      const fg = [r, g, b].map((v, i) => v * op + ground[i] * (1 - op));
      const ratio = (lum(fg) + 0.05) / (lum(ground) + 0.05);
      const need = parseFloat(cs.fontSize) >= 24 ? 3 : 4.5;
      if (ratio < need) out.push(`${ratio.toFixed(2)}:1 "${n.textContent.trim().slice(0, 30)}"`);
    }
    return out;
  });
  expect(fails, fails.join('\n')).toEqual([]);
});

test('Charts: the career Gantt uses series-1 and series-2, never the sky and periwinkle pair', async ({ page }) => {
  await open(page, '/', 1440);
  await page.evaluate(() => { location.hash = '#connect'; });
  await page.waitForSelector('#gantt svg rect.seg', { timeout: 15_000 });
  const { fills, series1, series2, peri } = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    const norm = (c: string) => { const d = document.createElement('div'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; };
    const fills = [...new Set([...document.querySelectorAll('#gantt svg rect.seg')].map((r) => norm(r.getAttribute('fill') ?? getComputedStyle(r).fill)))];
    return { fills, series1: norm(css.getPropertyValue('--series-1').trim() || css.getPropertyValue('--accent').trim()), series2: norm(css.getPropertyValue('--series-2').trim()), peri: norm(css.getPropertyValue('--peri').trim()) };
  });
  expect(fills, 'Gantt bars must not use --peri').not.toContain(peri);
  for (const f of fills) expect([series1, series2]).toContain(f);
});
