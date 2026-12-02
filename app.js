'use strict';
const APP_VERSION = '2026.12.02-a (calorie estimates)';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const todayIdx = () => (new Date().getDay() + 6) % 7;
let S, view = 'home', sel = null, rest = null, idb = null, saveT;

/* ---------- Storage: IndexedDB (localStorage fallback). Separate from any cache. ---------- */
let storageOk = true;
const timeout = (ms, v) => new Promise(ok => setTimeout(() => ok(v), ms));
const store = {
  // Each step is guarded: if IndexedDB or localStorage is blocked (common when opening the file directly), the app still runs in memory.
  async open() { try { idb = await Promise.race([new Promise((ok, no) => { const r = indexedDB.open('workout-tracker', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(); }), timeout(1500, null)]); } catch (e) { idb = null; } },
  async get() { try { if (!idb) return JSON.parse(localStorage.getItem('wt-state') || 'null');
    return await Promise.race([new Promise(ok => { const q = idb.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }), timeout(1500, null)]); }
    catch (e) { storageOk = false; return null; } },
  set(v) { try { if (!idb) { localStorage.setItem('wt-state', JSON.stringify(v)); return; } idb.transaction('kv', 'readwrite').objectStore('kv').put(v, 'state'); } catch (e) { storageOk = false; } }
};
const flush = () => { clearTimeout(saveT); try { store.set(S); } catch (e) { console.error('Save failed', e); } };
const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 100); };
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('pagehide', flush);

const fresh = () => ({ v: 8, settings: { theme: 'dark', rest: 60, handle: HANDLE_KG, mode: 'smart', phase: 'auto', plates: { ...DEFAULT_PLATES }, schedule: [...DEFAULT_SCHEDULE] },
  exercises: JSON.parse(JSON.stringify(DEFAULT_EXERCISES)), templates: JSON.parse(JSON.stringify(DEFAULT_TEMPLATES)), active: null, history: [], body: [] });
const exName = id => (S.exercises.find(e => e.id === id) || {}).name || id;
const tpl = id => S.templates.find(t => t.id === id);
const exInfo = id => S.exercises.find(e => e.id === id) || { db: 2, kind: 'isolation' };
const modeName = m => ({ smart: 'Smart randomisation', fixed: 'Fixed order', priority: 'Priority rotation' }[m] || m);
const dbLabel = n => n === 0 ? 'Bodyweight' : n === 1 ? 'Single dumbbell' : 'Two dumbbells (weight is per dumbbell)';
const lastOrder = tid => { const h = [...S.history].reverse().find(x => x.tid === tid); return h ? h.exercises.map(e => e.id).join() : null; };

/* ---------- Helpers ---------- */
function lastPerf(exId) {
  for (let i = S.history.length - 1; i >= 0; i--) {
    const e = S.history[i].exercises.find(x => x.id === exId && !x.skipped && x.sets.some(s => s.done));
    if (e) return e;
  }
  return null;
}
const prevText = p => p ? p.sets.filter(s => s.done).map(s => `${s.w || 0}kg×${s.r || 0}`).join(', ') : 'No previous session';
const began = a => !!(a.since || a.acc > 0); // timer has been started at least once
const elapsed = a => (a.acc || 0) + (a.since ? Date.now() - a.since : 0);
function weekStart() { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - todayIdx()); return d.getTime(); }

/* ---------- Workout actions ---------- */
function startWorkout(tid, modeOv) {
  const t0 = tpl(tid); if (t0 && !t0.ex.length) return alert('This session has no exercises yet. Add some in Edit workouts.');
  if (S.active && !confirm('You have an unfinished workout. Discard it and start a new one?')) return;
  const t = tpl(tid), m = modeOv || S.settings.mode;
  S.active = { id: uid(), tid, name: t.name, start: Date.now(), acc: 0, since: null, notes: '',
    mode: m, exercises: orderEx(t.ex, m, id => exInfo(id).kind, lastOrder(tid)).map(e => { const p = lastPerf(e.id), w = p && p.sets[0] ? p.sets[0].w : e.w;
      return { id: e.id, min: e.min, max: e.max, skipped: false, done: false, note: '',
        sets: Array.from({ length: e.sets }, () => ({ w: w ?? '', r: '', rir: '', done: false })) }; }) };
  view = 'workout'; save(); render();
}
function finishWorkout() {
  const a = S.active; if (!a || !confirm('Finish and save this workout?')) return;
  const end = Date.now(), rec = { id: a.id, tid: a.tid, name: a.name, start: a.start, end, duration: elapsed(a), notes: a.notes, mode: a.mode,
    exercises: a.exercises.map(e => ({ ...e, order: undefined })) }; // array order = order performed
  rec.pbs = pbs(rec, S.history, exInfo); S.history.push(rec); S.active = null; rest = null; sel = rec.id; view = 'summary'; flush(); render();
}
function totals(rec) {
  let sets = 0, reps = 0, vol = 0, ex = 0;
  rec.exercises.forEach(e => { if (e.skipped) return; const d = e.sets.filter(s => s.done); if (d.length) ex++;
    d.forEach(s => { sets++; reps += +s.r || 0; vol += (+s.w || 0) * (+s.r || 0); }); });
  return { sets, reps, vol: Math.round(vol), ex };
}
function startRest(sec) { rest = { end: Date.now() + sec * 1000, total: sec * 1000 }; tick(); }

