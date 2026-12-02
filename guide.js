'use strict';
/* Stage 3: exercise library, info panel, muscle map and custom exercises */
const GN = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', other: 'Other' };
const exF = { q: '', grp: '', mus: '', eq: '', kind: '' };
let exTab = 'lib', mapSrc = '28', infoCtx = null, xEdit = null;

function getInfo(id) {
  if (LIB[id]) return LIB[id];
  const e = S.exercises.find(x => x.id === id) || {}, c = e.info || {};
  return { d: '', p: c.p || [], s: c.s || [], eq: c.eq || dbLabel(e.db), st: '', steps: c.steps || [], tips: c.tips || [], mis: [], alt: [], rec: c.rec || '' };
}

/* Front and back body, drawn as SVG. lv = { muscle: 0..1 }; warn outlines untouched muscles. */
let bsN = 0;
const SIL = 'M100 40L93 40L92 54C80 57 66 58 58 64C50 68 47 80 47 92L44 124C43 132 42 138 41 142L34 186C33 194 31 204 35 212C40 214 45 208 46 200L53 150C55 142 56 134 57 124L60 98C61 110 64 128 66 148C67 162 66 176 64 188C61 214 62 244 66 268C66 276 66 282 67 288C65 306 66 330 69 352L70 362C68 372 66 380 74 382L86 382C90 380 90 372 89 364C90 344 92 316 92 290C93 278 95 266 96 252C98 232 99 214 100 204';
function bodySvg(lv, warn) {
  const n = ++bsN, mir = s => s + `<g transform="matrix(-1 0 0 1 200 0)">${s}</g>`;
  const fig = (label, build) => {
    const g = `bg${n}${label[0]}`, gb = `bb${n}${label[0]}`, f = `bf${n}${label[0]}`;
    const M = (m, shape, pair) => { const v = lv[m] || 0;
      const st = v ? `fill:url(#${g});fill-opacity:${(.45 + .55 * v).toFixed(2)};stroke:var(--ac);stroke-opacity:.9;stroke-width:.8${v >= .5 ? ';filter:url(#' + f + ')' : ''}`
        : `fill:var(--sf2);fill:color-mix(in srgb,var(--sf2) 76%,var(--tx) 24%);stroke:var(--mu);stroke-opacity:.35;stroke-width:.7${warn ? ';stroke:var(--wa);stroke-opacity:.85;stroke-width:1.1;stroke-dasharray:2.5 2' : ''}`;
      return `<g style="${st}"><title>${MUSCLES[m]}</title>${pair ? mir(shape) : shape}</g>`; };
    const L = d => `<path d="${d}"/>`, line = `<g style="fill:none;stroke:var(--bg);stroke-opacity:.6;stroke-width:.8;stroke-linecap:round">`;
    return `<svg viewBox="0 0 200 396" role="img" aria-label="${label} view of the body"><defs>
      <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ac)"/><stop offset="1" style="stop-color:var(--ac);stop-opacity:.7"/></linearGradient>
      <linearGradient id="${gb}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sf2)"/><stop offset="1" style="stop-color:var(--sf2);stop-opacity:.7"/></linearGradient>
      <filter id="${f}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <ellipse cx="100" cy="391" rx="40" ry="3" style="fill:var(--bg);opacity:.5"/>
      <g style="fill:url(#${gb});stroke:none"><ellipse cx="100" cy="24" rx="14" ry="17"/>${mir(L(SIL))}</g>
      ${build(M, L, line)}
      <g style="fill:none;stroke:var(--mu);stroke-opacity:.5;stroke-width:1"><ellipse cx="100" cy="24" rx="14" ry="17"/>${mir(L(SIL))}</g>
      <text x="100" y="396" text-anchor="middle" font-size="10" letter-spacing="1.5" style="fill:var(--mu)">${label.toUpperCase()}</text></svg>`;
  };
  const front = fig('Front', (M, L, line) =>
    M('quads', L('M68 192C64 214 64 242 68 268C74 280 88 280 94 270C97 250 98 224 98 206C88 200 78 196 68 192Z'), 1) +
    M('obliques', L('M66 114C72 116 80 116 89 112L89 168C80 172 73 168 68 150C65 136 65 126 66 114Z'), 1) +
    M('abs', L('M92 104L108 104L109 168C108 178 104 184 100 186C96 184 92 178 91 168Z')) +
    M('chest', L('M62 68C72 63 90 63 99 70L99 100C90 106 74 106 64 98C60 90 60 78 62 68Z'), 1) +
    M('traps', L('M92 54C84 56 74 58 66 62L71 69C79 66 87 62 94 60Z'), 1) +
    M('sidedelt', L('M57 63C50 66 46 78 47 90L48 104L55 102C54 92 53 80 54 70C55 66 56 64 57 63Z'), 1) +
    M('frontdelt', L('M62 64C57 62 54 72 54 84C54 92 55 98 56 102L61 100C64 90 65 76 62 64Z'), 1) +
    M('biceps', L('M48 106C46 116 45 126 44 132L55 134C56 124 58 114 59 104C55 102 51 102 48 106Z'), 1) +
    M('forearms', L('M43 142C41 154 38 172 36 188C36 194 40 198 44 196C48 180 52 164 54 148C52 144 47 141 43 142Z'), 1) +
    line + `<path d="M92 120H108M92 134H108M92 148H108M92 162H108M100 106V184"/>` + mir(`<path d="M81 204C83 228 85 248 87 268M63 96C70 102 82 102 98 98"/>`) + '</g>');
  const back = fig('Back', (M, L, line) =>
    M('calves', L('M68 292C65 308 66 328 70 346L72 352C78 354 86 352 89 346C91 328 92 308 90 294C84 286 74 286 68 292Z'), 1) +
    M('hamstrings', L('M66 222C64 242 66 262 70 276C78 284 90 282 94 274C97 254 98 234 98 220C88 224 76 224 66 222Z'), 1) +
    M('glutes', L('M64 188C62 196 64 210 72 216C84 220 96 218 99 208C100 198 98 190 92 186C84 182 70 182 64 188Z'), 1) +
    M('lats', L('M62 100C62 118 66 134 74 150C82 158 92 160 98 158L98 134C88 128 78 114 72 98Z'), 1) +
    M('traps', L('M100 50C92 52 84 55 76 59C70 63 68 69 72 75C80 82 92 92 100 104C108 92 120 82 128 75C132 69 130 63 124 59C116 55 108 52 100 50Z')) +
    M('upperback', L('M84 96C92 102 96 108 100 112C104 108 108 102 116 96L116 126C108 132 92 132 84 126Z')) +
    M('lowerback', L('M88 150C92 148 108 148 112 150L112 184C106 190 94 190 88 184Z')) +
    M('reardelt', L('M60 64C52 66 48 76 48 88L49 102L57 100C60 90 62 76 60 64Z'), 1) +
    M('triceps', L('M48 106C46 116 45 126 44 132L55 134C56 124 58 114 59 104C55 102 51 102 48 106Z'), 1) +
    M('forearms', L('M43 142C41 154 38 172 36 188C36 194 40 198 44 196C48 180 52 164 54 148C52 144 47 141 43 142Z'), 1) +
    line + `<path d="M100 112V186M97 222V272"/>` + mir(`<path d="M82 224C83 244 84 262 85 276"/>`) + '</g>');
  return `<div class="bodies">${front}${back}</div>`;
}

