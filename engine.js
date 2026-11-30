'use strict';
// Stage 2 logic: plate calculator, double progression, exercise ordering, personal bests, training phase.
const MAX_PLATES = 4; // per dumbbell; plates must be identical on both sides

// All plate combinations for nDb dumbbells (1 or 2), sorted by total weight (handle included).
// Plates are matched on both sides. With odd = true, one extra small plate (up to ODD_MAX kg) may go on one side only.
const ODD_MAX = 2.5;
function achievable(inv, handle, nDb, odd) {
  const sizes = Object.keys(inv).map(Number).sort((a, b) => a - b), out = [];
  const run = o => {
    const iv = { ...inv }; if (o !== null) { iv[o] = (iv[o] || 0) - nDb; if (iv[o] < 0) return; } // both dumbbells need the odd plate
    const lim = p => Math.floor((iv[p] || 0) / (2 * nDb)), maxSide = o !== null ? 1 : MAX_PLATES / 2; // keeps total plates <= 4
    const rec = (k, left, cur) => {
      if (k === sizes.length) { out.push({ side: cur.slice(), odd: o, total: +(cur.reduce((a, b) => a + b, 0) * 2 + (o || 0) + handle).toFixed(2) }); return; }
      for (let c = 0; c <= Math.min(lim(sizes[k]), left); c++) rec(k + 1, left - c, cur.concat(Array(c).fill(sizes[k])));
    };
    rec(0, maxSide, []);
  };
  run(null); if (odd) sizes.filter(p => p <= ODD_MAX).forEach(run);
  return out.sort((a, b) => a.total - b.total);
}
function plan(list, target) {
  const exact = list.filter(x => Math.abs(x.total - target) < .005);
  let below = null, above = null;
  list.forEach(x => { if (x.total < target - .005) below = x; else if (x.total > target + .005 && !above) above = x; });
  return { exact, below, above };
}

// Double progression. prev = last session's entry for the exercise. Never changes anything by itself.
function suggest(prev, min, max, db, st) {
  const d = prev.sets.filter(s => s.done); if (!d.length) return null;
  const reps = d.map(s => +s.r || 0), w = Math.max(...d.map(s => +s.w || 0)), n = prev.sets.length;
  const fail = d.some(s => s.rir !== '' && +s.rir === 0), allTop = reps.every(r => r >= max), low = reps.filter(r => r < min).length;
  const tgt = Math.min(max, Math.max(min, Math.min(...reps) + 1));
  if (!db) return { act: 'same', text: allTop ? `Hit ${max} reps on every set. Make it harder (slower reps or a pause).` : `Aim for ${tgt}+ reps on every set.` };
  const list = achievable(st.plates, st.handle, db, st.odd).map(x => x.total);
  const up = list.find(t => t > w + .005), dn = [...list].reverse().find(t => t < w - .005);
  if (allTop && d.length >= n && !fail) return up ? { act: 'up', w: up, text: `Every set hit ${max} reps. Try ${up}kg and rebuild from ${min} reps.` } : { act: 'same', w, text: `Every set hit ${max} reps, but your plates can't make a heavier weight.` };
  if (allTop && fail) return { act: 'same', w, text: `Hit ${max} reps but some sets were to failure. Repeat ${w}kg until about 1–2 reps are left.` };
  if (low > 0 && low * 2 >= d.length) return dn ? { act: 'down', w: dn, text: `Missed ${min} reps on ${low} of ${d.length} sets. Drop to ${dn}kg and keep 2–3 reps in reserve.` } : { act: 'same', w, text: `Missed ${min} reps on ${low} sets. Stay at ${w}kg and focus on technique.` };
  return { act: 'same', w, text: `Stay at ${w}kg. Aim for ${tgt}+ reps on every set.` };
}

// Exercise order: fixed | smart | priority. Pinned exercises go to their position, "fixed" ones stay at their template position.
function orderEx(ex, mode, kindOf, lastIds) {
  const items = ex.map((e, i) => ({ e, i, k: kindOf(e.id) }));
  if (mode === 'fixed') return items.map(x => x.e);
  const rk = { high: 0, normal: 1, low: 2 }, kr = { compound: 0, isolation: 1, core: 2 };
  const isFix = x => x.e.lock || x.e.pin, free = items.filter(x => !isFix(x)), fix = items.filter(isFix);
  const key = x => mode === 'priority' ? (x.k === 'core' ? 9 : rk[x.e.pri || 'normal'] * 3 + kr[x.k]) : kr[x.k] * 3 + rk[x.e.pri || 'normal'];
  const build = () => {
    const f = free.slice(); for (let i = f.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [f[i], f[j]] = [f[j], f[i]]; }
    f.sort((a, b) => key(a) - key(b)); // stable: random within equal keys
    fix.map(x => ({ x, p: x.e.pin ? +x.e.pin - 1 : x.i })).sort((a, b) => a.p - b.p).forEach(({ x, p }) => f.splice(Math.min(p, f.length), 0, x));
    return f.map(x => x.e);
  };
  let out = build();
  for (let n = 0; n < 10 && lastIds && out.map(e => e.id).join() === lastIds; n++) out = build();
  return out;
}

// Personal bests for a finished session compared with all earlier ones.
function pbs(rec, hist, info) {
  const out = [];
  rec.exercises.forEach(e => {
    if (e.skipped) return;
    const prev = hist.flatMap(h => h.exercises.filter(x => x.id === e.id && !x.skipped).flatMap(x => x.sets.filter(s => s.done)));
    const cur = e.sets.filter(s => s.done && +s.r > 0); if (!prev.length || !cur.length) return;
    const r = s => +s.r || 0, w = s => +s.w || 0;
    if (!info(e.id).db) { const m = Math.max(...prev.map(r)), c = Math.max(...cur.map(r)); if (c > m) out.push({ id: e.id, text: `${c} reps (previous best ${m})` }); return; }
    const pw = Math.max(...prev.map(w)), cw = Math.max(...cur.map(w));
    if (cw > pw) out.push({ id: e.id, text: `Heaviest yet: ${cw}kg` });
    else { const pr = prev.filter(s => w(s) === cw).map(r), cr = Math.max(...cur.filter(s => w(s) === cw).map(r)); if (pr.length && cr > Math.max(...pr)) out.push({ id: e.id, text: `${cr} reps at ${cw}kg` }); }
  });
  return out;
}

// Return-to-training guidance (adjustable in Settings).
function phase(S) {
  const f = S.history[0], p = S.settings.phase || 'auto';
  const wk = p === 'auto' ? (f ? Math.floor((Date.now() - f.start) / 6048e5) + 1 : 1) : +p;
  const text = wk <= 2 ? 'all your sets, around 3 reps in reserve' : wk <= 4 ? 'all your sets, 2–3 reps in reserve' : '1–2 reps in reserve on most sets; avoid failure on compounds';
  return { week: wk, text };
}
