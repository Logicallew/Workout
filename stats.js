'use strict';
/* Stage 4: statistics, personal bests and optional body / wellbeing tracking (photos stay on this device) */
let pTab = 'cal', per = 'w', stEx = '', stMet = 'w', bodyDate = null, bodyMet = 'weight';
const isoD = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const shortD = iso => { const p = iso.split('-'); return +p[2] + '/' + +p[1]; };
const stLb = kg => { const t = Math.round(kg * 2.20462); return Math.floor(t / 14) + 'st ' + (t % 14) + 'lb'; };
const BMET = { weight: 'Body weight (kg)', chest: 'Chest (cm)', waist: 'Waist (cm)', hips: 'Hips (cm)', arm: 'Arm (cm)', thigh: 'Thigh (cm)', mood: 'Mood (1–5)', energy: 'Energy (1–5)', wellbeing: 'Wellbeing (1–5)', sore: 'Soreness (1–5)' };

/* Photos live in IndexedDB under their own keys, separate from workout data. */
const kv = {
  ok: () => !!idb,
  get: k => new Promise(ok => { if (!idb) return ok(null); try { const q = idb.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); } catch (e) { ok(null); } }),
  set: (k, v) => new Promise(ok => { if (!idb) return ok(false); try { const t = idb.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(true); t.onerror = () => ok(false); } catch (e) { ok(false); } }),
  del: k => new Promise(ok => { if (!idb) return ok(false); try { const t = idb.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = () => ok(true); t.onerror = () => ok(false); } catch (e) { ok(false); } })
};
function fileToPhoto(file) { // shrink to max 1000px JPEG so storage stays small
  return new Promise((ok, no) => { const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .8)); };
    img.onerror = () => no(new Error('bad image')); img.src = url; });
}
function hydratePhotos() { document.querySelectorAll('img[data-ph]').forEach(async img => { const d = await kv.get('photo:' + img.dataset.ph); if (d) img.src = d; }); }
const _render0 = render; render = function () { _render0(); hydratePhotos(); };

/* ---------- Estimated calories (rough guide only) ----------
   Energy above resting = minutes x (MET - 1) x 3.5 x body kg / 200. Minutes come from your workout time, shared between
   exercises by how much lifting and resting each took. MET is higher for big compound lifts and for sets taken closer to failure. */
const kcalOn = () => S.settings.kcal !== false;
function kcalBW() { const b = [...S.body].reverse().find(x => x.weight); return b ? b.weight : (+S.settings.bw || 70); }
function kcalFor(h) {
  const rest = +S.settings.rest || 60, kg = kcalBW(), MET = { compound: 5, isolation: 4, core: 3.8 };
  const items = h.exercises.map(e => {
    if (e.skipped) return null; const d = e.sets.filter(s => s.done); if (!d.length) return null;
    const reps = d.reduce((t, s) => t + (+s.r || 0), 0), work = reps * 3 + d.length * rest; // seconds of lifting plus resting
    const rirs = d.map(s => s.rir).filter(r => r !== '' && r != null).map(Number), avg = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : 2.5;
    return { work, met: (MET[exInfo(e.id).kind] || 4) * (avg <= 1 ? 1.1 : avg >= 4 ? .9 : 1) }; });
  const sumWork = items.reduce((t, x) => t + (x ? x.work : 0), 0); if (!sumWork) return { total: 0, by: [] };
  const est = sumWork * 1.3 / 60, dur = h.duration / 60000, mins = dur > 0 ? Math.min(dur, est * 1.6) : est; // cap so idle time on the timer cannot inflate it
  const by = items.map(x => x ? Math.round(mins * (x.work / sumWork) * (x.met - 1) * 3.5 * kg / 200) : 0);
  return { total: by.reduce((a, b) => a + b, 0), by };
}