/* Weighted sets per muscle: primary = 1 per set, secondary = half. src = '7' | '28' (days of history) or a template id. */
function coverage(src) {
  const out = {}; Object.keys(MUSCLES).forEach(m => out[m] = 0);
  const add = (id, n) => { const i = getInfo(id); i.p.forEach(m => out[m] += n); i.s.forEach(m => out[m] += n / 2); };
  if (src === '7' || src === '28') { const since = Date.now() - src * 864e5;
    S.history.filter(h => h.start >= since).forEach(h => h.exercises.forEach(e => { if (!e.skipped) add(e.id, e.sets.filter(s => s.done).length); })); }
  else { const t = tpl(src); if (t) t.ex.forEach(e => add(e.id, e.sets)); }
  return out;
}
function mapHtml() {
  const cov = coverage(mapSrc), goal = { 7: 6, 28: 24 }[mapSrc] || 4, lv = {};
  Object.keys(cov).forEach(m => lv[m] = Math.min(1, cov[m] / goal));
  const rows = Object.keys(MUSCLES).sort((a, b) => cov[a] - cov[b]), none = rows.filter(m => !cov[m]);
  const b = (v, l) => `<button class="s ${mapSrc === v ? 'on' : ''}" data-act="mapsrc" data-src="${v}">${l}</button>`;
  return `<div class="chips">${b('7', 'Last 7 days')}${b('28', 'Last 4 weeks')}</div><div class="mu" style="margin:10px 0 6px">Or see what a session covers:</div><div class="chips" style="margin-bottom:10px">${S.templates.map(t => b(t.id, t.name)).join('')}</div>
  <div class="card">${bodySvg(lv, true)}<div class="mu" style="margin-top:6px">Brighter means more work. A dashed outline means nothing counted. Session buttons show what a planned session covers.</div></div>
  <div class="card"><b>${none.length ? 'Not worked' : 'Everything is being worked'}</b><div class="tag">${none.map(m => MUSCLES[m]).join(', ') || 'Nice coverage.'}</div></div>
  <div class="card"><b>Sets by muscle</b>${rows.map(m => `<div class="row sp tag"><span>${MUSCLES[m]}</span><span>${Math.round(cov[m] * 10) / 10}</span></div>`).join('')}<div class="mu" style="margin-top:6px">Primary muscles count as a full set, secondary as half.</div></div>`;
}