/* ---------- Views ---------- */
function rowCounts(n) { // balanced rows of up to 3 tiles, so no tile sits alone on a row (unless there is only one)
  const rows = Math.ceil(n / 3), base = Math.floor(n / rows), extra = n % rows; return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0));
}
function rHome() {
  const ws = weekStart(), last = S.history[S.history.length - 1], ms = new Date(); ms.setDate(1); ms.setHours(0, 0, 0, 0);
  const wk = S.history.filter(h => h.end >= ws).length, mo = S.history.filter(h => h.end >= ms.getTime()).length, goal = +S.settings.goal || 6;
  const pbl = S.history.slice(-5).reverse().flatMap(h => h.pbs || []).slice(0, 4);
  const pbH = pbl.length ? '<h2>Recent personal bests</h2>' + pbl.map(p => `<div class="card row"><span style="font-size:22px" aria-hidden="true">🏆</span><div><b>${esc(exName(p.id))}</b><div class="mu">${esc(p.text)}</div></div></div>`).join('') : '';
  const day0 = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const n = last ? Math.max(0, Math.round((day0(Date.now()) - day0(last.end)) / 864e5)) : 0, ago = n === 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago';
  const hr = new Date().getHours(), hi = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const C = 2 * Math.PI * 34, off = C * (1 - Math.min(1, wk / goal));
  const ring = `<svg class="ring" viewBox="0 0 88 88" role="img" aria-label="${wk} of ${goal} workouts this week"><circle cx="44" cy="44" r="34" fill="none" style="stroke:var(--sf2)" stroke-width="9"/><circle cx="44" cy="44" r="34" fill="none" style="stroke:var(--ac)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 44 44)"/><text x="44" y="48" text-anchor="middle" font-size="24" font-weight="800" style="fill:var(--tx)">${wk}</text><text x="44" y="62" text-anchor="middle" font-size="9" style="fill:var(--mu)">of ${goal}</text></svg>`;
  const spans = rowCounts(S.templates.length).flatMap(k => Array(k).fill(12 / k)), tiles = S.templates.map((x, i) => { const p = x.name.split(' – '); return `<button class="tile" style="grid-column:span ${spans[i]}" data-act="start" data-t="${x.id}"><span class="badge">${esc(p.length > 1 ? p[0] : x.name[0])}</span><b>${esc(p.length > 1 ? p[1] : x.name)}</b><span class="tag">${x.ex.length} exercise${x.ex.length === 1 ? '' : 's'}</span></button>`; }).join('');
  return `<div class="hero">${ring}<div class="grow"><div class="mu">${hi}</div><div class="hl">Ready to train?</div>${last ? `<div class="tag">Last: <b>${esc(last.name)}</b>, ${ago}</div>` : '<div class="tag">Pick a workout below to begin.</div>'}</div></div>
  ${S.active ? `<div class="card"><b>${esc(S.active.name)} in progress</b><div class="mu">Pick up where you left off.</div><button class="p big" style="margin-top:8px" data-act="nav" data-v="workout">Resume workout</button></div>` : ''}
  <h2 style="margin-top:6px">Start a workout</h2><div class="grid12">${tiles}</div>
  <div class="row" style="margin-top:12px;align-items:stretch"><button class="grow" data-act="surprise">Surprise me</button><button class="grow" data-act="nav" data-v="calc">Dumbbell calculator</button></div>
  <div class="grid3" style="margin-top:16px"><div class="stat"><b>${wk}</b><span class="mu">this week</span></div><div class="stat"><b>${mo}</b><span class="mu">this month</span></div><div class="stat"><b>${S.history.length}</b><span class="mu">total</span></div></div>
  ${chartsHtml()}${pbH}
  <h2>Recent workout</h2>${last ? histRow(last) : '<div class="mu">Nothing yet. Your first workout will show up here.</div>'}`;
}
/* Small inline SVG charts (no libraries, work offline) */
const kfmt = v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : String(v);
let svgN = 0;
function svgBars(vals, labels) {
  const id = 'sb' + ++svgN, W = 300, H = 90, max = Math.max(...vals, 1), bw = W / vals.length;
  return `<svg viewBox="0 0 ${W} ${H + 32}" role="img" aria-label="Bar chart" style="width:100%"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ac2)"/><stop offset="1" style="stop-color:var(--ac)"/></linearGradient></defs>
  ${[0, .5, 1].map(f => `<line x1="0" x2="${W}" y1="${16 + H - H * f}" y2="${16 + H - H * f}" style="stroke:var(--sf2)" stroke-width=".8"/>`).join('')}
  ${vals.map((v, i) => { const h = v ? Math.max(4, Math.round(v / max * H)) : 0;
    return `<rect x="${i * bw + 6}" y="${16 + H - h}" width="${bw - 12}" height="${h}" rx="5" fill="url(#${id})"/><text x="${i * bw + bw / 2}" y="${12 + H - h}" font-size="10" font-weight="600" text-anchor="middle" style="fill:var(--tx)">${v ? kfmt(v) : ''}</text><text x="${i * bw + bw / 2}" y="${H + 30}" font-size="9" text-anchor="middle" style="fill:var(--mu)">${labels[i]}</text>`; }).join('')}</svg>`;
}
function svgLine(pts) {
  const id = 'sl' + ++svgN, W = 300, H = 90, vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), rg = hi - lo || 1, k = pts.length - 1 || 1;
  const xy = pts.map((p, i) => [20 + i * (W - 40) / k, 24 + (H - 12) - (hi === lo ? .5 : (p.v - lo) / rg) * (H - 12)]), line = xy.map(q => q.join(',')).join(' ');
  const fmtv = v => String(+(+v).toFixed(1));
  return `<svg viewBox="0 0 ${W} ${H + 40}" role="img" aria-label="Trend chart" style="width:100%"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ac);stop-opacity:.35"/><stop offset="1" style="stop-color:var(--ac);stop-opacity:0"/></linearGradient></defs>
  <polygon points="${xy[0][0]},${H + 24} ${line} ${xy[xy.length - 1][0]},${H + 24}" fill="url(#${id})"/><polyline points="${line}" fill="none" style="stroke:var(--ac)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  ${xy.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="4" style="fill:var(--ac);stroke:var(--sf)" stroke-width="2"/>${pts.length <= 6 || i === 0 || i === pts.length - 1 || pts[i].v === hi ? `<text x="${q[0]}" y="${q[1] - 9}" font-size="10" font-weight="600" text-anchor="middle" style="fill:var(--tx)">${fmtv(pts[i].v)}</text>` : ''}<text x="${q[0]}" y="${H + 38}" font-size="9" text-anchor="middle" style="fill:var(--mu)">${pts[i].l}</text>`).join('')}</svg>`;
}
function weeklyStats() {
  const out = [], base = new Date(weekStart());
  for (let i = 7; i >= 0; i--) { const s = new Date(base); s.setDate(s.getDate() - 7 * i); const e = new Date(s); e.setDate(e.getDate() + 7);
    const hs = S.history.filter(h => h.start >= s.getTime() && h.start < e.getTime());
    out.push({ l: s.getDate() + '/' + (s.getMonth() + 1), n: hs.length, v: Math.round(hs.reduce((t, h) => t + totals(h).vol, 0)) }); }
  return out;
}
function trendData(id) { // best weight per session (reps for bodyweight), most recent 10 sessions
  const db = exInfo(id).db;
  return S.history.map(h => { const e = h.exercises.find(x => x.id === id && !x.skipped), d = e ? e.sets.filter(s => s.done && +s.r > 0) : [];
    return d.length ? { v: db ? Math.max(...d.map(s => +s.w || 0)) : Math.max(...d.map(s => +s.r || 0)), l: new Date(h.start).getDate() + '/' + (new Date(h.start).getMonth() + 1) } : null; }).filter(Boolean).slice(-10);
}
function chartsHtml() {
  if (S.history.length < 2) return '';
  const w = weeklyStats(), cand = S.exercises.map(e => ({ id: e.id, n: trendData(e.id).length })).filter(x => x.n >= 2).sort((a, b) => b.n - a.n);
  const id = cand.some(x => x.id === S.settings.trendEx) ? S.settings.trendEx : (cand[0] || {}).id;
  return `<h2>Your progress</h2>
  <div class="card"><b>Workouts per week</b><div class="mu">Last 8 weeks (week starting)</div>${svgBars(w.map(x => x.n), w.map(x => x.l))}</div>
  <div class="card"><b>Weekly volume (kg lifted)</b><div class="mu">Weight × reps, all exercises</div>${svgBars(w.map(x => x.v), w.map(x => x.l))}</div>
  ${id ? `<div class="card"><div class="row sp"><b>Strength trend</b><select data-s="trendEx" aria-label="Exercise to chart" style="width:auto;max-width:60%">${cand.map(x => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${esc(exName(x.id))}</option>`).join('')}</select></div><div class="mu">${exInfo(id).db ? 'Heaviest set each session (kg per dumbbell)' : 'Most reps in a set each session'}</div>${svgLine(trendData(id))}</div>` : ''}`;
}
const histRow = h => { const t = totals(h); return `<button class="card" style="width:100%;text-align:left" data-act="detail" data-id="${h.id}"><b>${esc(h.name)}</b>
  <div class="mu">${new Date(h.start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${new Date(h.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${t.sets} set${t.sets === 1 ? '' : 's'} · ${fmt(h.duration)}</div></button>`; };