/* ---------- Progress tab ---------- */
function rHistory() {
  const tabs = [['cal', 'Calendar'], ['stats', 'Stats']]; if (S.settings.body !== false) tabs.push(['body', 'Body']);
  if (!tabs.some(t => t[0] === pTab)) pTab = 'cal';
  return `<h1>Progress</h1><div class="chips" style="margin-bottom:12px">${tabs.map(([v, l]) => `<button class="${pTab === v ? 'on' : ''}" data-act="ptab" data-tab="${v}">${l}</button>`).join('')}</div>` + (pTab === 'stats' ? statsHtml() : pTab === 'body' ? bodyHtml() : rCalendar());
}
function buckets(p) { // last 8 weeks or 6 months
  const out = [], n = p === 'w' ? 8 : 6;
  for (let i = n - 1; i >= 0; i--) {
    let s, e, l;
    if (p === 'w') { s = new Date(weekStart()); s.setDate(s.getDate() - 7 * i); e = new Date(s); e.setDate(e.getDate() + 7); l = s.getDate() + '/' + (s.getMonth() + 1); }
    else { const b = new Date(); s = new Date(b.getFullYear(), b.getMonth() - i, 1); e = new Date(b.getFullYear(), b.getMonth() - i + 1, 1); l = s.toLocaleDateString(undefined, { month: 'short' }); }
    const hs = S.history.filter(h => h.start >= s.getTime() && h.start < e.getTime()), t = hs.map(totals), sum = k => t.reduce((a, x) => a + x[k], 0);
    out.push({ l, kcal: kcalOn() ? hs.reduce((a, h) => a + kcalFor(h).total, 0) : 0, n: hs.length, v: Math.round(sum('vol')), sets: sum('sets'), reps: sum('reps'), min: Math.round(hs.reduce((a, h) => a + h.duration, 0) / 60000) });
  }
  return out;
}
function exSeries(id, met) { // per-session value for one exercise (most recent 10 sessions)
  const db = exInfo(id).db;
  return S.history.map(h => { const e = h.exercises.find(x => x.id === id && !x.skipped), d = e ? e.sets.filter(s => s.done && +s.r > 0) : []; if (!d.length) return null;
    const v = met === 'r' ? Math.max(...d.map(s => +s.r)) : met === 'v' ? Math.round(d.reduce((t, s) => t + (+s.w || 0) * (+s.r), 0)) : (db ? Math.max(...d.map(s => +s.w || 0)) : Math.max(...d.map(s => +s.r)));
    const dt = new Date(h.start); return { v, l: dt.getDate() + '/' + (dt.getMonth() + 1) }; }).filter(Boolean).slice(-10);
}
function allTimeBests() {
  const out = [];
  S.exercises.forEach(x => { let best = null; const db = exInfo(x.id).db;
    S.history.forEach(h => { const e = h.exercises.find(y => y.id === x.id && !y.skipped); if (e) e.sets.filter(s => s.done && +s.r > 0).forEach(s => {
      const k = db ? [(+s.w || 0), +s.r] : [+s.r, 0]; if (!best || k[0] > best.k[0] || (k[0] === best.k[0] && k[1] > best.k[1])) best = { k, s, t: h.start }; }); });
    if (best) out.push({ id: x.id, text: db ? `${best.s.w || 0}kg × ${best.s.r}` : `${best.s.r} reps`, t: best.t }); });
  return out.sort((a, b) => exName(a.id).localeCompare(exName(b.id)));
}
function statsHtml() {
  if (!S.history.length) return '<div class="mu">Complete a workout and your stats will appear here.</div>';
  const b = buckets(per), cur = b[b.length - 1], pv = b[b.length - 2], wk = buckets('w'), active = wk.filter(x => x.n > 0).length, avg = (wk.reduce((t, x) => t + x.n, 0) / wk.length).toFixed(1);
  const unit = per === 'w' ? 'week' : 'month', diff = (a, p) => (a - p >= 0 ? '+' : '') + (a - p) + ' vs last ' + unit;
  const tile = (v, l, d) => `<div class="stat"><b>${v}</b><span class="mu">${l}</span><div class="tag">${d}</div></div>`;
  const chip = (v, l) => `<button class="s ${per === v ? 'on' : ''}" data-act="per" data-p="${v}">${l}</button>`;
  const cand = S.exercises.map(e => ({ id: e.id, n: exSeries(e.id, 'w').length })).filter(x => x.n >= 1).sort((a, b) => b.n - a.n);
  const id = cand.some(x => x.id === stEx) ? stEx : (cand[0] || {}).id, ser = id ? exSeries(id, stMet) : [];
  const sel = (k, cur, opts) => `<select data-st="${k}" aria-label="${k}">${opts.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const bests = allTimeBests();
  return `<div class="chips" style="margin-bottom:10px">${chip('w', 'Weekly')}${chip('m', 'Monthly')}</div>
  <div class="grid3">${tile(cur.n, 'workouts', pv ? diff(cur.n, pv.n) : '')}${tile(cur.sets, 'sets', pv ? diff(cur.sets, pv.sets) : '')}${tile(cur.reps, 'reps', pv ? diff(cur.reps, pv.reps) : '')}${tile(kfmt(cur.v), 'kg volume', '')}${tile(cur.min, 'minutes', '')}${tile(cur.n ? Math.round(cur.min / cur.n) : 0, 'min per workout', '')}</div>
  <div class="card" style="margin-top:12px"><b>Consistency</b><div class="mu">You trained in ${active} of the last 8 weeks, averaging ${avg} workouts a week. Rest weeks happen, and it's the long run that counts.</div></div>
  <div class="card"><b>Workouts per ${unit}</b>${svgBars(b.map(x => x.n), b.map(x => x.l))}</div>
  <div class="card"><b>Volume per ${unit} (kg)</b>${svgBars(b.map(x => x.v), b.map(x => x.l))}</div>
  <div class="card"><b>Training time per ${unit} (minutes)</b>${svgBars(b.map(x => x.min), b.map(x => x.l))}</div>
  ${kcalOn() ? `<div class="card"><b>Estimated calories per ${unit}</b><div class="mu">Roughly ${cur.kcal} kcal this ${unit}${cur.n ? ', about ' + Math.round(cur.kcal / cur.n) + ' per workout' : ''}. A rough guide only, often 30 to 50 percent out.</div>${svgBars(b.map(x => x.kcal), b.map(x => x.l))}</div>` : ''}
  ${id ? `<div class="card"><div class="row sp" style="gap:6px">${sel('stEx', id, cand.map(x => [x.id, exName(x.id)]))}${sel('stMet', stMet, [['w', exInfo(id).db ? 'Heaviest set' : 'Most reps'], ['r', 'Best reps'], ['v', 'Volume']])}</div><div class="mu" style="margin:6px 0">Last ${ser.length} session${ser.length === 1 ? '' : 's'}</div>${ser.length > 1 ? svgLine(ser) : '<div class="mu">Needs two sessions to draw a trend.</div>'}</div>` : ''}
  <div class="card"><b>Personal bests</b>${bests.map(x => `<div class="row sp tag"><span>${esc(exName(x.id))}</span><span>${esc(x.text)}</span></div>`).join('')}<div class="mu" style="margin-top:6px">Heaviest set (then most reps). Bodyweight exercises show most reps.</div></div>
  <button class="big" data-act="mapgo">See which muscles you've trained</button>`;
}