function exListHtml() {
  const q = exF.q.trim().toLowerCase();
  const l = S.exercises.filter(e => { const i = getInfo(e.id), eq = (i.eq || '').toLowerCase();
    return (!q || e.name.toLowerCase().includes(q) || i.p.concat(i.s).some(m => MUSCLES[m].toLowerCase().includes(q))) && (!exF.grp || e.group === exF.grp)
      && (!exF.mus || i.p.includes(exF.mus) || i.s.includes(exF.mus)) && (!exF.kind || e.kind === exF.kind)
      && (!exF.eq || (exF.eq === 'bodyweight' ? !e.db : exF.eq === 'bench' ? eq.includes('bench') : e.db > 0)); });
  return l.length ? l.map(e => { const i = getInfo(e.id);
    return `<div class="card"><div class="row"><div class="grow"><b>${esc(e.name)}</b><div class="tag">${GN[e.group] || 'Other'} · ${esc(e.kind || '')} · ${esc(dbLabel(e.db).split(' (')[0])}</div><div class="tag">${esc(i.p.map(m => MUSCLES[m]).join(', ') || 'No muscles set')}</div></div><button class="s" data-act="info" data-id="${e.id}" aria-label="Info for ${esc(e.name)}">ⓘ Info</button></div></div>`; }).join('')
    : '<div class="mu">No exercises match.</div>';
}
function rEx() {
  const tab = (v, l) => `<button class="${exTab === v ? 'on' : ''}" data-act="extab" data-tab="${v}">${l}</button>`;
  const sel = (k, opts) => `<select data-x="${k}" aria-label="Filter">${opts.map(([v, l]) => `<option value="${v}" ${exF[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<h1>Exercises</h1><div class="chips" style="margin-bottom:12px">${tab('lib', 'Library')}${tab('map', 'Muscle map')}</div>` + (exTab === 'map' ? mapHtml() :
    `<input data-x="q" type="search" placeholder="Search exercises or muscles" value="${esc(exF.q)}" aria-label="Search exercises">
  <div class="grid2" style="margin:8px 0">${sel('grp', [['', 'All groups'], ['push', 'Push'], ['pull', 'Pull'], ['legs', 'Legs'], ['core', 'Core']])}${sel('mus', [['', 'All muscles'], ...Object.entries(MUSCLES)])}${sel('eq', [['', 'Any equipment'], ['dumbbell', 'Dumbbells'], ['bench', 'Bench'], ['bodyweight', 'Bodyweight']])}${sel('kind', [['', 'Any type'], ['compound', 'Compound'], ['isolation', 'Isolation'], ['core', 'Core']])}</div>
  <button class="p big" data-act="xnew" style="margin-bottom:12px">Create custom exercise</button><div id="exlist">${exListHtml()}</div>`);
}

function infoHtml(id) {
  const e = S.exercises.find(x => x.id === id) || { name: id, group: 'other', kind: '', db: 2 }, i = getInfo(id), lv = {};
  i.s.forEach(m => lv[m] = .4); i.p.forEach(m => lv[m] = 1);
  const ul = a => a.length ? `<ul style="margin:6px 0 0;padding-left:20px">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<div class="tag">–</div>';
  const ol = a => a.length ? `<ol style="margin:6px 0 0;padding-left:20px">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '<div class="tag">–</div>';
  const card = (t, h) => h ? `<div class="card"><b>${t}</b>${h}</div>` : '';
  const alts = i.alt.map(a => { const x = S.exercises.find(z => z.id === a); if (!x) return '';
    return `<div class="row" style="margin-top:6px"><button class="s grow" style="text-align:left" data-act="info" data-id="${a}">${esc(x.name)}</button>${infoCtx !== null && S.active ? `<button class="s" data-act="swap" data-id="${a}" data-i="${infoCtx}">Swap in</button>` : ''}</div>`; }).join('');
  return `<div class="wrap"><div class="row sp"><h1 style="margin:0;font-size:22px">${esc(e.name)}</h1><button data-act="closeinfo">Close</button></div>
  <div class="tag" style="margin-top:6px">${GN[e.group] || 'Other'} · ${esc(e.kind || '')} · ${esc(dbLabel(e.db))}</div>${i.d ? `<p>${esc(i.d)}</p>` : ''}
  <div class="card">${bodySvg(lv, false)}<div class="tag"><b>Primary:</b> ${esc(i.p.map(m => MUSCLES[m]).join(', ') || '–')}</div><div class="tag"><b>Secondary:</b> ${esc(i.s.map(m => MUSCLES[m]).join(', ') || '–')}</div></div>
  ${card('Equipment', `<div class="tag">${esc(i.eq || '–')}</div>`)}${card('Starting position', i.st ? `<div class="tag">${esc(i.st)}</div>` : '')}${card('How to do it', i.steps.length ? ol(i.steps) : '')}${card('Technique tips', i.tips.length ? ul(i.tips) : '')}${card('Common mistakes', i.mis.length ? ul(i.mis) : '')}
  ${card('Recommended', i.rec ? `<div class="tag">${esc(i.rec)} (sets × reps)</div>` : '')}${card('Alternatives', alts)}
  <div class="card"><b>My notes</b><textarea data-xn="${id}" placeholder="Your own cues or instructions">${esc(e.notes || '')}</textarea></div>
  ${e.custom ? `<div class="row"><button class="grow" data-act="xedit" data-id="${id}">Edit exercise</button><button class="d" data-act="xdel" data-id="${id}">Delete</button></div>` : ''}</div>`;
}
function openInfo(id, i) {
  const m = $('#modal'); if (m.hidden) infoCtx = i === undefined ? null : +i; else if (i !== undefined) infoCtx = +i;
  m.innerHTML = infoHtml(id); m.hidden = false; m.scrollTop = 0;
}
const closeInfo = () => { $('#modal').hidden = true; };

function rXform() {
  const e = xEdit ? S.exercises.find(x => x.id === xEdit) : null, c = (e && e.info) || {}, ex = e || { group: 'push', kind: 'isolation', db: 2 };
  const opt = (v, l, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`;
  const chk = (k, arr) => Object.entries(MUSCLES).map(([m, l]) => `<label class="tag" style="display:inline-flex;gap:4px;align-items:center;margin-right:10px"><input type="checkbox" style="width:auto;min-height:auto" data-${k}="${m}" ${(arr || []).includes(m) ? 'checked' : ''}>${l}</label>`).join('');
  return `<h1>${e ? 'Edit' : 'New'} exercise</h1><div class="card"><label class="tag">Name</label><input id="xf-name" value="${esc(e ? e.name : '')}">
  <div class="grid2" style="margin-top:8px"><select id="xf-group" aria-label="Group">${['push', 'pull', 'legs', 'core', 'other'].map(v => opt(v, GN[v], ex.group)).join('')}</select><select id="xf-kind" aria-label="Type">${['compound', 'isolation', 'core'].map(v => opt(v, v[0].toUpperCase() + v.slice(1), ex.kind)).join('')}</select>
  <select id="xf-db" aria-label="Dumbbells">${opt(2, 'Two dumbbells', ex.db)}${opt(1, 'Single dumbbell', ex.db)}${opt(0, 'Bodyweight', ex.db)}</select><input id="xf-eq" placeholder="Equipment" value="${esc(c.eq || '')}"></div></div>
  <div class="card"><b>Primary muscles</b><div style="margin-top:6px">${chk('mp', c.p)}</div></div><div class="card"><b>Secondary muscles</b><div style="margin-top:6px">${chk('ms', c.s)}</div></div>
  <div class="card"><b>Instructions</b><div class="tag">One step per line</div><textarea id="xf-steps" style="min-height:110px">${esc((c.steps || []).join('\n'))}</textarea><b style="display:block;margin-top:10px">Tips</b><textarea id="xf-tips">${esc((c.tips || []).join('\n'))}</textarea><input id="xf-rec" placeholder="Recommended sets × reps" value="${esc(c.rec || '')}" style="margin-top:8px"></div>
  <button class="p big" data-act="xsave">Save exercise</button><button class="big" style="margin-top:8px" data-act="xcancel">Cancel</button>`;
}

Object.assign(actions, {
  info: d => openInfo(d.id, d.i), closeinfo: closeInfo,
  extab: d => { exTab = d.tab; render(); }, mapsrc: d => { mapSrc = d.src; render(); },
  swap: d => { const e = S.active.exercises[+d.i]; if (e.sets.some(s => s.done)) return alert('Sets are already logged for this exercise, so it can\'t be swapped.');
    const p = lastPerf(d.id), w = p && p.sets[0] ? p.sets[0].w : ''; e.id = d.id; e.sets.forEach(s => { s.w = w; }); save(); closeInfo(); render(); },
  xnew: () => { xEdit = null; view = 'xform'; render(); },
  xedit: d => { xEdit = d.id; closeInfo(); view = 'xform'; render(); },
  xcancel: () => { xEdit = null; view = 'exercises'; render(); },
  xdel: d => { if (S.history.some(h => h.exercises.some(e => e.id === d.id)) || S.templates.some(t => t.ex.some(e => e.id === d.id)) || (S.active && S.active.exercises.some(e => e.id === d.id))) return alert('This exercise is used in your workouts or templates, so it can\'t be deleted.');
    if (confirm('Delete this exercise?')) { S.exercises = S.exercises.filter(e => e.id !== d.id); save(); closeInfo(); render(); } },
  xsave: () => { const name = $('#xf-name').value.trim(); if (!name) return alert('Enter a name.');
    const mp = [...document.querySelectorAll('[data-mp]:checked')].map(i => i.dataset.mp), ms = [...document.querySelectorAll('[data-ms]:checked')].map(i => i.dataset.ms).filter(m => !mp.includes(m)), lines = v => v.split('\n').map(s => s.trim()).filter(Boolean);
    const f = { name, group: $('#xf-group').value, kind: $('#xf-kind').value, db: +$('#xf-db').value, info: { p: mp, s: ms, eq: $('#xf-eq').value.trim(), steps: lines($('#xf-steps').value), tips: lines($('#xf-tips').value), rec: $('#xf-rec').value.trim() } };
    if (xEdit) Object.assign(S.exercises.find(x => x.id === xEdit), f); else S.exercises.push({ id: 'c' + uid(), custom: true, ...f });
    save(); xEdit = null; view = 'exercises'; exTab = 'lib'; render(); }
});
const exFilter = e => { const t = e.target; if (t.dataset && t.dataset.x !== undefined) { exF[t.dataset.x] = t.value; const l = $('#exlist'); if (l) l.innerHTML = exListHtml(); }
  if (t.dataset && t.dataset.xn) { const x = S.exercises.find(z => z.id === t.dataset.xn); if (x) { x.notes = t.value; save(); } } };
document.addEventListener('input', exFilter); document.addEventListener('change', exFilter);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeInfo(); });