function rWorkout() {
  const a = S.active;
  if (!a) return `<h1>Workout</h1><div class="mu" style="margin-bottom:10px">Choose a workout to start. You can pick any, whatever the day.</div><button class="big" style="margin-bottom:10px" data-act="nav" data-v="plan">Edit workouts &amp; exercise order</button>
    ${S.templates.map(t => `<div class="card"><b>${esc(t.name)}</b><div class="mu">${focusOf(t) ? esc(focusOf(t)) + ' · ' : ''}${t.ex.length} exercise${t.ex.length === 1 ? '' : 's'}</div>
    <button class="p big" style="margin-top:10px" data-act="start" data-t="${t.id}">Start</button></div>`).join('')}`;
  return `<div class="tcard"><div><div class="tn">${esc(a.name)}</div><div class="timer" id="wt">${fmt(elapsed(a))}</div></div>
    <button class="${began(a) ? '' : 'p'}" data-act="pause">${!began(a) ? 'Start timer' : a.since ? 'Pause' : 'Resume'}</button></div>
  <div class="row" style="margin:12px 0"><span class="mu">Rest</span><div class="chips">${[30, 45, 60, 90, 120].map(s => `<button class="s ${S.settings.rest === s ? 'on' : ''}" data-act="restdef" data-s="${s}">${s}s</button>`).join('')}</div></div>
  <div class="tag">Order: ${esc(modeName(a.mode))} · Week ${phase(S).week}: ${esc(phase(S).text)}</div>${a.exercises.map((e, i) => exCard(e, i)).join('')}
  <div class="card"><b>Add exercise</b><div class="row" style="margin-top:8px"><select id="addsel">${S.exercises.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><button data-act="addex">Add</button></div></div>
  <textarea data-f="wnote" placeholder="Workout notes">${esc(a.notes)}</textarea>
  <button class="p big" style="margin-top:12px" data-act="finish">Finish workout</button>
  <button class="big d" style="margin-top:8px" data-act="discard">Discard workout</button>`;
}
function exCard(e, i) {
  const p = lastPerf(e.id), complete = !e.skipped && e.sets.length && e.sets.every(s => s.done);
  return `<div class="card ${e.skipped ? 'skipped' : ''} ${complete ? 'done' : ''}" data-card="${i}"><div class="row"><span class="grip" data-drag="${i}" role="button" aria-label="Drag to reorder">⠿</span><b class="grow ex-n">${esc(exName(e.id))}</b><button class="s ib" data-act="info" data-id="${e.id}" data-i="${i}" aria-label="Exercise info">ⓘ</button><button class="s ib" data-act="mv" data-i="${i}" data-d="-1" aria-label="Move up">▲</button><button class="s ib" data-act="mv" data-i="${i}" data-d="1" aria-label="Move down">▼</button></div>
    <div class="row sp"><div class="tag">Target: ${e.sets.length} × ${e.min === e.max ? e.max : e.min + '–' + e.max} reps</div>${e.skipped ? '<span class="pill">Skipped</span>' : `<span class="pill ${complete ? 'ok' : ''}">${e.sets.filter(s => s.done).length}/${e.sets.length} sets</span>`}</div>
    <div class="tag">Last time: ${esc(prevText(p))}</div><div class="tag">${dbLabel(exInfo(e.id).db)}</div>${sugBox(e, i)}
    ${e.skipped ? `<button class="s" data-act="skip" data-i="${i}" style="margin-top:8px">Unskip</button>` : `<div class="hd" style="margin-top:8px"><span>Set</span><span>kg</span><span>Reps</span><span>RIR</span><span></span></div>
    ${e.sets.map((s, j) => `<div class="set ${s.done ? 'dn' : ''}"><span class="n">${j + 1}</span>
      <input type="number" inputmode="decimal" step="0.1" min="0" aria-label="Weight kg" value="${esc(s.w)}" data-f="w" data-i="${i}" data-j="${j}">
      <input type="number" inputmode="numeric" min="0" aria-label="Reps" placeholder="${e.max}" value="${esc(s.r)}" data-f="r" data-i="${i}" data-j="${j}">
      <select aria-label="Reps in reserve" data-f="rir" data-i="${i}" data-j="${j}">${['', '0', '1', '2', '3', '4'].map(v => `<option value="${v}" ${String(s.rir) === v ? 'selected' : ''}>${v === '' ? '–' : v === '4' ? '4+' : v}</option>`).join('')}</select>
      <button class="ck ${s.done ? 'on' : ''}" aria-label="Set complete" data-act="done" data-i="${i}" data-j="${j}">✓</button></div>`).join('')}
    <div class="row" style="margin-top:10px"><button class="s grow" data-act="addset" data-i="${i}">+ Set</button><button class="s grow" data-act="rmset" data-i="${i}">− Set</button><button class="s" data-act="skip" data-i="${i}">Skip</button><button class="s d" data-act="rmex" data-i="${i}">Remove</button></div>
    <textarea data-f="note" data-i="${i}" placeholder="Notes">${esc(e.note)}</textarea>`}</div>`;
}
function rSummary() {
  const h = S.history.find(x => x.id === sel); if (!h) return rHistory();
  const t = totals(h), kc = kcalOn() ? kcalFor(h) : null;
  return `<div class="row sp"><button class="s" data-act="nav" data-v="history">← Back</button><button class="s p" data-act="edit" data-id="${h.id}">Edit workout</button></div><h1 style="margin-top:10px">${esc(h.name)}</h1>
  <div class="mu">${new Date(h.start).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</div>
  <div class="grid3" style="margin:12px 0"><div class="stat"><b>${t.ex}</b><span class="mu">exercises</span></div><div class="stat"><b>${t.sets}</b><span class="mu">sets</span></div><div class="stat"><b>${t.reps}</b><span class="mu">reps</span></div>
  <div class="stat"><b>${t.vol}</b><span class="mu">kg volume</span></div><div class="stat"><b>${fmt(h.duration)}</b><span class="mu">time</span></div>${kc ? `<div class="stat"><b>~${kc.total}</b><span class="mu">kcal (estimate)</span></div>` : ''}</div>
  ${h.exercises.map((e, ei) => `<div class="card ${e.skipped ? 'skipped' : ''}"><div class="row sp"><b>${esc(exName(e.id))}</b>${kc && !e.skipped && kc.by[ei] ? `<span class="pill">~${kc.by[ei]} kcal</span>` : ''}</div>${e.skipped ? '<div class="mu">Skipped</div>' : e.sets.map((s, j) => `<div class="tag">Set ${j + 1}: ${s.w || 0}kg × ${s.r || 0}${s.rir !== '' ? ' · RIR ' + (s.rir == 4 ? '4+' : s.rir) : ''}${s.done ? '' : ' (not done)'}</div>`).join('')}${e.note ? `<div class="tag">Note: ${esc(e.note)}</div>` : ''}</div>`).join('')}
  ${summaryExtra(h)}${h.notes ? `<div class="card"><b>Notes</b><div class="mu">${esc(h.notes)}</div></div>` : ''}
  <button class="d big" data-act="delhist" data-id="${h.id}">Delete this workout</button>`;
}
const rDetail = rSummary;
let calM = null, calSel = null;
function dayPanel(by, y, mo) { // days with more than one workout list them so you can pick one
  const p = (calSel || '').split('-'), d = +p[2], w = p[0] == y && p[1] == mo && by[d];
  return w && w.length > 1 ? `<h2>${new Date(y, mo, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><div class="mu" style="margin-bottom:8px">${w.length} workouts this day. Choose one:</div>${w.map(histRow).join('')}` : '';
}
function rCalendar() {
  const n = new Date(); if (!calM) calM = new Date(n.getFullYear(), n.getMonth(), 1);
  const y = calM.getFullYear(), mo = calM.getMonth(), off = (calM.getDay() + 6) % 7, dim = new Date(y, mo + 1, 0).getDate(), by = {};
  S.history.forEach(h => { const d = new Date(h.start); if (d.getFullYear() === y && d.getMonth() === mo) (by[d.getDate()] = by[d.getDate()] || []).push(h); });
  const cells = Array(off).fill('<div></div>');
  for (let d = 1; d <= dim; d++) { const w = by[d], t = d === n.getDate() && mo === n.getMonth() && y === n.getFullYear() ? ' today' : '';
    cells.push(w ? `<button class="day on${t}${calSel === y + '-' + mo + '-' + d ? ' sel' : ''}" data-act="${w.length > 1 ? 'calday' : 'detail'}" data-id="${w[w.length - 1].id}" data-day="${d}" aria-label="${d}: ${esc(w.map(x => x.name).join(', '))}">${d}<small>${esc(w.map(x => x.name[0]).join(''))}</small></button>` : `<div class="day${t}">${d}</div>`); }
  const total = Object.values(by).reduce((s, l) => s + l.length, 0);
  return `<div class="row sp"><button class="s" data-act="calprev" aria-label="Previous month">◀</button><b>${calM.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button class="s" data-act="calnext" aria-label="Next month">▶</button></div>
  <div class="cal" style="margin-top:10px">${'MTWTFSS'.split('').map(x => `<span class="mu">${x}</span>`).join('')}${cells.join('')}</div>
  <div class="mu" style="margin-top:10px">${total} workout${total === 1 ? '' : 's'} this month. Tap a highlighted day to open it.</div>${dayPanel(by, y, mo)}`;
}
function rSet() {
  return `<h1>Settings</h1><div class="card"><b>Theme</b><div class="chips" style="margin-top:8px">${['dark', 'light'].map(t => `<button class="${S.settings.theme === t ? 'on' : ''}" data-act="theme" data-t="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
  <div class="card"><b>Default rest (seconds)</b><div class="row" style="margin-top:8px"><input type="number" inputmode="numeric" min="5" id="restc" value="${S.settings.rest}"><button data-act="restset">Save</button></div></div>
  <div class="card"><b>Empty handle weight (kg)</b><div class="mu">Weights in the app are per dumbbell, handle included.</div><div class="row" style="margin-top:8px"><input type="number" step="0.1" min="0" id="handlec" value="${S.settings.handle}"><button data-act="handleset">Save</button></div></div>
  <div class="card"><label class="row"><input type="checkbox" style="width:auto;min-height:auto" data-s="kcal" ${S.settings.kcal === false ? '' : 'checked'}><span>Show estimated calories</span></label><div class="mu" style="margin:6px 0 8px">A rough estimate from your workout time, effort and body weight, often 30 to 50 percent out. Uses your latest Body entry; otherwise this weight:</div><input type="number" inputmode="decimal" step="0.1" min="30" max="250" data-s="bw" aria-label="Body weight in kg for calorie estimates" value="${+S.settings.bw || 70}"></div>
  <div class="card"><b>Weekly workout goal</b><div class="mu">Shown as the ring on Home. It is a guide, not a target to beat.</div><input type="number" inputmode="numeric" min="1" max="14" data-s="goal" aria-label="Workouts per week" value="${+S.settings.goal || 6}" style="margin-top:8px"></div>
  <div class="card"><b>Exercise order</b><select data-s="mode" aria-label="Exercise order mode">${['smart', 'fixed', 'priority'].map(v => `<option value="${v}" ${S.settings.mode === v ? 'selected' : ''}>${modeName(v)}</option>`).join('')}</select><div class="mu" style="margin-top:6px">The order is chosen when you start and then stays put.</div></div>
  <div class="card"><b>Training phase</b><select data-s="phase" aria-label="Training phase">${[['auto', 'Automatic (from your first workout)'], ['1', 'Weeks 1–2'], ['3', 'Weeks 3–4'], ['5', 'Week 5 onwards']].map(([v, l]) => `<option value="${v}" ${String(S.settings.phase) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <button class="big" style="margin-bottom:12px" data-act="nav" data-v="calc">Dumbbell calculator &amp; plate inventory</button>
  <div class="card"><label class="row"><input type="checkbox" style="width:auto;min-height:auto" data-s="body" ${S.settings.body === false ? '' : 'checked'}><span>Show body &amp; wellbeing tracking</span></label><div class="mu" style="margin-top:6px">Optional. Turn off to hide the Body section of Progress. Saved entries are kept.</div></div>
  ${typeof installCard === 'function' ? installCard() : ''}
  <div class="card"><b>Backup</b><div class="mu">Data stays on this device. Export regularly; backups include progress photos.</div><div class="tag">Last backup: ${S.settings.lastExport ? new Date(S.settings.lastExport).toLocaleDateString() : 'never'}</div><button class="big" style="margin-top:8px" data-act="export">Export JSON</button>
  <input type="file" id="imp" accept="application/json,.json" style="margin-top:8px"></div>
  <div class="mu" style="text-align:center;margin-top:18px">Version ${APP_VERSION}</div>`;
}

/* ---------- Render + timers ---------- */
const navOf = () => ({ summary: 'history', detail: 'history', plan: 'workout', calc: 'settings', edit: 'history', xform: 'exercises' }[view] || view);
function render() {
  document.documentElement.dataset.theme = S.settings.theme;
  const tc = document.querySelector('meta[name="theme-color"]'); if (tc && tc.setAttribute) tc.setAttribute('content', S.settings.theme === 'light' ? '#eef3f7' : '#101826');
  $('#main').innerHTML = { home: rHome, workout: rWorkout, history: () => rHistory(), exercises: () => rEx(), settings: rSet, summary: rSummary, detail: rDetail, calc: rCalc, plan: rPlan, edit: rEdit, xform: () => rXform() }[view]();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === navOf()));
}
function tick() {
  const wt = $('#wt'); if (wt && S.active) wt.textContent = fmt(elapsed(S.active));
  const r = $('#rest');
  if (rest) { const left = rest.end - Date.now();
    if (left <= 0) { rest = null; r.hidden = true; navigator.vibrate && navigator.vibrate([200, 100, 200]); return; }
    r.hidden = false; if (!r.firstChild) r.innerHTML = '<span></span><button data-act="rest15">+15s</button><button data-act="restskip">Skip</button>';
    r.firstChild.textContent = 'Rest ' + fmt(left); r.style.setProperty('--p', Math.min(100, left / rest.total * 100) + '%');
  } else { r.hidden = true; r.innerHTML = ''; }
}

