import * as L from './logic.js';
import * as DB from './db.js';
import { UNITS, LESSONS } from './course.js';
import { GRAPES } from './grapes.js';
import { REGIONS } from './regions.js';
import { STYLES, DISHES, KINDS, GLOSSARY } from './table.js';
import { ICONS, RARITY } from './icons.js';
import { PHOTO } from './photos.js';

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const by = (l) => Object.fromEntries(l.map((x) => [x.id, x]));
const B = { l: by(LESSONS), g: by(GRAPES), r: by(REGIONS), s: by(STYLES), d: by(DISHES), i: by(ICONS) };
const nameOf = (ref) => { const [k, id] = ref.split('/'), x = B[k]?.[id]; return x?.n || x?.t || ''; };
/** Course text: **bold**, *italic* and [text](g/id) links. */
const rich = (s) => esc(s).replace(/\[([^\]]+)\]\(([a-z]\/[a-z0-9-]+)\)/g, '<a href="#$2">$1</a>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');

// ---------- state ----------
let S = L.normalize({});
let ex = { kind: 'icons', q: '', f: '' };
let pf = { q: '', kind: '' };
let quiz = null; // { items, i, picked, score }
let asked = {}; // lesson id -> mixed questions and answers, for this visit
const scrolls = {};
const save = (...keys) => DB.save(Object.fromEntries(keys.map((k) => [k, S[k]]))).catch(() => toast('Could not save. This device may be out of space.'));
let persistAsked = false;
const persist = () => { if (!persistAsked) { persistAsked = true; navigator.storage?.persist?.().catch(() => {}); } };
const toggle = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