/* ---------- Body & wellbeing (all optional) ---------- */
function bodyHtml() {
  const date = bodyDate || isoD(new Date()), en = S.body.find(b => b.date === date) || {};
  const num = (k, ph) => `<input id="bf-${k}" type="number" inputmode="decimal" step="0.1" min="0" placeholder="${ph}" aria-label="${ph}" value="${en[k] ?? ''}">`;
  const rt = (k, l) => `<div><label class="tag">${l}</label><select id="bf-${k}" aria-label="${l}"><option value="">–</option>${[1, 2, 3, 4, 5].map(v => `<option value="${v}" ${en[k] === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`;
  const ser = S.body.filter(b => b[bodyMet]).slice(-12).map(b => ({ v: b[bodyMet], l: shortD(b.date) }));
  const thumb = id => `<span class="ph"><img class="thumb" data-ph="${id}" data-act="phview" data-id="${id}" alt="Progress photo"><button class="s d" data-act="phdel" data-id="${id}" data-date="${date}" aria-label="Remove photo">✕</button></span>`;
  const rows = [...S.body].reverse().slice(0, 8).map(b => `<div class="card"><div class="row sp"><b>${new Date(b.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</b><span><button class="s" data-act="bedit" data-date="${b.date}">Edit</button> <button class="s d" data-act="bdel" data-date="${b.date}">Delete</button></span></div>
    ${b.weight ? `<div class="tag">${b.weight}kg (${stLb(b.weight)})</div>` : ''}${['chest', 'waist', 'hips', 'arm', 'thigh'].filter(k => b[k]).length ? `<div class="tag">${['chest', 'waist', 'hips', 'arm', 'thigh'].filter(k => b[k]).map(k => k[0].toUpperCase() + k.slice(1) + ' ' + b[k] + 'cm').join(' · ')}</div>` : ''}
    ${['mood', 'energy', 'wellbeing', 'sore'].filter(k => b[k]).length ? `<div class="tag">${['mood', 'energy', 'wellbeing', 'sore'].filter(k => b[k]).map(k => (k === 'sore' ? 'Soreness' : k[0].toUpperCase() + k.slice(1)) + ' ' + b[k] + '/5').join(' · ')}</div>` : ''}${b.note ? `<div class="tag">${esc(b.note)}</div>` : ''}${(b.photos || []).map(thumb).join('')}</div>`).join('');
  return `<div class="mu" style="margin-bottom:10px">Everything here is optional and stays on this device. Fill in only what you want.</div>
  <div class="card"><b>Log an entry</b><input id="bf-date" type="date" data-st="bodyDate" value="${date}" style="margin-top:8px" aria-label="Date">
  <div class="grid2" style="margin-top:8px">${num('weight', 'Body weight (kg)')}${num('chest', 'Chest (cm)')}${num('waist', 'Waist (cm)')}${num('hips', 'Hips (cm)')}${num('arm', 'Arm (cm)')}${num('thigh', 'Thigh (cm)')}</div>
  <div class="grid2" style="margin-top:8px">${rt('mood', 'Mood (1 low, 5 great)')}${rt('energy', 'Energy (1 low, 5 high)')}${rt('wellbeing', 'Wellbeing (1–5)')}${rt('sore', 'Soreness (1 none, 5 very)')}</div>
  <textarea id="bf-note" placeholder="Notes">${esc(en.note || '')}</textarea>
  ${(en.photos || []).map(thumb).join('')}<div style="margin-top:8px"><label class="tag">Add progress photos</label><input id="bf-photo" type="file" accept="image/*" multiple></div>
  <button class="p big" style="margin-top:10px" data-act="bsave">Save entry</button></div>
  <div class="card"><div class="row sp"><b>Trend</b><select data-st="bodyMet" aria-label="Metric" style="width:auto">${Object.entries(BMET).map(([k, l]) => `<option value="${k}" ${bodyMet === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${ser.length > 1 ? svgLine(ser) : '<div class="mu" style="margin-top:6px">Log this at least twice to see a trend.</div>'}</div>
  ${rows ? '<h2>Recent entries</h2>' + rows : ''}`;
}
const delPhotos = ids => (ids || []).forEach(id => kv.del('photo:' + id));
Object.assign(actions, {
  ptab: d => { pTab = d.tab; render(); }, per: d => { per = d.p; render(); },
  mapgo: () => { view = 'exercises'; exTab = 'map'; render(); },
  bedit: d => { bodyDate = d.date; render(); scrollTo(0, 0); },
  bdel: d => { if (!confirm('Delete this entry and its photos?')) return; const b = S.body.find(x => x.date === d.date); if (b) delPhotos(b.photos); S.body = S.body.filter(x => x.date !== d.date); save(); render(); },
  phdel: d => { if (!confirm('Remove this photo?')) return; const b = S.body.find(x => x.date === d.date); if (b) { b.photos = (b.photos || []).filter(i => i !== d.id); kv.del('photo:' + d.id); save(); render(); } },
  phview: d => { const m = $('#modal'); m.innerHTML = `<div class="wrap"><button data-act="closeinfo">Close</button><img data-ph="${d.id}" alt="Progress photo" style="width:100%;margin-top:10px;border-radius:12px"></div>`; m.hidden = false; hydratePhotos(); },
  bsave: async () => {
    const date = $('#bf-date').value || isoD(new Date()), n = id => { const v = parseFloat($('#bf-' + id).value); return isFinite(v) && v > 0 ? v : undefined; }, r = id => +$('#bf-' + id).value || undefined;
    const files = [...$('#bf-photo').files], vals = { weight: n('weight'), chest: n('chest'), waist: n('waist'), hips: n('hips'), arm: n('arm'), thigh: n('thigh'), mood: r('mood'), energy: r('energy'), wellbeing: r('wellbeing'), sore: r('sore'), note: $('#bf-note').value.trim() };
    let en = S.body.find(b => b.date === date); const had = !!en;
    if (!had) { if (!files.length && !Object.values(vals).some(Boolean)) return alert('Nothing to save yet. Fill in anything you like.'); en = { id: uid(), date, photos: [] }; S.body.push(en); }
    Object.assign(en, vals);
    if (files.length) { if (!kv.ok()) alert('Photos need browser storage, which is blocked here. The rest of the entry was saved.');
      else for (const f of files) { try { const data = await fileToPhoto(f), id = uid(); if (await kv.set('photo:' + id, data)) en.photos.push(id); } catch (e) { alert('One photo could not be read.'); } } }
    S.body.sort((a, b) => a.date.localeCompare(b.date)); save(); bodyDate = date; render();
  },
  export: async () => { const out = JSON.parse(JSON.stringify(S)); out._photos = {};
    for (const b of S.body || []) for (const id of b.photos || []) { const v = await kv.get('photo:' + id); if (v) out._photos[id] = v; }
    S.settings.lastExport = Date.now(); save(); out.settings.lastExport = S.settings.lastExport; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })); a.download = 'workout-backup-' + isoD(new Date()) + '.json'; a.click(); }
});
document.addEventListener('change', e => { const t = e.target, k = t.dataset && t.dataset.st; if (!k) return;
  if (k === 'stEx') stEx = t.value; else if (k === 'stMet') stMet = t.value; else if (k === 'bodyMet') bodyMet = t.value; else if (k === 'bodyDate') bodyDate = t.value || null; render(); });
