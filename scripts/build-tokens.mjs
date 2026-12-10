// Generates src/styles/tokens.generated.css from design-system/tokens.json,
// the "Will Sutton" design system's token file. Run: npm run tokens
//
// Every family in tokens.json becomes CSS custom properties named exactly as in
// the system (--accent, --space-8, --dur-slow, --z-rail …). Colour aliases such
// as "{accent}" become var(--accent). Breakpoints are written as a comment,
// because CSS can't read custom properties in @media.
//
// To update: download tokens.json from the design system (Files > project/tokens.json),
// replace design-system/tokens.json, run this script and commit both files.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'design-system/tokens.json');
const out = resolve(root, 'src/styles/tokens.generated.css');

const t = JSON.parse(readFileSync(src, 'utf8'));
const firstTheme = t.color?.themes?.[0]?.id;

/** A token value as CSS: theme maps take the first theme; {alias} becomes var(--alias). */
const css = (value) => {
  const v = typeof value === 'string' ? value : value?.[firstTheme] ?? Object.values(value ?? {})[0];
  if (v == null) throw new Error(`Token value missing: ${JSON.stringify(value)}`);
  return String(v).replace(/\{([^}]+)\}/g, 'var(--$1)');
};
const name = (n) => n.replace(/\./g, '\\.');

const skip = new Set(['name', 'version', 'meta', 'color', 'type', 'breakpoint']);
const lines = [];
const seen = new Set();
const add = (n, v, usage) => {
  if (seen.has(n)) throw new Error(`Duplicate token name: ${n}`);
  seen.add(n);
  lines.push(`  --${name(n)}: ${v};${usage ? ` /* ${usage.replace(/\*\//g, '* /').slice(0, 110)}${usage.length > 110 ? '…' : ''} */` : ''}`);
};

lines.push('  /* ---- colour ---- */');
for (const tok of t.color?.tokens ?? []) add(tok.name, css(tok.value), tok.usage);

for (const [family, group] of Object.entries(t)) {
  if (skip.has(family) || !group?.tokens) continue;
  lines.push('', `  /* ---- ${family} ---- */`);
  for (const tok of group.tokens) add(tok.name, css(tok.value), tok.usage);
}

lines.push('', '  /* ---- type ---- */');
for (const [key, stack] of Object.entries(t.type?.families ?? {})) add(`font-${key}`, stack);
for (const g of t.type?.groups ?? []) {
  for (const s of g.styles ?? []) {
    const fam = s.family ?? g.family;
    add(`type-${s.name}-family`, `var(--font-${fam})`);
    add(`type-${s.name}-size`, s.fontSize);
    if (s.lineHeight != null) add(`type-${s.name}-line`, String(s.lineHeight));
    if (s.fontWeight != null) add(`type-${s.name}-weight`, String(s.fontWeight));
    if (s.letterSpacing != null) add(`type-${s.name}-tracking`, String(s.letterSpacing));
  }
}

const bps = (t.breakpoint?.tokens ?? []).map((b) => ` *   ${b.name.padEnd(10)} ${b.value.padEnd(7)} ${b.usage ?? ''}`).join('\n');

const file = `/* GENERATED from design-system/tokens.json by scripts/build-tokens.mjs. Do not edit by hand.
 * Design system: ${t.name ?? 'unnamed'} (version ${t.version ?? '?'})
 *
 * Breakpoints (use as literals in @media):
${bps}
 */

:root {
${lines.join('\n')}
}
`;

writeFileSync(out, file);
console.log(`Wrote ${seen.size} tokens to ${out.replace(root + '/', '').replace(root + '\\', '')}`);