/* ---------- Events ---------- */
const A = S_ => S.active;
const actions = {
  nav: d => { view = d.v; render(); },
  plantab: d => { planT = +d.i; render(); },
  tshift: d => { const i = planT, j = i + +d.d; if (j < 0 || j >= S.templates.length) return; [S.templates[i], S.templates[j]] = [S.templates[j], S.templates[i]]; planT = j; save(); render(); },
  tfocusauto: d => { const t = S.templates[+d.t]; t.focusAuto = true; t.focus = ''; save(); render(); },
  tnew: () => { const n = (prompt('Name for the new session?') || '').trim(); if (!n) return; S.templates.push({ id: 'T' + uid(), name: n, focus: '', focusAuto: true, ex: [] }); planT = S.templates.length - 1; save(); render(); },
  tcopy: d => { const s = S.templates[+d.t], n = (prompt('Name for the copy?', s.name + ' copy') || '').trim(); if (!n) return; S.templates.push({ ...JSON.parse(JSON.stringify(s)), id: 'T' + uid(), name: n }); planT = S.templates.length - 1; save(); render(); },
  tdel: d => { if (S.templates.length <= 1) return alert('Keep at least one session.'); const s = S.templates[+d.t]; if (confirm(`Delete "${s.name}"? Past workouts are not affected.`)) { S.templates.splice(+d.t, 1); planT = 0; save(); render(); } },
  tadd: d => addToTemplate(+d.t, $('#tadd').value),
  trm: d => { const l = S.templates[+d.t].ex; if (confirm('Remove this exercise from the template? Past workouts are not affected.')) { l.splice(+d.i, 1); save(); render(); } },
  calday: d => { calSel = calM.getFullYear() + '-' + calM.getMonth() + '-' + d.day; render(); },
  calprev: () => { calSel = null; calM = new Date(calM.getFullYear(), calM.getMonth() - 1, 1); render(); },
  calnext: () => { calSel = null; calM = new Date(calM.getFullYear(), calM.getMonth() + 1, 1); render(); },
  edit: d => { sel = d.id; view = 'edit'; render(); },
  hdone: d => { const s = S.history.find(x => x.id === sel).exercises[+d.i].sets[+d.j]; s.done = !s.done; save(); render(); },
  hadd: d => { const e = S.history.find(x => x.id === sel).exercises[+d.i], l = e.sets[e.sets.length - 1]; e.sets.push({ w: l ? l.w : '', r: '', rir: '', done: false }); save(); render(); },
  hrm: d => { const e = S.history.find(x => x.id === sel).exercises[+d.i]; if (e.sets.length > 1) e.sets.pop(); save(); render(); },
  hskip: d => { const e = S.history.find(x => x.id === sel).exercises[+d.i]; e.skipped = !e.skipped; save(); render(); },
  hfinish: () => { const k = S.history.findIndex(x => x.id === sel), h = S.history[k]; h.pbs = pbs(h, S.history.slice(0, k), exInfo); flush(); view = 'detail'; render(); },
  mv: d => { const l = S.active.exercises, i = +d.i, j = i + +d.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; save(); render(); },
  tmove: d => { const l = S.templates[+d.t].ex, i = +d.i, j = i + +d.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; save(); render(); },
  accept: d => { S.active.exercises[+d.i].sets.forEach(s => { if (!s.done) s.w = +d.w; }); save(); render(); },
  surprise: () => { const lt = (S.history[S.history.length - 1] || {}).tid, c = S.templates.filter(t => t.id !== lt), p = c.length ? c : S.templates; startWorkout(p[Math.floor(Math.random() * p.length)].id, 'smart'); },
  calcdb: d => { calcT = $('#ct') ? $('#ct').value : calcT; calcDb = +d.n; render(); },
  calcgo: () => { calcT = $('#ct').value; $('#cres').innerHTML = calcHtml(); },
  invsave: () => { document.querySelectorAll('[data-inv]').forEach(i => { S.settings.plates[i.dataset.inv] = Math.max(0, Math.floor(+i.value || 0)); }); save(); alert('Inventory saved.'); },
  invadd: () => { const v = +$('#np').value; if (v > 0) { S.settings.plates[String(v)] = S.settings.plates[String(v)] || 2; save(); render(); } },
  start: d => startWorkout(d.t),
  detail: d => { sel = d.id; view = 'detail'; render(); },
  pause: () => { const a = S.active; if (a.since) { a.acc += Date.now() - a.since; a.since = null; } else a.since = Date.now(); save(); render(); },
  restdef: d => { S.settings.rest = +d.s; save(); render(); },
  done: d => { const s = S.active.exercises[d.i].sets[d.j]; s.done = !s.done;
    if (s.done && !began(S.active)) S.active.since = Date.now(); // first ticked set starts the timer if you haven't
    if (s.done) { if (s.r === '') s.r = S.active.exercises[d.i].max; startRest(S.settings.rest); } save(); render(); },
  addset: d => { const e = S.active.exercises[d.i], l = e.sets[e.sets.length - 1]; e.sets.push({ w: l ? l.w : '', r: '', rir: '', done: false }); save(); render(); },
  rmset: d => { const e = S.active.exercises[d.i]; if (e.sets.length > 1) e.sets.pop(); save(); render(); },
  skip: d => { const e = S.active.exercises[d.i]; e.skipped = !e.skipped; save(); render(); },
  rmex: d => { if (confirm('Remove this exercise from today\'s workout?')) { S.active.exercises.splice(d.i, 1); save(); render(); } },
  addex: () => { const id = $('#addsel').value, p = lastPerf(id);
    S.active.exercises.push({ id, min: 8, max: 12, skipped: false, done: false, note: '', sets: Array.from({ length: 3 }, () => ({ w: p && p.sets[0] ? p.sets[0].w : '', r: '', rir: '', done: false })) }); save(); render(); },
  finish: finishWorkout,
  discard: () => { if (confirm('Discard this workout? Nothing will be saved.')) { S.active = null; rest = null; save(); render(); } },
  delhist: d => { if (confirm('Delete this workout from your history?')) { S.history = S.history.filter(h => h.id !== d.id); save(); view = 'history'; render(); } },
  theme: d => { S.settings.theme = d.t; save(); render(); },
  restset: () => { const v = Math.round(+$('#restc').value); if (v >= 5) { S.settings.rest = v; save(); alert('Saved.'); } else alert('Enter at least 5 seconds.'); },
  handleset: () => { const v = +$('#handlec').value; if (v >= 0) { S.settings.handle = v; save(); alert('Saved.'); } },
  addcustom: () => { const n = $('#cn').value.trim(); if (!n) return alert('Enter a name.'); S.exercises.push({ id: 'c' + uid(), name: n, group: $('#cg').value, custom: true }); save(); render(); },
  rest15: () => { if (rest) { rest.end += 15000; rest.total += 15000; } tick(); },
  restskip: () => { rest = null; tick(); },
  export: () => { const b = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'workout-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && actions[b.dataset.act]) actions[b.dataset.act](b.dataset); });
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => { view = b.dataset.v; render(); }));
document.addEventListener('change', e => {
  const t = e.target, f = t.dataset.f;
  if (t.id === 'imp') return importFile(t.files[0]);
  if (t.dataset.s) { S.settings[t.dataset.s] = t.type === 'checkbox' ? t.checked : t.value; save(); if (t.dataset.s === 'odd' && $('#ct')) calcT = $('#ct').value; if (t.dataset.s === 'trendEx' || t.dataset.s === 'odd' || t.dataset.s === 'body' || t.dataset.s === 'kcal') render(); return; }
  if (t.dataset.p) return planChange(t);
  if (t.dataset.h) return histChange(t);
  if (!f) return;
  if (f === 'sched') { S.settings.schedule[+t.dataset.i] = t.value || null; return save(); }
  if (f === 'wnote') { S.active.notes = t.value; return save(); }
  const ex = S.active.exercises[+t.dataset.i];
  if (f === 'note') ex.note = t.value; else ex.sets[+t.dataset.j][f] = t.value === '' ? '' : (f === 'rir' ? t.value : +t.value);
  if (f === 'w') for (let k = +t.dataset.j + 1; k < ex.sets.length; k++) { // carry the weight down to later sets not yet completed
    if (ex.sets[k].done) continue; ex.sets[k].w = ex.sets[+t.dataset.j].w;
    const inp = document.querySelector(`[data-f="w"][data-i="${t.dataset.i}"][data-j="${k}"]`); if (inp) inp.value = ex.sets[k].w; }
  save();
});
document.addEventListener('input', e => { const t = e.target; if (t.dataset.f === 'wnote') { S.active.notes = t.value; save(); } });
function validateBackup(d) { // returns a list of problems; empty means safe to import
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['The file is not a backup from this app.'];
  const bad = [];
  ['exercises', 'templates', 'history'].forEach(k => { if (!Array.isArray(d[k])) bad.push(`Missing or invalid "${k}" list.`); });
  if (!d.settings || typeof d.settings !== 'object') bad.push('Missing "settings".');
  if (typeof d.v === 'number' && d.v > fresh().v) bad.push(`It was made by a newer version of the app (data version ${d.v}). Update the app first.`);
  if (Array.isArray(d.history)) d.history.forEach((h, i) => { if (!h || !Array.isArray(h.exercises) || typeof h.start !== 'number') bad.push(`Workout number ${i + 1} is damaged.`); });
  if (Array.isArray(d.templates)) d.templates.forEach((t, i) => { if (!t || !Array.isArray(t.ex)) bad.push(`Session number ${i + 1} is damaged.`); });
  if (d._photos && (typeof d._photos !== 'object' || Object.values(d._photos).some(v => typeof v !== 'string' || !v.startsWith('data:image/')))) bad.push('The photo data is damaged.');
  return bad.slice(0, 8);
}
function importFile(file) {
  if (!file) return; const rd = new FileReader();
  rd.onload = async () => {
    let d; try { d = JSON.parse(rd.result); } catch (x) { return alert('This file is not valid JSON, so nothing was imported.'); }
    const bad = validateBackup(d); if (bad.length) return alert('This backup cannot be imported:\n\n• ' + bad.join('\n• ') + '\n\nNothing was changed.');
    const ph = Object.keys(d._photos || {}).length;
    if (!confirm(`This will REPLACE everything on this device with the backup:\n\n• ${d.history.length} workouts\n• ${d.templates.length} sessions\n• ${d.exercises.length} exercises\n• ${(d.body || []).length} body entries and ${ph} photos\n\nYou currently have ${S.history.length} workouts here.\n\nContinue?`)) return;
    if (confirm('Download a backup of your CURRENT data first? (Recommended)')) await actions.export();
    const photos = d._photos || {}; delete d._photos; S = d; S.body = S.body || []; flush();
    Object.entries(photos).forEach(([id, v]) => kv.set('photo:' + id, v));
    alert('Backup restored. The app will now reload.'); setTimeout(() => location.reload(), 700); // reload applies any data upgrades
  };
  rd.readAsText(file);
}

