// Pure functions: no page, no storage. Tested in test/logic.test.mjs.
export const APP_VERSION = 3; // must match VERSION in sw.js

export const TYPES = {
  white: { n: 'White', hues: [['Pale lemon', '#F4F0C4'], ['Lemon', '#EFE38E'], ['Gold', '#E3BF4A'], ['Amber', '#C98A2B']] },
  rose: { n: 'Rosé', hues: [['Pale pink', '#F6D2C6'], ['Salmon', '#F0A98F'], ['Deep pink', '#DE6E7E']] },
  orange: { n: 'Orange', hues: [['Light gold', '#E8BE62'], ['Amber', '#D98A35'], ['Deep amber', '#B4611F']] },
  red: { n: 'Red', hues: [['Purple', '#4B0B3A'], ['Ruby', '#861A36'], ['Garnet', '#8C2B2B'], ['Tawny', '#9A4B27']] },
};
export const STRUCT = [
  { k: 'sweet', n: 'Sweetness', w: ['Bone dry', 'Just off-dry', 'Medium', 'Sweet', 'Very sweet'], ask: 'Pinch your nose. Is there still sugar?' },
  { k: 'acid', n: 'Acidity', w: ['Flat', 'Soft', 'Fresh', 'Crisp', 'Piercing'], ask: 'How long does your mouth water?' },
  { k: 'tannin', n: 'Tannin', w: ['None', 'Light', 'Some grip', 'Firm', 'Fierce'], ask: 'How dry do your gums feel?' },
  { k: 'alcohol', n: 'Alcohol', w: ['Barely there', 'Light', 'Medium', 'Warm', 'Hot'], ask: 'Is there warmth as you swallow?' },
  { k: 'body', n: 'Body', w: ['Like water', 'Light', 'Medium', 'Full', 'Like cream'], ask: 'Skimmed milk, whole milk or cream?' },
];
export const FINISH = ['Under 5 seconds', '5 to 10 seconds', 'Over 10 seconds'];
export const QUALITY = [['balance', 'Balance', 'nothing sticks out'], ['length', 'Length', 'the flavour lasts'], ['intensity', 'Intensity', 'the aromas are clear'], ['complexity', 'Complexity', 'there are several layers']];
export const VERDICT = ['Simple or flawed', 'Sound everyday wine', 'Good', 'Very good', 'Outstanding'];
export const AROMAS = [
  ['Citrus and orchard', 'primary', ['Lemon', 'Lime', 'Grapefruit', 'Green apple', 'Pear', 'Quince']],
  ['Stone and tropical fruit', 'primary', ['Peach', 'Apricot', 'Melon', 'Lychee', 'Passion fruit', 'Pineapple']],
  ['Red fruit', 'primary', ['Strawberry', 'Raspberry', 'Red cherry', 'Sour cherry', 'Cranberry']],
  ['Black fruit', 'primary', ['Blackcurrant', 'Blackberry', 'Black cherry', 'Plum', 'Blueberry']],
  ['Flowers', 'primary', ['Rose', 'Violet', 'Jasmine', 'Orange blossom', 'Honeysuckle']],
  ['Herbs and spice', 'primary', ['Bell pepper', 'Cut grass', 'Mint', 'Dried herbs', 'Black pepper', 'White pepper', 'Liquorice', 'Olive', 'Sea salt']],
  ['From the cellar', 'secondary', ['Butter', 'Bread', 'Vanilla', 'Toast', 'Clove', 'Coconut', 'Smoke', 'Chocolate']],
  ['From time', 'tertiary', ['Leather', 'Tobacco', 'Forest floor', 'Mushroom', 'Dried fig', 'Honey', 'Hazelnut', 'Petrol', 'Tar']],
];

export const NOTE = { name: '', place: '', year: '', type: 'red', hue: 1, depth: 2, aromas: [], sweet: 1, acid: 3, tannin: 3, alcohol: 3, body: 3, finish: 1, quality: [], like: 0, text: '' };
export const blankNote = () => ({ ...NOTE, aromas: [], quality: [] });

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);
const list = (v) => (Array.isArray(v) ? v : []);
const ids = (v) => [...new Set(list(v).filter((x) => typeof x === 'string' && x.length < 60))];
const SMELLS = new Set(AROMAS.flatMap((a) => a[2]));

