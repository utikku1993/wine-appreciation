import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../app/js/logic.js';
import { UNITS, LESSONS } from '../app/js/course.js';
import { GRAPES } from '../app/js/grapes.js';
import { REGIONS } from '../app/js/regions.js';
import { STYLES, DISHES, KINDS, GLOSSARY } from '../app/js/table.js';
import { ICONS, RARITY } from '../app/js/icons.js';
import { PHOTO, PHOTOS } from '../app/js/photos.js';

const sets = { l: LESSONS, g: GRAPES, r: REGIONS, s: STYLES, d: DISHES, i: ICONS };
const has = (ref) => { const [k, id] = ref.split('/'); return !!sets[k]?.some((x) => x.id === id); };

test('ids are unique', () => { for (const [k, l] of Object.entries(sets)) assert.equal(new Set(l.map((x) => x.id)).size, l.length, k); });
test('every link in the text leads somewhere', () => {
  const text = JSON.stringify([LESSONS, GRAPES, REGIONS, STYLES, DISHES, ICONS]);
  const found = [...text.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
  assert.ok(found.length > 50);
  for (const f of found) assert.ok(has(f), f);
});
test('cross-references exist', () => {
  for (const g of GRAPES) { for (const r of g.regions) assert.ok(has(`r/${r}`), `${g.id} ${r}`); for (const x of g.like) assert.ok(has(`g/${x}`), `${g.id} ${x}`); }
  for (const r of REGIONS) for (const g of r.grapes) assert.ok(has(`g/${g}`), `${r.id} ${g}`);
  for (const s of STYLES) for (const g of s.grapes) assert.ok(has(`g/${g}`), `${s.id} ${g}`);
  for (const d of DISHES) { assert.ok(KINDS.includes(d.kind)); for (const w of d.w) assert.ok(has(w[2]), `${d.id} ${w[2]}`); }
  for (const i of ICONS) { assert.ok(has(i.grape), i.id); assert.ok(RARITY[i.rank - 1]); }
});
test('grape profiles are complete', () => { for (const g of GRAPES) { assert.equal(g.s.length, 5); assert.ok(g.s.every((v) => v >= 1 && v <= 5), g.id); assert.ok(['red', 'white'].includes(g.col)); if (g.col === 'white') assert.equal(g.s[2], 1, g.id); } });
test('lessons are complete', () => {
  for (const l of LESSONS) {
    assert.ok(UNITS.some((u) => u.id === l.u), l.id); assert.ok(l.k.length >= 3 && l.q.length >= 2, l.id);
    for (const q of l.q) { assert.equal(q.length, 3, l.id); assert.equal(new Set(q[1]).size, 4, `${l.id}: ${q[0]}`); assert.doesNotMatch(q.flat().join(' '), /\*/); }
    for (const b of l.b) if (b[0] === 'table') for (const r of b[2]) assert.equal(r.length, b[1].length, `${l.id} ${r[0]}`);
  }
  const order = LESSONS.map((l) => UNITS.findIndex((u) => u.id === l.u)); assert.deepEqual(order, [...order].sort((a, b) => a - b));
});
test('glossary is in order', () => { const t = GLOSSARY.map((g) => g[0]); assert.deepEqual(t, [...t].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))); });
test('every photo in use is credited and belongs to a page', () => {
  const keys = [...LESSONS.map((l) => l.ph), ...LESSONS.flatMap((l) => l.b.filter((b) => b[0] === 'fig').map((b) => b[1])), ...['g', 'r', 's', 'd', 'i'].flatMap((k) => sets[k].map((x) => `${k}-${x.id}`))];
  assert.deepEqual(Object.keys(PHOTO).filter((k) => !keys.includes(k)), []); // a page without one shows a drawing
  for (const [k, p] of Object.entries(PHOTO)) { assert.ok(p.by && p.lic && p.page.startsWith('https://commons.wikimedia.org/'), k); assert.ok(PHOTOS.includes(p.src) && PHOTOS.includes(p.small), k); }
});
test('stored data is repaired, never trusted', () => {
  assert.deepEqual(L.normalize(null), { done: [], tasted: [], veg: false, notes: [], draft: null });
  const n = L.cleanNote({ type: 'constructor', hue: 99, sweet: 'x', aromas: ['Lemon', '<b>', 'Lemon'], quality: ['balance', 'no'], id: '<x>' });
  assert.equal(n.type, 'red'); assert.equal(n.hue, 1); assert.equal(n.sweet, 1); assert.deepEqual(n.aromas, ['Lemon']); assert.deepEqual(n.quality, ['balance']); assert.equal(n.id, undefined);
});
test('backup round trip', () => {
  const S = L.normalize({ done: ['look'], tasted: ['riesling'], veg: true, notes: [{ id: 'a1', at: 5, name: 'X', type: 'white', acid: 5 }] });
  assert.deepEqual(L.readBackup(L.makeBackup(S, 0)), S);
  assert.throws(() => L.readBackup('{}'), /not a backup/); assert.throws(() => L.readBackup('nope'), /not a backup/);
});
test('search ignores accents, case and apostrophes', () => { assert.ok(L.matches('semillon', 'Sémillon')); assert.ok(L.matches("nero d'avola", 'Nero d’Avola')); assert.ok(L.matches('', 'x')); assert.ok(!L.matches('red zzz', 'Red')); });
test('mixed questions keep track of the right answer', () => { for (const l of LESSONS) for (const q of l.q) { const m = L.mixQuestion(q); assert.equal(m.opts[m.right], q[1][0]); assert.equal(m.opts.length, 4); } });
test('a textbook note is recognised', () => {
  for (const id of ['nebbiolo', 'riesling', 'gewurztraminer', 'gamay', 'cabernet-sauvignon']) {
    const g = GRAPES.find((x) => x.id === id), known = new Set(L.AROMAS.flatMap((a) => a[2]));
    const n = { ...L.blankNote(), type: g.col, aromas: g.aromas.filter((a) => known.has(a)) }; L.STRUCT.forEach((s, i) => { n[s.k] = g.s[i]; });
    assert.equal(L.resemble(n, GRAPES)[0].g.id, id);
  }
  assert.deepEqual(L.resemble({ ...L.blankNote(), type: 'rose' }, GRAPES), []);
});
test('a telling aroma outweighs small differences in structure', () => { assert.equal(L.resemble({ ...L.blankNote(), type: 'white', acid: 5, aromas: ['Lime', 'Petrol'] }, GRAPES)[0].g.id, 'riesling'); });
test('standing rises to the top with the last lesson', () => { assert.equal(L.standing(0), 'Guest of the house'); assert.equal(L.toNext(LESSONS.length), null); assert.notEqual(L.toNext(LESSONS.length - 1), null); assert.equal(L.progress([], []), 0); });
