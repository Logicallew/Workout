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

/* Simplified front and back body, drawn as SVG. lv = { muscle: 0..1 }; warn outlines untouched muscles. */
function bodySvg(lv, warn) {
  const mir = s => s + `<g transform="matrix(-1 0 0 1 200 0)">${s}</g>`;
  const M = (m, shape, pair) => { const v = lv[m] || 0;
    const st = v ? `fill:var(--ac);fill-opacity:${(.3 + .7 * v).toFixed(2)}` : `fill:var(--bg);${warn ? 'stroke:var(--wa);stroke-width:1.6;stroke-dasharray:3 2' : ''}`;
    return `<g style="${st}"><title>${MUSCLES[m]}</title>${pair ? mir(shape) : shape}</g>`; };
  const base = `<g style="fill:var(--sf2)"><circle cx="100" cy="27" r="17"/><rect x="92" y="42" width="16" height="14" rx="4"/><path d="M62 60Q100 48 138 60L134 112L130 180L70 180L66 112Z"/><path d="M70 176L130 176L134 206L66 206Z"/>${mir('<rect x="34" y="68" width="22" height="84" rx="11"/><rect x="31" y="150" width="17" height="52" rx="8"/><rect x="66" y="200" width="32" height="96" rx="14"/><rect x="70" y="292" width="24" height="76" rx="11"/>')}</g>`;
  const front = M('quads', '<rect x="67" y="204" width="29" height="88" rx="13"/>', 1) + M('obliques', '<path d="M71 106L86 106L86 174Q74 170 71 150Z"/>', 1) + M('abs', '<rect x="88" y="106" width="24" height="68" rx="9"/>') + M('chest', '<path d="M71 70Q99 64 99 72L99 102Q82 108 70 98Z"/>', 1) + M('traps', '<path d="M92 56L76 62Q72 70 82 70L100 62Z"/>', 1) + M('sidedelt', '<ellipse cx="46" cy="84" rx="9" ry="14"/>', 1) + M('frontdelt', '<ellipse cx="60" cy="80" rx="11" ry="15"/>', 1) + M('biceps', '<rect x="35" y="96" width="19" height="50" rx="9"/>', 1) + M('forearms', '<rect x="32" y="152" width="15" height="48" rx="7"/>', 1);
  const back = M('lats', '<path d="M68 98L84 112L96 160L84 170Q70 150 66 114Z"/>', 1) + M('traps', '<path d="M100 50L74 62Q70 78 86 90L100 104L114 90Q130 78 126 62Z"/>') + M('upperback', '<rect x="84" y="96" width="32" height="28" rx="8"/>') + M('lowerback', '<rect x="86" y="150" width="28" height="28" rx="8"/>') + M('reardelt', '<ellipse cx="57" cy="80" rx="12" ry="15"/>', 1) + M('triceps', '<rect x="35" y="94" width="19" height="52" rx="9"/>', 1) + M('forearms', '<rect x="32" y="152" width="15" height="48" rx="7"/>', 1) + M('glutes', '<ellipse cx="84" cy="196" rx="17" ry="17"/>', 1) + M('hamstrings', '<rect x="67" y="218" width="29" height="74" rx="13"/>', 1) + M('calves', '<rect x="70" y="296" width="24" height="68" rx="11"/>', 1);
  const fig = (body, label) => `<svg viewBox="0 0 200 392" role="img" aria-label="${label} view of the body" style="stroke:var(--sf2);stroke-width:1">${base}${body}<text x="100" y="387" text-anchor="middle" font-size="12" style="fill:var(--mu);stroke:none">${label}</text></svg>`;
  return `<div class="bodies">${fig(front, 'Front')}${fig(back, 'Back')}</div>`;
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
  return `<div class="chips" style="margin-bottom:10px">${b('7', 'Last 7 days')}${b('28', 'Last 4 weeks')}${S.templates.map(t => b(t.id, 'Plan ' + t.name.split(' ')[0])).join('')}</div>
  <div class="card">${bodySvg(lv, true)}<div class="mu" style="margin-top:6px">Brighter means more work. A dashed outline means nothing counted. "Plan" shows what a workout template covers.</div></div>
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