// ---------- pieces ----------
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}
function confirmTap(b) {
  if (b.classList.contains('armed')) return true;
  const html = b.innerHTML; b.classList.add('armed'); b.textContent = 'Tap again to confirm';
  setTimeout(() => { if (b.isConnected && b.classList.contains('armed')) { b.classList.remove('armed'); b.innerHTML = html; } }, 3500);
  return false;
}
let gid = 0;
/** A glass seen from above. The wine is paler at the rim, as it is on a real tasting mat. */
function glass([rim, core], fill = 1, cls = '') {
  const id = `w${++gid}`, r = fill > 0 ? 14 + 24 * Math.sqrt(fill) : 0;
  return `<svg class="glass ${cls}" viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="${id}"><stop offset=".55" stop-color="${core}"/><stop offset="1" stop-color="${rim}"/></radialGradient></defs>
    <circle class="g-bowl" cx="50" cy="50" r="46"/>${r ? `<circle cx="50" cy="50" r="${r.toFixed(1)}" fill="url(#${id})"/><path class="g-shine" d="M${(50 - r * 0.62).toFixed(1)} ${(50 - r * 0.38).toFixed(1)}a${(r * 0.73).toFixed(1)} ${(r * 0.73).toFixed(1)} 0 01${(r * 0.45).toFixed(1)}-${(r * 0.31).toFixed(1)}"/>` : ''}<circle class="g-rim" cx="50" cy="50" r="46"/></svg>`;
}
const dot = (hue) => `<svg class="dot" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="${hue}"/></svg>`;
const BLANK = '<span class="noimg" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7.5 3.5h9c1.500 6-.5 10-4.500 10s-6-4-4.500-10zM12 13.500v7M8.500 20.500h7M7 8.500h10"/></svg></span>';
const img = (key, big, alt = '') => { const p = PHOTO[key]; return p ? `<img src="${esc(big ? p.src : p.small)}" alt="${esc(alt)}" width="${p.w}" height="${p.h}" ${big ? '' : 'loading="lazy" '}decoding="async">` : BLANK; };
const link = (u, t) => (/^https?:\/\//.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t));
const credit = (key) => { const p = PHOTO[key]; return p ? `<p class="credit">${link(p.page, 'Photo')}: ${esc(p.by)}, ${link(p.licurl, p.lic)}</p>` : ''; };
const banner = (key, alt) => `<div class="banner">${img(key, true, alt)}<button class="back" data-act="back" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button></div>`;
const chip = (act, v, label, on, extra = '') => `<button type="button" class="chip" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}"${extra}>${label}</button>`;
const card = (href, key, name, sub, mark = '') => `<li><a class="card" href="#${href}"><span class="pic">${img(key)}</span><b>${esc(name)}</b><small>${mark}${esc(sub)}</small></a></li>`;
const find = (id, q, label) => `<div class="find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg><input type="text" inputmode="search" id="${id}" aria-label="${label}" placeholder="${label}" value="${esc(q)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></div>`;
const refs = (l) => `<div class="tags">${l.map((x) => `<a class="tag" href="#${x}">${esc(nameOf(x))}</a>`).join('')}</div>`;
const sec = (h, body) => `<section class="section"><h2>${h}</h2>${body}</section>`;

// ---------- learn ----------
const inUnit = (u) => LESSONS.filter((l) => l.u === u.id);
const lessonRow = (l) => `<li><a class="item" href="#l/${l.id}"><span class="pic">${img(l.ph)}</span><span class="grow"><b>${esc(l.t)}</b><small>${L.minutes(l)} min${S.done.includes(l.id) ? ', finished' : ''}</small></span>${S.done.includes(l.id) ? '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>' : ''}</a></li>`;
function learn() {
  const n = S.done.filter((id) => B.l[id]).length, next = L.nextLesson(LESSONS, S.done);
  const up = L.toNext(n), today = ICONS[Math.floor(Date.now() / 864e5) % ICONS.length];
  return `<header class="cellar">${img('l-oak', true)}<div class="label"><h1>The Cellar Book</h1><p class="cru">Grand cours classé</p>
    <ol class="mat">${UNITS.map((u, i) => { const l = inUnit(u), f = L.progress(l, S.done); return `<li><button data-act="unit" data-v="${u.id}" aria-label="Unit ${i + 1}, ${esc(u.t)}, ${Math.round(f * l.length)} of ${l.length} lessons finished">${glass(u.c, f)}<span>${esc(u.t)}</span></button></li>`; }).join('')}</ol>
    <p class="standing"><b>${L.standing(n)}</b>${n === 0 ? 'Seven glasses await. Each fills as you finish its lessons.' : up ? `${n} of ${LESSONS.length} lessons. ${up.need} more to become ${esc(up.name.toLowerCase())}.` : 'All seven glasses are full.'}</p>
    ${next ? `<a class="btn primary" href="#l/${next.id}">${n ? 'Continue' : 'Begin'}: ${esc(next.t)}</a>` : '<a class="btn primary" href="#quiz">Test yourself</a>'}</div></header>
  <section class="wrap today"><h2>Today, from the icons</h2><ul class="reserve">${iconCard(today)}</ul></section>
  <div class="wrap">${UNITS.map((u, i) => `<section class="unit" id="u-${u.id}" tabindex="-1"><div class="unit-head">${glass(u.c, 1, 'mini')}<div><h2>${i + 1}. ${esc(u.t)}</h2><p>${esc(u.d)}</p></div></div><ul class="list">${inUnit(u).map(lessonRow).join('')}</ul></section>`).join('')}
  <section class="section"><h2>Test yourself</h2><p>Ten questions, drawn from ${n ? 'the lessons you have finished' : 'the whole course'}.</p><a class="btn" href="#quiz">Start a quiz</a></section></div>`;
}
function block(x) {
  if (typeof x === 'string') return `<p>${rich(x)}</p>`;
  const [k, a, b] = x;
  if (k === 'h') return `<h2>${rich(a)}</h2>`;
  if (k === 'list') return `<ul class="bul">${a.map((i) => `<li>${rich(i)}</li>`).join('')}</ul>`;
  if (k === 'table') return `<div class="scroll" tabindex="0" role="region" aria-label="Table: ${esc(a.filter(Boolean).join(', '))}"><table><thead><tr>${a.map((h) => (h ? `<th scope="col">${esc(h)}</th>` : '<td></td>')).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${rich(c)}</td>` : `<th scope="row">${rich(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  if (k === 'fig') return PHOTO[a] ? `<figure>${img(a, true)}<figcaption>${rich(b)}</figcaption>${credit(a)}</figure>` : '';
  if (k === 'try') return `<aside class="try"><h2>Try this</h2><p>${rich(a)}</p></aside>`;
  if (k === 'colours') return `<div class="scale">${['white', 'red'].map((t) => `<div><h3>${L.TYPES[t].n}, young to old</h3><ul>${L.TYPES[t].hues.map(([n, h]) => `<li>${glass([h, h], 1)}<span>${n}</span></li>`).join('')}</ul></div>`).join('')}</div>`;
  return '';
}
const question = (x, i, act, picked) => `<fieldset class="q"><legend>${esc(x.q)}</legend>${x.opts.map((o, j) => `<button type="button" class="opt${picked == null ? '' : j === x.right ? ' right' : j === picked ? ' wrong' : ''}" data-act="${act}" data-i="${i}" data-j="${j}"${picked == null ? '' : ' disabled'}>${esc(o)}</button>`).join('')}${picked == null ? '' : `<p class="why" role="status"><b>${picked === x.right ? 'Correct.' : `It is “${esc(x.opts[x.right])}”.`}</b> ${esc(x.why)}</p>`}</fieldset>`;
function lesson(l) {
  const u = UNITS.find((x) => x.id === l.u), next = LESSONS[LESSONS.indexOf(l) + 1], done = S.done.includes(l.id);
  const a = (asked[l.id] ??= { items: l.q.map((q) => L.mixQuestion(q)), picked: [] });
  return `<article>${banner(l.ph)}<div class="wrap read">${credit(l.ph)}<h1>${esc(l.t)}</h1><p class="muted">Unit ${UNITS.indexOf(u) + 1}, ${esc(u.t.toLowerCase())}. ${L.minutes(l)} minutes.</p>
    ${l.b.map(block).join('')}
    <section class="section"><h2>Remember</h2><ul class="bul">${l.k.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></section>
    <section class="section" id="check"><h2>Check yourself</h2>${a.items.map((x, i) => question(x, i, 'answer', a.picked[i])).join('')}</section>
    <div class="stack">${done ? `<p class="muted">You have finished this lesson. <button class="textbtn" data-act="undo">Mark as unfinished</button></p>${next ? `<a class="btn primary" href="#l/${next.id}">Next: ${esc(next.t)}</a>` : '<a class="btn primary" href="#learn">Back to the course</a>'}` : `<button class="primary" data-act="finish">${next ? 'Finish and go to the next lesson' : 'Finish the course'}</button>`}</div></div></article>`;
}
function startQuiz() {
  const pool = LESSONS.filter((l) => S.done.includes(l.id)), from = pool.length >= 4 ? pool : LESSONS;
  quiz = { items: L.shuffle(from.flatMap((l) => l.q.map((q) => ({ ...L.mixQuestion(q), l: l.id })))).slice(0, 10), i: 0, picked: null, score: 0, missed: [] };
}
function quizPage() {
  if (!quiz) startQuiz();
  const { items, i, picked, score } = quiz;
  if (i >= items.length) return `<div class="wrap title"><h1>${score} out of ${items.length}</h1></div><div class="wrap"><p>${score === items.length ? 'A clean sheet.' : score >= 7 ? 'Strong. Revisit the ones you missed.' : 'Worth another look at these lessons.'}</p>
    ${quiz.missed.length ? `<h2>Read again</h2><ul class="list">${[...new Set(quiz.missed)].map((id) => lessonRow(B.l[id])).join('')}</ul>` : ''}<div class="stack"><button class="primary" data-act="requiz">Ten more questions</button><a class="btn" href="#learn">Back to the course</a></div></div>`;
  return `<div class="wrap title head"><h1>Question ${i + 1} of ${items.length}</h1><a class="btn ghost" href="#learn">Stop</a></div><div class="wrap read"><progress max="${items.length}" value="${i}" aria-label="Questions answered"></progress>${question(items[i], i, 'quiz-pick', picked)}${picked == null ? '' : `<button class="primary wide" data-act="quiz-next">${i + 1 === items.length ? 'See your score' : 'Next question'}</button>`}</div>`;
}

// ---------- explore ----------
const EX = { icons: 'Icons', grapes: 'Grapes', regions: 'Regions', styles: 'Styles', words: 'Glossary' };
const AREAS = ['Europe', 'Americas', 'Oceania', 'Africa', 'Asia'];
function exploreList() {
  const { kind, q, f } = ex; let html, n;
  const has = (...t) => L.matches(q, t.flat().join(' '));
  if (kind === 'icons') {
    const l = ICONS.filter((x) => has(x.n, x.place, x.line, x.about, nameOf(x.grape)));
    n = l.length; html = `<ul class="reserve">${l.map(iconCard).join('')}</ul>`;
  } else if (kind === 'grapes') {
    const l = GRAPES.filter((g) => (!f || (f === 'tasted' ? S.tasted.includes(g.id) : g.col === f)) && has(g.n, g.line, g.aromas, g.regions.map((r) => B.r[r].n)));
    n = l.length; html = `<ul class="grid">${l.map((g) => card(`g/${g.id}`, `g-${g.id}`, g.n, S.tasted.includes(g.id) ? `${g.col === 'red' ? 'Red' : 'White'}, tasted` : g.col === 'red' ? 'Red' : 'White', dot(g.hue))).join('')}</ul>`;
  } else if (kind === 'regions') {
    const l = REGIONS.filter((r) => (!f || r.area === f) && has(r.n, r.c, r.line, r.climate, r.grapes.map((g) => B.g[g].n)));
    n = l.length; html = `<ul class="grid">${l.map((r) => card(`r/${r.id}`, `r-${r.id}`, r.n, `${r.c}, ${r.climate.toLowerCase()}`)).join('')}</ul>`;
  } else if (kind === 'styles') {
    const l = STYLES.filter((s) => has(s.n, s.line, s.ex, s.about));
    n = l.length; html = `<ul class="grid">${l.map((s) => card(`s/${s.id}`, `s-${s.id}`, s.n, s.temp, dot(s.hue))).join('')}</ul>`;
  } else {
    const l = GLOSSARY.filter((g) => has(g)); n = l.length;
    html = `<dl class="gloss">${l.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
  }
  $('#found').innerHTML = n ? html : '<p>Nothing matches. Try one word, such as a place, a grape or an aroma.</p>';
  $('#n').textContent = kind === 'grapes' ? `${n} of ${GRAPES.length} grapes. You have tasted ${S.tasted.filter((x) => B.g[x]).length}.` : `${n} ${n === 1 ? 'result' : 'results'}`;
}
function explore() {
  const fs = ex.kind === 'grapes' ? [['', 'All'], ['red', 'Red'], ['white', 'White'], ['tasted', 'Tasted']] : ex.kind === 'regions' ? [['', 'All'], ...AREAS.map((a) => [a, a])] : [];
  return `<div class="wrap title"><h1>The library</h1></div><div class="wrap"><div class="seg" role="group" aria-label="What to explore">${Object.entries(EX).map(([k, n]) => `<button data-act="ex" data-v="${k}" aria-pressed="${ex.kind === k}">${n}</button>`).join('')}</div>
    ${find('exq', ex.q, ex.kind === 'words' ? 'Search words' : ex.kind === 'icons' ? 'Search the icons' : 'Search by name, place or aroma')}${fs.length ? `<div class="chips">${fs.map(([v, n]) => chip('exf', v, n, ex.f === v)).join('')}</div>` : ''}<p class="muted" id="n" role="status"></p><div id="found"></div></div>`;
}
const LEVEL = ['Low', 'Low to medium', 'Medium', 'Medium to high', 'High'];
const meter = (v) => `<svg class="meter" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<rect class="${i < v ? 'on' : ''}" x="${i * 20.500}" y="0" width="18" height="10"/>`).join('')}</svg>`;
function dishesFor(ref) { return DISHES.filter((d) => d.w.some((w) => w[2] === ref) && (!S.veg || d.veg)); }
const dishRefs = (ref) => { const l = dishesFor(ref); return l.length ? `<div class="tags">${l.map((d) => `<a class="tag" href="#d/${d.id}">${esc(d.n)}</a>`).join('')}</div>` : ''; };
const grape = (g) => `<article>${banner(`g-${g.id}`)}<div class="wrap read">${credit(`g-${g.id}`)}<div class="with-glass"><div><h1>${esc(g.n)}</h1><p class="muted">Say ${esc(g.say)}</p></div>${glass([g.hue, g.hue], 1)}</div>
  <p class="lead">${rich(g.line)}</p><p>${rich(g.about)}</p>
  <div class="stack"><button data-act="tasted" data-v="${g.id}" aria-pressed="${S.tasted.includes(g.id)}" class="chip big">${S.tasted.includes(g.id) ? 'Tasted' : 'I have tasted this'}</button></div>
  ${sec('How it is built', `<dl class="struct">${L.STRUCT.map((s, i) => `<div><dt>${s.n}</dt><dd>${meter(g.s[i])}<span>${LEVEL[g.s[i] - 1]}</span></dd></div>`).join('')}</dl><p class="muted small-text">Typical values. Place and producer can move any of them.</p>`)}
  ${sec('What to smell for', `<ul class="plain">${g.aromas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`)}
  ${g.regions.length ? sec('Where it shines', refs(g.regions.map((r) => `r/${r}`))) : ''}
  ${sec('Serving', `<p>${esc(g.serve)}</p>`)}${sec('At the table', `<p>${esc(g.pair)}.</p>${dishRefs(`g/${g.id}`)}`)}
  ${sec('If you like this, try', refs(g.like.map((x) => `g/${x}`)))}</div></article>`;
const region = (r) => `<article>${banner(`r-${r.id}`)}<div class="wrap read">${credit(`r-${r.id}`)}<h1>${esc(r.n)}</h1><p class="muted">${esc(r.c)}. ${r.climate} climate.</p><p class="lead">${rich(r.line)}</p><p>${rich(r.about)}</p>
  ${sec('Good to know', `<ul class="bul">${r.know.map((k) => `<li>${rich(k)}</li>`).join('')}</ul>`)}${r.grapes.length ? sec('Main grapes', refs(r.grapes.map((g) => `g/${g}`))) : ''}${sec('Where to start', `<p>${rich(r.start)}</p>`)}
  ${sec('More from here', refs(REGIONS.filter((x) => x.area === r.area && x.id !== r.id && (x.c === r.c || x.climate === r.climate)).slice(0, 5).map((x) => `r/${x.id}`)))}</div></article>`;
const iconCard = (x) => `<li><a class="plaque" href="#i/${x.id}">${img(`i-${x.id}`, true)}<span><b>${esc(x.n)}</b><small>${esc(x.place)}</small></span></a></li>`;
const icon = (x) => `<article>${banner(`i-${x.id}`)}<div class="wrap read">${credit(`i-${x.id}`)}<div class="with-glass"><div><h1>${esc(x.n)}</h1><p class="muted">${esc(x.place)}</p></div>${glass([x.hue, x.hue], 1)}</div><p class="lead">${rich(x.line)}</p><p>${rich(x.about)}</p>
  <dl class="facts"><div><dt>To obtain</dt><dd>${RARITY[x.rank - 1]}</dd></div><div><dt>${x.grape[0] === 'g' ? 'Principal grape' : 'Style'}</dt><dd><a href="#${x.grape}">${esc(nameOf(x.grape))}</a></dd></div></dl>
  ${sec('Worth dropping into conversation', `<ul class="bul">${x.why.map((k) => `<li>${rich(k)}</li>`).join('')}</ul>`)}${sec('When to open it', `<p>${esc(x.open)}</p>`)}${sec('If the allocation does not come', `<p>${esc(x.instead)}</p>`)}
  ${sec('Before you buy', '<p>Provenance first, always.</p><a class="btn" href="#l/collecting">Read about collecting</a>')}</div></article>`;
const style = (s) =>  `<article>${banner(`s-${s.id}`)}<div class="wrap read">${credit(`s-${s.id}`)}<div class="with-glass"><h1>${esc(s.n)}</h1>${glass([s.hue, s.hue], 1)}</div><p class="lead">${esc(s.line)}</p><p>${esc(s.about)}</p>
  <dl class="facts"><div><dt>Serve at</dt><dd>${esc(s.temp)}</dd></div><div><dt>Once open</dt><dd>${esc(s.keep)}</dd></div></dl>
  ${sec('Look for', `<ul class="plain">${s.ex.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`)}${sec('Grapes', refs(s.grapes.map((g) => `g/${g}`)))}${sec('At the table', `<p>${esc(s.food)}.</p>${dishRefs(`s/${s.id}`)}`)}</div></article>`;

// ---------- pair ----------
function pairList() {
  const l = DISHES.filter((d) => (!S.veg || d.veg) && (!pf.kind || d.kind === pf.kind) && L.matches(pf.q, [d.n, d.kind, d.why, ...d.w.map((w) => w[0])].join(' ')));
  $('#found').innerHTML = l.length ? `<ul class="grid">${l.map((d) => card(`d/${d.id}`, `d-${d.id}`, d.n, d.w[0][0])).join('')}</ul>` : '<p>No dish matches. Clear a filter, or read the rules below.</p>';
  $('#n').textContent = `${l.length} ${l.length === 1 ? 'dish' : 'dishes'}`;
}
const pair = () => { const kinds = KINDS.filter((k) => DISHES.some((d) => d.kind === k && (!S.veg || d.veg))); return `<div class="wrap title"><h1>The table</h1></div><div class="wrap">${find('pq', pf.q, 'Search by dish or wine')}
  <div class="chips">${chip('veg', '', 'Vegetarian', S.veg)}${chip('kind', '', 'All', !pf.kind)}${kinds.map((k) => chip('kind', k, k, pf.kind === k)).join('')}</div><p class="muted" id="n" role="status"></p><div id="found"></div>
  ${sec('Not on the list?', `<ul class="bul"><li>Match weight with weight.</li><li>Match the sauce and spice, not the main ingredient.</li><li>With chilli: low alcohol, low tannin, a little sugar.</li><li>With dessert: a wine that is sweeter still.</li><li>When unsure, open something sparkling.</li></ul><a class="btn" href="#l/pairing">Read the lesson</a>`)}</div>`; };
const dish = (d) => `<article>${banner(`d-${d.id}`)}<div class="wrap read">${credit(`d-${d.id}`)}<h1>${esc(d.n)}</h1><p class="muted">${esc(d.kind)}${d.veg ? '. Usually vegetarian' : ''}.</p><p class="lead">${esc(d.why)}</p>
  <h2>Pour one of these</h2><ul class="list wines">${d.w.map(([w, y, ref]) => { const [k, id] = ref.split('/'); return `<li><a class="item" href="#${ref}">${glass([B[k][id].hue, B[k][id].hue], 1)}<span class="grow"><b>${esc(w)}</b><small>${esc(y)}</small></span></a></li>`; }).join('')}</ul><p><strong>Leave on the shelf:</strong> ${esc(d.avoid[0].toLowerCase() === d.avoid[0] ? d.avoid : d.avoid[0].toLowerCase() + d.avoid.slice(1))}.</p></div></article>`;

// ---------- taste ----------
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const hueOf = (n) => L.TYPES[n.type].hues[n.hue][1];
const stars = (v) => ['Not rated', 'Not for me', 'It is all right', 'I like it', 'I really like it', 'I love it'][v];
const taste = () => `<div class="wrap title"><h1>Tasting</h1></div><div class="wrap">
  <section class="start"><p>Pour a third of a glass. The guide takes you through looking, smelling, tasting and deciding, then keeps your notes.</p>${S.draft ? `<a class="btn primary" href="#new/1">Carry on with your tasting</a><button class="ghost" data-act="discard">Discard it</button>` : '<button class="primary" data-act="new">Start a tasting</button>'}</section>
  ${sec('Your notes', S.notes.length ? `<ul class="list">${S.notes.map((n) => `<li><a class="item" href="#n/${n.id}">${glass([hueOf(n), hueOf(n)], 1)}<span class="grow"><b>${esc(n.name || 'Unnamed wine')}</b><small>${[n.place, n.year, stars(n.like)].filter(Boolean).map(esc).join(', ')}</small></span></a></li>`).join('')}</ul>` : '<p>No notes yet. Your first one will appear here.</p>')}
  ${sec('Backup', `<p>Notes and progress are stored only on this device. Export a file now and then, especially before you change phones.</p><div class="row"><button data-act="export">Export</button><button data-act="import">Import</button><input type="file" id="file" accept="application/json,.json" hidden></div>`)}
  <p class="muted small-text">Version ${L.APP_VERSION}. Works without internet. Photos are from Wikimedia Commons, credited on each page. Taste little, spit freely, and never before driving.</p></div>`;
const STEPS = ['The wine', 'Look', 'Smell', 'Taste', 'Decide'];
const field = (k, label, ph, attr = '') => `<div class="field"><label for="n-${k}">${label}</label><input type="text" id="n-${k}" data-n="${k}" value="${esc(S.draft[k])}" placeholder="${ph}" ${attr}></div>`;
const verdict = (n) => L.VERDICT[n.quality.length];
function likeness(n) {
  const l = L.resemble(n, GRAPES); if (!l.length) return '';
  return sec('It drinks like', `<ul class="list wines">${l.map(({ g, shared }) => `<li><a class="item" href="#g/${g.id}">${glass([g.hue, g.hue], 1)}<span class="grow"><b>${esc(g.n)}</b><small>${shared.length ? `Similar build, and you both have ${esc(shared.join(', ').toLowerCase())}` : 'Similar build'}</small></span></a></li>`).join('')}</ul><p class="muted small-text">A comparison with typical profiles, not an identification.</p>`);
}
function tasting(i) {
  const n = S.draft, body = [
    () => `<p>Fill in what you know. For a blind tasting, leave it empty and come back.</p>${field('name', 'Name or producer', 'What the label says', 'maxlength="120"')}${field('place', 'Grape or place', 'Such as Chianti, Italy', 'maxlength="120"')}${field('year', 'Vintage', 'Year, or NV', 'maxlength="10"')}<h2>What kind of wine is it?</h2><div class="chips">${Object.entries(L.TYPES).map(([k, t]) => chip('type', k, t.n, n.type === k)).join('')}</div>`,
    () => `<p>Tilt the glass over something white. Look at the centre first, then the rim.</p><h2>Which colour is closest?</h2><div class="hues">${L.TYPES[n.type].hues.map(([t, h], j) => `<button data-act="hue" data-v="${j}" aria-pressed="${n.hue === j}">${glass([h, h], 1)}<span>${t}</span></button>`).join('')}</div><h2>How deep is it?</h2><div class="chips">${['Pale', 'Medium', 'Deep'].map((t, j) => chip('depth', j + 1, t, n.depth === j + 1)).join('')}</div>`,
    () => `<p>Smell, swirl, then smell again in short sniffs. Choose only what you really find; three is plenty.</p>${L.AROMAS.map(([t, , l]) => `<h2>${t}</h2><div class="chips">${l.map((a) => chip('aroma', a, a, n.aromas.includes(a))).join('')}</div>`).join('')}`,
    () => `<p>Take a proper sip and move it around your mouth.</p>${L.STRUCT.filter((s) => s.k !== 'tannin' || n.type !== 'white').map((s) => `<div class="slide"><label for="s-${s.k}">${s.n}</label><output id="o-${s.k}" for="s-${s.k}">${s.w[n[s.k] - 1]}</output><input type="range" id="s-${s.k}" data-r="${s.k}" min="1" max="5" step="1" value="${n[s.k]}" aria-valuetext="${s.w[n[s.k] - 1]}"><small>${s.ask}</small></div>`).join('')}<h2>How long does the flavour last?</h2><div class="chips">${L.FINISH.map((t, j) => chip('finish', j, t, n.finish === j)).join('')}</div>`,
    () => `<h2>How good is it?</h2><p>Choose each one that is true.</p><div class="picks">${L.QUALITY.map(([k, t, d]) => chip('qual', k, `<b>${t}</b> ${d}`, n.quality.includes(k))).join('')}</div><p role="status"><strong>${verdict(n)}</strong></p><h2>Do you like it?</h2><div class="chips">${[1, 2, 3, 4, 5].map((v) => chip('like', v, stars(v), n.like === v)).join('')}</div><div class="field"><label for="n-text">Anything else worth remembering?</label><textarea id="n-text" data-n="text" rows="4" maxlength="2000">${esc(n.text)}</textarea></div>${likeness(n)}`,
  ][i - 1]();
  return `<div class="wrap title head"><h1>${STEPS[i - 1]}</h1><a class="btn ghost" href="#taste">Close</a></div><div class="wrap read"><ol class="steps" aria-label="Steps">${STEPS.map((t, j) => `<li><a href="#new/${j + 1}"${j + 1 === i ? ' aria-current="step"' : ''}>${t}</a></li>`).join('')}</ol>${body}<div class="row foot">${i > 1 ? `<a class="btn" href="#new/${i - 1}">Back</a>` : ''}${i < 5 ? `<a class="btn primary grow" href="#new/${i + 1}">Next: ${STEPS[i].toLowerCase()}</a>` : '<button class="primary grow" data-act="keep">Save note</button>'}</div></div>`;
}
const note = (n) => `<div class="wrap title"><button class="textbtn" data-act="back">Back</button><div class="with-glass"><div><h1>${esc(n.name || 'Unnamed wine')}</h1><p class="muted">${[n.place, n.year, day(n.at)].filter(Boolean).map(esc).join(', ')}</p></div>${glass([hueOf(n), hueOf(n)], 1)}</div></div><div class="wrap read">
  <p class="lead">${verdict(n)}. ${stars(n.like)}.</p>${n.text ? `<p class="own">${esc(n.text)}</p>` : ''}
  ${sec('Look', `<p>${['Pale', 'Medium', 'Deep'][n.depth - 1]}, ${L.TYPES[n.type].hues[n.hue][0].toLowerCase()} ${n.type === 'rose' ? 'rosé' : n.type}.</p>`)}${sec('Smell', n.aromas.length ? `<ul class="plain">${n.aromas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p>No aromas noted.</p>')}
  ${sec('Taste', `<dl class="struct">${L.STRUCT.filter((s) => s.k !== 'tannin' || n.type !== 'white').map((s) => `<div><dt>${s.n}</dt><dd>${meter(n[s.k])}<span>${s.w[n[s.k] - 1]}</span></dd></div>`).join('')}</dl><p>Finish: ${L.FINISH[n.finish].toLowerCase()}.</p>`)}${likeness(n)}
  <div class="row foot"><button data-act="edit" data-v="${n.id}">Edit</button><button data-act="remove" data-v="${n.id}">Delete</button></div></div>`;

// ---------- navigation ----------
const TABS = { learn, explore, taste, pair };
const PAGE = { i: [icon, 'explore'], l: [lesson, 'learn'], g: [grape, 'explore'], r: [region, 'explore'], s: [style, 'explore'], d: [dish, 'pair'] };
function route() {
  let h; try { h = decodeURIComponent(location.hash.slice(1)); } catch { h = ''; }
  const [k, id] = h.split('/');
  if (PAGE[k] && Object.hasOwn(B[k], id || '')) return { key: h, tab: PAGE[k][1], x: B[k][id], html: () => PAGE[k][0](B[k][id]), page: true };
  if (k === 'n') { const n = S.notes.find((y) => y.id === id); if (n) return { key: h, tab: 'taste', x: { n: n.name || 'Tasting note' }, html: () => note(n), page: true }; }
  if (k === 'new' && S.draft && /^[1-5]$/.test(id)) return { key: h, tab: 'taste', x: { n: STEPS[id - 1] }, html: () => tasting(+id), page: true };
  if (k === 'quiz') return { key: h, tab: 'learn', x: { n: 'Quiz' }, html: quizPage, page: true };
  const t = Object.hasOwn(TABS, k) ? k : 'learn'; return { key: t, tab: t, html: TABS[t] };
}
let at = null, moved = 0;
function render(focus) {
  const R = route(), fresh = at !== R.key;
  $('#screen').innerHTML = R.html();
  if (R.key === 'explore') exploreList(); if (R.key === 'pair') pairList();
  document.title = `${R.x ? R.x.n || R.x.t : { learn: 'The course', explore: 'The library', taste: 'Tasting', pair: 'The table' }[R.tab]} | The Cellar Book`;
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === R.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  if (fresh) { scrollTo(0, R.page ? 0 : scrolls[R.key] || 0); if (at) $('#screen').focus({ preventScroll: true }); }
  at = R.key;
  if (focus) $(focus)?.focus({ preventScroll: true });
}
addEventListener('scroll', () => { if (at === route().key) scrolls[at] = scrollY; }, { passive: true });
addEventListener('hashchange', () => { moved++; if (at === 'quiz') { const r = route(); if (r.key !== 'quiz' && quiz && quiz.i >= quiz.items.length) quiz = null; } render(); });
const go = (h) => { if (location.hash === `#${h}`) scrollTo(0, 0); else location.hash = h; };

// ---------- actions ----------
const draft = (patch, focus) => { Object.assign(S.draft, patch); save('draft'); render(focus); };
const same = (d) => `[data-act="${d.act}"][data-v="${CSS.escape(d.v)}"]`;
const A = {
  back() { if (moved) history.back(); else go(route().tab); },
  unit(d) { const u = $(`#u-${d.v}`); u.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); u.focus({ preventScroll: true }); },
  answer(d) { const id = route().x.id; asked[id].picked[d.i] = +d.j; render(); const q = document.querySelectorAll('#check .q')[+d.i]; q.tabIndex = -1; q.focus({ preventScroll: true }); },
  finish() { const l = route().x, next = LESSONS[LESSONS.indexOf(l) + 1]; S.done = [...S.done, l.id]; save('done'); persist(); const u = UNITS.find((x) => x.id === l.u); toast(L.progress(inUnit(u), S.done) === 1 ? `Glass ${UNITS.indexOf(u) + 1} is full: ${u.t.toLowerCase()}` : 'Lesson finished'); go(next ? `l/${next.id}` : 'learn'); },
  undo() { S.done = S.done.filter((x) => x !== route().x.id); save('done'); render('[data-act=finish]'); },
  'quiz-pick'(d) { quiz.picked = +d.j; const x = quiz.items[quiz.i]; if (quiz.picked === x.right) quiz.score++; else quiz.missed.push(x.l); render('[data-act=quiz-next]'); },
  'quiz-next'() { quiz.i++; quiz.picked = null; render(); scrollTo(0, 0); $('#screen').focus({ preventScroll: true }); },
  requiz() { startQuiz(); render(); scrollTo(0, 0); },
  ex(d) { ex = { kind: d.v, q: '', f: '' }; render(same(d)); }, exf(d) { ex.f = d.v; render(same(d)); },
  tasted(d) { S.tasted = toggle(S.tasted, d.v); save('tasted'); persist(); render(same(d)); },
  veg(d) { S.veg = !S.veg; if (pf.kind && !DISHES.some((x) => x.kind === pf.kind && (!S.veg || x.veg))) pf.kind = ''; save('veg'); render(same(d)); }, kind(d) { pf.kind = d.v; render(same(d)); },
  new() { S.draft = L.blankNote(); save('draft'); go('new/1'); },
  discard(d, b) { if (confirmTap(b)) { S.draft = null; save('draft'); render(); } },
  type(d) { draft({ type: d.v, hue: 1, tannin: d.v === 'white' ? 1 : d.v === 'red' ? 3 : 2 }, same(d)); },
  hue(d) { draft({ hue: +d.v }, same(d)); }, depth(d) { draft({ depth: +d.v }, same(d)); },
  aroma(d) { draft({ aromas: toggle(S.draft.aromas, d.v) }, same(d)); }, qual(d) { draft({ quality: toggle(S.draft.quality, d.v) }, same(d)); },
  like(d) { draft({ like: +d.v }, same(d)); },
  keep() { const n = L.cleanNote({ ...S.draft, id: S.draft.id || Date.now().toString(36), at: S.draft.at || Date.now() }), i = S.notes.findIndex((x) => x.id === n.id); if (i < 0) S.notes = [n, ...S.notes]; else S.notes[i] = n; S.draft = null; save('notes', 'draft'); persist(); toast('Note saved'); location.replace(`#n/${n.id}`); },
  edit(d) { const n = L.cleanNote(S.notes.find((x) => x.id === d.v)); if (S.draft && S.draft.id !== n.id) return toast('Save or discard your open tasting first.'); S.draft = n; save('draft'); go('new/1'); },
  remove(d, b) { if (confirmTap(b)) { S.notes = S.notes.filter((x) => x.id !== d.v); if (S.draft?.id === d.v) S.draft = null; save('notes', 'draft'); location.replace('#taste'); toast('Note deleted'); } },
  export() { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([L.makeBackup(S, Date.now())], { type: 'application/json' })); a.href = u; a.download = 'wine-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); },
  import() { $('#file').click(); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tab) return go(b.dataset.tab);
  if (b.dataset.act === 'finish' && b.dataset.v != null) return draft({ finish: +b.dataset.v }, same(b.dataset)); // length of flavour, in a tasting
  if (b.dataset.act) A[b.dataset.act](b.dataset, b);
});
let typing;
document.addEventListener('input', (e) => {
  const t = e.target, d = t.dataset;
  if (t.id === 'exq') { ex.q = t.value; exploreList(); } else if (t.id === 'pq') { pf.q = t.value; pairList(); }
  else if (d.n) { S.draft[d.n] = t.value; clearTimeout(typing); typing = setTimeout(() => S.draft && save('draft'), 300); }
  else if (d.r) { const w = L.STRUCT.find((s) => s.k === d.r).w[+t.value - 1]; S.draft[d.r] = +t.value; $(`#o-${d.r}`).textContent = w; t.setAttribute('aria-valuetext', w); save('draft'); }
});
document.addEventListener('change', async (e) => {
  const t = e.target; if (t.id !== 'file' || !t.files[0]) return;
  try { const next = L.readBackup(await t.files[0].text()); await DB.save(next); S = next; render(); toast('Backup restored'); } catch (err) { toast(err.message); }
});

// ---------- boot ----------
async function boot() {
  try { S = L.normalize(await DB.loadAll()); } catch { toast('This browser blocked storage, so changes will not be kept.'); }
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage('photos')); // store the large photos for offline use
    const had = !!navigator.serviceWorker.controller;
    // A new version took over: reload to run it, but not in the middle of a tasting or a quiz.
    let pending = false; const busy = () => /^#(new|quiz)/.test(location.hash);
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { if (busy()) pending = true; else location.reload(); } });
    addEventListener('hashchange', () => { if (pending && !busy()) location.reload(); });
    navigator.serviceWorker.register('sw.js', { type: 'module', updateViaCache: 'none' })
      .then((reg) => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); })).catch(() => {});
  }
}
boot();