/* ---------- Stage 2 helpers and views ---------- */
function sugFor(e) { const p = lastPerf(e.id); return p ? suggest(p, e.min, e.max, exInfo(e.id).db, S.settings) : null; }
function sugBox(e, i) {
  if (e.skipped) return ''; const s = sugFor(e);
  if (!s) return `<div class="sug">First time: use the starting weight, aim for ${e.min}–${e.max} reps and leave about 2–3 in reserve.</div>`;
  const cur = e.sets.find(x => !x.done), btn = s.w && cur && +cur.w !== s.w ? `<button class="s" data-act="accept" data-i="${i}" data-w="${s.w}">Use ${s.w}kg</button>` : '';
  return `<div class="sug">${esc(s.text)}${btn}</div>`;
}
function summaryExtra(h) {
  const pb = (h.pbs || []).map(p => `<div class="tag">🏆 ${esc(exName(p.id))}: ${esc(p.text)}</div>`).join('');
  const sg = h.exercises.filter(e => !e.skipped).map(e => { const s = suggest(e, e.min, e.max, exInfo(e.id).db, S.settings); return s ? `<div class="tag"><b>${esc(exName(e.id))}</b>: ${esc(s.text)}</div>` : ''; }).join('');
  return `<div class="card"><b>Personal bests</b>${pb || '<div class="tag">None this time. Consistency counts.</div>'}</div><div class="card"><b>Next time (suggestions only)</b>${sg || '<div class="tag">Complete some sets to get suggestions.</div>'}</div><div class="card"><b>Exercise order used</b><div class="tag">${esc(modeName(h.mode || 'fixed'))}: ${h.exercises.map(e => esc(exName(e.id))).join(' → ')}</div></div>`;
}
function planChange(t) {
  const p = t.dataset.p, e = S.templates[+t.dataset.t].ex[+t.dataset.i];
  if (p === 'tname' || p === 'tfocus') { const tt = S.templates[+t.dataset.t]; if (p === 'tname') { if (t.value.trim()) tt.name = t.value.trim(); } else { const v = t.value.trim(); tt.focusAuto = !v; tt.focus = v; } save(); return render(); }
  if (p === 'db') exInfo(e.id).db = +t.value; else if (p === 'lock') e.lock = t.checked; else if (['sets', 'min', 'max', 'w'].includes(p)) {
    if (t.value === '' && p !== 'w') return; e[p] = t.value === '' ? '' : (p === 'w' ? Math.max(0, +t.value) : Math.max(1, Math.round(+t.value)));
    if (p === 'min' && e.min > e.max) { e.max = e.min; save(); return render(); } if (p === 'max' && e.max < e.min) { e.min = e.max; save(); return render(); } }
  else if (p === 'ex') { e.id = t.value; e.pri = PRI_BY_KIND[exInfo(e.id).kind] || 'normal'; e.w = startW(e.id); e.pin = ''; e.lock = false; } else e[p] = t.value; save(); if (p === 'ex') render();
}
function exOptions(cur) { return Object.keys(GN).map(g => { const l = S.exercises.filter(x => x.group === g); return l.length ? `<optgroup label="${GN[g]}">${l.map(x => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>` : ''; }).join(''); }
function addToTemplate(ti, id) { // new exercise: reps from the library's recommendation where it has one
  const m = ((LIB[id] || {}).rec || '').match(/×\s*(\d+)(?:–(\d+))?/), min = m ? +m[1] : 10, max = m ? +(m[2] || m[1]) : 12;
  S.templates[ti].ex.push({ id, sets: 3, min, max, w: startW(id), pri: PRI_BY_KIND[exInfo(id).kind] || 'normal', pin: '', lock: false }); save(); render();
}
let planT = 0; // which session type is open in the editor
function rPlan() {
  if (planT >= S.templates.length) planT = 0;
  const ti = planT, t = S.templates[ti];
  const sel = (p, i, cur, opts) => `<select data-p="${p}" data-t="${ti}" data-i="${i}" aria-label="${p}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const exSel = (i, cur) => `<select class="grow" data-p="ex" data-t="${ti}" data-i="${i}" aria-label="Exercise ${i + 1}">${Object.keys(GN).map(g => { const l = S.exercises.filter(x => x.group === g); return l.length ? `<optgroup label="${GN[g]}">${l.map(x => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
  return `<button class="s" data-act="nav" data-v="workout">← Back</button><h1 style="margin-top:10px">Edit workouts</h1>
  <div class="chips" style="margin-bottom:10px">${S.templates.map((x, k) => `<button class="${k === ti ? 'on' : ''}" data-act="plantab" data-i="${k}">${esc(x.name)}</button>`).join('')}</div>
  <div class="mu" style="margin-bottom:10px">Pick an exercise from the list to replace it. Priority and pin are used by Smart and Priority order. "Fixed" keeps an exercise at its template position. Past workouts are never changed.</div>
  <div class="card"><b>Session</b><div class="grid2" style="margin-top:8px"><input data-p="tname" data-t="${ti}" value="${esc(t.name)}" aria-label="Session name"><input data-p="tfocus" data-t="${ti}" value="${esc(focusOf(t))}" placeholder="Focus (optional)" aria-label="Session focus"></div>
  <div class="tag" style="margin-top:6px">Focus updates automatically as you change exercises.${t.focusAuto === false ? ` Currently set by you. <button class="s" data-act="tfocusauto" data-t="${ti}">Use automatic</button>` : ''}</div>
  <div class="row" style="margin-top:8px"><span class="tag grow">Position ${ti + 1} of ${S.templates.length}</span><button class="s" data-act="tshift" data-d="-1">◀ Earlier</button><button class="s" data-act="tshift" data-d="1">Later ▶</button></div>
  <div class="row" style="margin-top:8px"><button class="s grow" data-act="tnew">+ New session</button><button class="s grow" data-act="tcopy" data-t="${ti}">Copy this one</button><button class="s d" data-act="tdel" data-t="${ti}">Delete</button></div></div>
  <div class="card"><b>Exercises</b>${t.ex.length ? '' : '<div class="mu" style="margin-top:6px">No exercises yet. Add some below.</div>'}${t.ex.map((e, i) => `<div style="margin-top:14px"><div class="row"><span class="tag">${i + 1}</span>${exSel(i, e.id)}<button class="s" data-act="tmove" data-t="${ti}" data-i="${i}" data-d="-1" aria-label="Move up">▲</button><button class="s" data-act="tmove" data-t="${ti}" data-i="${i}" data-d="1" aria-label="Move down">▼</button></div>
    <div class="row mini" style="margin-top:6px;flex-wrap:wrap">${sel('pri', i, e.pri, [['high', 'High'], ['normal', 'Normal'], ['low', 'Low']])}${sel('pin', i, e.pin, [['', 'No pin'], ...t.ex.map((_, k) => [k + 1, 'Pin ' + (k + 1)])])}${sel('db', i, exInfo(e.id).db, [[2, 'Two dumbbells'], [1, 'Single dumbbell'], [0, 'Bodyweight']])}
    <label class="mu"><input type="checkbox" style="width:auto;min-height:auto" data-p="lock" data-t="${ti}" data-i="${i}" ${e.lock ? 'checked' : ''}> Fixed</label></div>
    <div class="row mini" style="margin-top:6px"><label class="tag nf">Sets<input type="number" inputmode="numeric" min="1" data-p="sets" data-t="${ti}" data-i="${i}" value="${e.sets}"></label><label class="tag nf">Min reps<input type="number" inputmode="numeric" min="1" data-p="min" data-t="${ti}" data-i="${i}" value="${e.min}"></label><label class="tag nf">Max reps<input type="number" inputmode="numeric" min="1" data-p="max" data-t="${ti}" data-i="${i}" value="${e.max}"></label><label class="tag nf">Start kg<input type="number" inputmode="decimal" step="0.1" min="0" data-p="w" data-t="${ti}" data-i="${i}" value="${esc(e.w)}"></label><button class="s d" data-act="trm" data-t="${ti}" data-i="${i}" aria-label="Remove exercise">Remove</button></div></div>`).join('')}</div>
  <div class="card"><b>Add an exercise to ${esc(t.name)}</b><div class="row" style="margin-top:8px"><select id="tadd" class="grow" aria-label="Exercise to add">${exOptions('')}</select><button class="p" data-act="tadd" data-t="${ti}">Add</button></div></div>`;
}
let calcDb = 2, calcT = '';
const plateTxt = s => [s.side.length ? s.side.join(' + ') + 'kg on each side' : '', s.odd ? s.odd + 'kg on one side only' : ''].filter(Boolean).join(' plus ') || 'no plates (handle only)';
function calcHtml() {
  const T = +calcT; if (!T) return '';
  const r = plan(achievable(S.settings.plates, S.settings.handle, calcDb, S.settings.odd), T);
  const one = (x, lab) => `<div class="card"><b>${lab} ${x.total}kg per dumbbell</b><div class="mu">${plateTxt(x)}. Handle (${S.settings.handle}kg) included.${calcDb === 2 ? ' Make both dumbbells the same.' : ''}</div></div>`;
  if (r.exact.length) return `<div class="card done"><b>✓ ${T}kg is achievable</b></div>` + r.exact.map((x, k) => one(x, k ? 'Alternative:' : 'Use:')).join('');
  return `<div class="card"><b>${T}kg can't be made with balanced plates</b><div class="mu">Closest options:</div></div>${r.below ? one(r.below, 'Lower:') : ''}${r.above ? one(r.above, 'Higher:') : ''}`;
}
function rCalc() {
  const inv = S.settings.plates;
  return `<button class="s" data-act="nav" data-v="settings">← Back</button><h1 style="margin-top:10px">Dumbbell calculator</h1>
  <div class="card"><div class="chips">${[1, 2].map(n => `<button class="${calcDb === n ? 'on' : ''}" data-act="calcdb" data-n="${n}">${n === 1 ? 'One dumbbell' : 'Two dumbbells'}</button>`).join('')}</div>
  <div class="row" style="margin-top:10px"><input id="ct" type="number" inputmode="decimal" step="0.1" placeholder="Target kg per dumbbell (with handle)" value="${esc(calcT)}"><button class="p" data-act="calcgo">Go</button></div></div>
  <div class="card"><label class="row"><input type="checkbox" style="width:auto;min-height:auto" data-s="odd" ${S.settings.odd ? 'checked' : ''}><span>Allow one odd plate (smaller steps)</span></label><div class="mu" style="margin-top:6px">${S.settings.odd ? 'One 1.1kg or 2.3kg plate may go on one side only, so the dumbbell is slightly lopsided. Heavier plates stay matched. Keep collars tight. Progression suggestions use these smaller steps too.' : 'Off: only matched plates are used.'}</div></div>
  <div id="cres">${calcHtml()}</div><h2>Plate inventory</h2>
  <div class="card"><div class="mu">Handle: ${S.settings.handle}kg (change in Settings). Max ${MAX_PLATES} plates per dumbbell, matching on both sides.</div>
  ${Object.keys(inv).sort((a, b) => a - b).map(p => `<div class="row" style="margin-top:8px"><span style="width:70px">${p}kg</span><input type="number" min="0" aria-label="${p}kg plates owned" data-inv="${p}" value="${inv[p]}"></div>`).join('')}
  <div class="row" style="margin-top:8px"><input id="np" type="number" step="0.05" placeholder="New plate size (kg)"><button data-act="invadd">Add size</button></div>
  <button class="p big" style="margin-top:8px" data-act="invsave">Save inventory</button></div>`;
}
/* Editing a saved workout changes only that history record, never the template. */
function histChange(t) {
  const h = S.history.find(x => x.id === sel), f = t.dataset.h;
  if (f === 'dur') h.duration = Math.max(0, +t.value || 0) * 60000; else if (f === 'notes') h.notes = t.value;
  else { const e = h.exercises[+t.dataset.i]; if (f === 'note') e.note = t.value; else e.sets[+t.dataset.j][f] = t.value === '' ? '' : (f === 'rir' ? t.value : +t.value); }
  save();
}
function rEdit() {
  const h = S.history.find(x => x.id === sel); if (!h) return rHistory();
  return `<div class="row sp"><h1 style="margin:0">Edit workout</h1><button class="p" data-act="hfinish">Done</button></div>
  <div class="mu" style="margin:6px 0 12px">${esc(h.name)} · ${new Date(h.start).toLocaleDateString()}. Changes save automatically and don't affect your templates.</div>
  <div class="card"><b>Duration (minutes)</b><input type="number" inputmode="numeric" min="0" data-h="dur" value="${Math.round(h.duration / 60000)}" style="margin-top:8px"></div>
  ${h.exercises.map((e, i) => `<div class="card ${e.skipped ? 'skipped' : ''}"><div class="row sp"><b>${esc(exName(e.id))}</b><button class="s" data-act="hskip" data-i="${i}">${e.skipped ? 'Unskip' : 'Skip'}</button></div>
  ${e.skipped ? '' : `<div class="hd" style="margin-top:8px"><span>Set</span><span>kg</span><span>Reps</span><span>RIR</span><span></span></div>
  ${e.sets.map((s, j) => `<div class="set"><span class="n">${j + 1}</span>
    <input type="number" inputmode="decimal" step="0.1" min="0" aria-label="Weight kg" value="${esc(s.w)}" data-h="w" data-i="${i}" data-j="${j}">
    <input type="number" inputmode="numeric" min="0" aria-label="Reps" value="${esc(s.r)}" data-h="r" data-i="${i}" data-j="${j}">
    <select aria-label="Reps in reserve" data-h="rir" data-i="${i}" data-j="${j}">${['', '0', '1', '2', '3', '4'].map(v => `<option value="${v}" ${String(s.rir) === v ? 'selected' : ''}>${v === '' ? '–' : v === '4' ? '4+' : v}</option>`).join('')}</select>
    <button class="ck ${s.done ? 'on' : ''}" aria-label="Set complete" data-act="hdone" data-i="${i}" data-j="${j}">✓</button></div>`).join('')}
  <div class="row" style="margin-top:10px"><button class="s grow" data-act="hadd" data-i="${i}">+ Set</button><button class="s grow" data-act="hrm" data-i="${i}">− Set</button></div>
  <textarea data-h="note" data-i="${i}" placeholder="Notes">${esc(e.note)}</textarea>`}</div>`).join('')}
  <textarea data-h="notes" placeholder="Workout notes">${esc(h.notes)}</textarea>
  <button class="p big" style="margin-top:12px" data-act="hfinish">Done editing</button>`;
}
/* Drag to reorder (mouse and touch) using the ⠿ handle */
let drag = null;
document.addEventListener('pointerdown', e => { const g = e.target.closest('[data-drag]'); if (!g) return; drag = { i: +g.dataset.drag }; g.closest('.card').classList.add('drag'); e.preventDefault(); });
document.addEventListener('pointerup', e => { if (!drag) return; const from = drag.i; drag = null;
  const el = document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest && n.closest('[data-card]')).find(Boolean);
  if (el && +el.dataset.card !== from) { const l = S.active.exercises; l.splice(+el.dataset.card, 0, l.splice(from, 1)[0]); save(); } render(); });
document.addEventListener('pointercancel', () => { if (drag) { drag = null; render(); } });

(async function init() {
  try { await store.open(); S = await store.get(); } catch (e) { S = null; } if (!S || !Array.isArray(S.history)) S = fresh();
  // v2 migration: fill blank default weights (handle included) and add the handle setting; never touches weights you've set.
  if (S.v < 2) { S.settings.handle = S.settings.handle ?? HANDLE_KG; S.templates.forEach(t => t.ex.forEach(e => { if (e.w === '' || e.w == null) e.w = startW(e.id); })); S.v = 2; }
  // v3 migration: weights were revised to pairs of plates that can actually be made. Only replaces the old defaults, never a weight you changed.
  if (S.v < 3) { const old = { lat: 2.7, rfly: 2.7, fly: 4.4, shp: 6.4, tri: 6.4, curl: 6.4, ham: 6.4 };
    S.templates.forEach(t => t.ex.forEach(e => { if (e.id in old && e.w === old[e.id]) e.w = startW(e.id); })); S.v = 3; }
  // v4 migration: dumbbell count, exercise kind, priorities, order mode, plate inventory (existing values are kept).
  if (S.v < 4) { S.exercises.forEach(e => { if (e.db === undefined) { const m = EX_META[e.id]; e.db = m ? m[0] : 2; e.kind = m ? m[1] : 'isolation'; } });
    S.templates.forEach(t => t.ex.forEach(e => { if (!e.pri) { e.pri = PRI_BY_KIND[(EX_META[e.id] || [2, 'isolation'])[1]]; e.pin = ''; e.lock = false; } }));
    Object.assign(S.settings, { mode: S.settings.mode || 'smart', phase: S.settings.phase || 'auto', plates: S.settings.plates || { ...DEFAULT_PLATES } }); S.v = 4; }
  // v5 migration: add the new library exercises (keeps your own and custom exercises).
  if (S.v < 5) { DEFAULT_EXERCISES.forEach(d => { if (!S.exercises.some(e => e.id === d.id)) S.exercises.push({ ...d }); }); S.v = 5; }
  if (S.v < 6) { S.body = S.body || []; S.v = 6; } // v6: optional body & wellbeing entries
  // v7: templates now decide the number of sets. Raise any template exercise below 3 sets to 3 once (you can lower them again in Edit workouts).
  if (S.v < 7) { S.templates.forEach(t => t.ex.forEach(e => { if (e.sets < 3) e.sets = 3; })); S.v = 7; }
  // v8: session focus is automatic unless you typed your own (the original A/B/C wording counts as automatic).
  if (S.v < 8) { const dflt = ['Chest, shoulders, triceps', 'Back, rear delts, biceps, traps', 'Legs, glutes, abs']; S.templates.forEach(t => { t.focusAuto = !t.focus || dflt.includes(t.focus); if (t.focusAuto) t.focus = ''; }); S.v = 8; }
  render(); setInterval(tick, 250);
})();