/* Session focus text, worked out from the muscles of the exercises in it */
const FGROUPS = { Chest: ['chest'], Shoulders: ['frontdelt', 'sidedelt', 'reardelt'], Back: ['lats', 'upperback', 'lowerback', 'traps'], Biceps: ['biceps'], Triceps: ['triceps'], Core: ['abs', 'obliques'], Glutes: ['glutes'], Legs: ['quads', 'hamstrings', 'calves'] };
function autoFocus(t) {
  const w = {}; t.ex.forEach(e => { const i = getInfo(e.id), n = Math.max(1, +e.sets || 1); i.p.forEach(m => { w[m] = (w[m] || 0) + n; }); i.s.forEach(m => { w[m] = (w[m] || 0) + n / 2; }); });
  const gr = Object.entries(FGROUPS).map(([name, ms]) => ({ name, v: ms.reduce((s, m) => s + (w[m] || 0), 0) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  if (!gr.length) return '';
  const pick = gr.filter(x => x.v >= gr[0].v * .2).slice(0, 3).map(x => x.name === 'Shoulders' && (w.reardelt || 0) >= .7 * x.v ? 'Rear shoulders' : x.name);
  return pick.map((s, i) => i ? s[0].toLowerCase() + s.slice(1) : s).join(', ');
}
const focusOf = t => t.focusAuto === false ? (t.focus || '') : autoFocus(t);