/** Any stored or imported note becomes a complete, valid one. */
export function cleanNote(o) {
  o = o && typeof o === 'object' ? o : {};
  const type = Object.hasOwn(TYPES, o.type) ? o.type : 'red', out = { ...NOTE, type };
  out.name = str(o.name, 120); out.place = str(o.place, 120); out.year = str(o.year, 10); out.text = str(o.text, 2000);
  out.hue = int(o.hue, 0, TYPES[type].hues.length - 1, 1); out.depth = int(o.depth, 1, 3, 2);
  out.aromas = ids(o.aromas).filter((a) => SMELLS.has(a));
  for (const { k } of STRUCT) out[k] = int(o[k], 1, 5, NOTE[k]);
  out.finish = int(o.finish, 0, 2, 1); out.like = int(o.like, 0, 5, 0);
  out.quality = ids(o.quality).filter((q) => QUALITY.some(([k]) => k === q));
  if (typeof o.id === 'string' && /^[a-z0-9]{1,30}$/.test(o.id)) out.id = o.id;
  if (Number.isFinite(o.at)) out.at = o.at;
  return out;
}
export function normalize(o) {
  o = o && typeof o === 'object' ? o : {};
  return {
    done: ids(o.done), tasted: ids(o.tasted), veg: o.veg === true,
    notes: list(o.notes).map(cleanNote).filter((n) => n.id && n.at),
    draft: o.draft ? cleanNote(o.draft) : null,
  };
}
export const makeBackup = (S, now) => JSON.stringify({ app: 'wine-appreciation', version: APP_VERSION, saved: new Date(now).toISOString(), data: normalize(S) }, null, 1);
export function readBackup(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('That file is not a backup from this app.'); }
  if (j?.app !== 'wine-appreciation' || !j.data) throw new Error('That file is not a backup from this app.');
  return normalize(j.data);
}

export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase();
/** Every word typed must appear somewhere in the text. */
export const matches = (q, text) => { const t = fold(text); return fold(q).split(/\s+/).every((w) => t.includes(w)); };

// Standing in the house, by lessons finished.
const STANDING = [[0, 'Guest of the house'], [3, 'Amateur, in the old and honourable sense'], [10, 'Connoisseur'], [18, 'Keeper of the keys'], [26, 'Cellar master'], [32, 'Grand master of the cellar']];
export const standing = (n) => STANDING.findLast(([x]) => n >= x)[1];
export const toNext = (n) => { const s = STANDING.find(([x]) => x > n); return s ? { need: s[0] - n, name: s[1].split(',')[0] } : null; };

/** Share of a unit's lessons finished, 0 to 1. */
export const progress = (lessons, done) => (lessons.length ? lessons.filter((l) => done.includes(l.id)).length / lessons.length : 0);
export const nextLesson = (lessons, done) => lessons.find((l) => !done.includes(l.id)) || null;
export const minutes = (l) => Math.max(2, Math.round(JSON.stringify(l.b).split(/\s+/).length / 170) + 1);

export function shuffle(a, rnd = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Questions store the right answer first; this mixes the options and says where it went. */
export const mixQuestion = ([q, opts, why], rnd) => { const o = shuffle(opts, rnd); return { q, opts: o, right: o.indexOf(opts[0]), why }; };

/** Grapes whose usual profile is closest to a note. Structure counts most, shared aromas help. */
export function resemble(note, grapes, max = 3) {
  if (note.type !== 'red' && note.type !== 'white') return [];
  const W = [1.2, 1.1, note.type === 'red' ? 1.3 : 0, 0.8, 0.8], v = STRUCT.map((s) => note[s.k]);
  const pool = grapes.filter((g) => g.col === note.type), smells = (g, a) => g.aromas.some((b) => fold(b).startsWith(fold(a)));
  // an aroma few grapes have, such as petrol, says more than a common one
  const worth = Object.fromEntries(note.aromas.map((a) => [a, 1 + 1.6 / Math.max(1, pool.filter((g) => smells(g, a)).length)]));
  return pool.map((g) => {
    const shared = note.aromas.filter((a) => smells(g, a));
    return { g, shared, score: shared.reduce((t, a) => t + worth[a], 0) - g.s.reduce((t, x, i) => t + W[i] * Math.abs(x - v[i]), 0) };
  }).sort((a, b) => b.score - a.score).slice(0, max);
}
