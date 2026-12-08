// Zapis meczu 2D (etap 1, docs/plan-prototyp-mecz.md) w formacie podglądu tools/podglad-ruchu.html:
// { version: 1, pitch: { w, h }, dt, scenarios: [...] }. Klipy kluczowych akcji (gol, strzał, obrona, faul, rożny)
// z klatkami co krok 0,2 s i czasem od początku klipu, oraz scenariusz „pelny-mecz” z klatkami zawodników co fullDt s
// i piłki co fullBallDt s (do oglądania x4-x8). Symulacja liczy gospodarzy zawsze w prawo; w zapisie druga połowa jest
// odbita (zmiana stron po przerwie).

import { ACT } from '../actions/config.js';
import { PITCH } from '../actions/pitch.js';

const GX = PITCH.length;
const GW = PITCH.width;
const r2 = (v) => Math.round(v * 100) / 100;
const wrap = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; else if (r <= -Math.PI) r += 2 * Math.PI; return r; };
const COLORS = [['#e8453c', '#ffb347'], ['#3c8de8', '#7dff7a']];
const PRIO = { gol: 0, strzal: 1, rozny: 2, faul: 3, obrona: 1, karny: 1, 'karny-wynik': 0 };

/**
 * Plik podglądu z wyniku playMatch. Zwraca obiekt JSON (do JSON.stringify).
 */
export function toViewerJSON(res) {
  const C = ACT.match2d;
  const { nf, nFrames, ids, half2, dt } = res.meta;
  const rec = res.rec;
  const N = ids.length;
  const info = new Map();
  res.teams.forEach((T, s) => T.players.forEach((p, i) => info.set(p.id, { label: `${p.label} ${p.pos}`, color: COLORS[s][p.pos === 'BR' ? 1 : 0], side: s, i })));
  // Indeks kroku -> klatka po odbiciu drugiej połowy; przy powtórzonym czasie (początek drugiej połowy) późniejsza.
  const tAt = (k) => rec[k * nf];
  const steps = [];
  for (let k = 0; k < nFrames; k++) {
    if (steps.length && tAt(k) <= tAt(steps[steps.length - 1]) + 1e-6) steps[steps.length - 1] = k; else steps.push(k);
  }
  const mir = (k) => tAt(k) >= half2 - 1e-6;
  const frameP = (k, j, t0) => {
    const o = k * nf + 4 + j * 4;
    let x = rec[o]; let y = rec[o + 1]; let f = rec[o + 3];
    if (mir(k)) { x = GX - x; y = GW - y; f = wrap(f + Math.PI); }
    return [r2(tAt(k) - t0), r2(x), r2(y), r2(rec[o + 2]), r2(f)];
  };
  const frameB = (k, t0) => {
    const o = k * nf;
    let x = rec[o + 1]; let y = rec[o + 2];
    if (mir(k)) { x = GX - x; y = GW - y; }
    return [r2(tAt(k) - t0), r2(x), r2(y), r2(rec[o + 3])];
  };
  const scenario = (id, title, desc, ks, kb, t0, t1, goal) => ({
    id, title, desc,
    players: ids.map((pid, j) => ({ id: pid, label: info.get(pid).label, color: info.get(pid).color, frames: ks.map((k) => frameP(k, j, t0)) })),
    ball: kb.map((k) => frameB(k, t0)),
    events: res.events.filter((e) => e[0] >= t0 - 1e-6 && e[0] <= t1 + 1e-6).map((e) => [r2(e[0] - t0), e[1], e[2]]),
    ...(goal ? { goal } : {}),
  });

  // Klipy: okna wokół kluczowych zdarzeń (strzał z rozstrzygnięciem w kilka sekund), sklejone przy nakładaniu.
  const wins = [];
  for (const [t, type, text, side] of res.keyEvents) {
    if (!(type in PRIO)) continue;
    const post = type === 'strzal' ? C.clipPost + 2 : C.clipPost;
    const a = Math.max(0, t - C.clipPre); const b = t + post;
    const half = t >= half2 ? 2 : 1;
    const last = wins[wins.length - 1];
    if (last && last.half === half && a <= last.b) {
      last.b = Math.max(last.b, b); last.items.push([type, text, side]); last.prio = Math.min(last.prio, PRIO[type]);
    } else wins.push({ a: half === 2 ? Math.max(a, half2) : Math.min(a, half2), b: half === 1 ? Math.min(b, half2 - dt) : b, half, items: [[type, text, side]], prio: PRIO[type] });
  }
  const chosen = wins.map((w, i) => ({ ...w, i })).sort((x, y) => x.prio - y.prio || x.i - y.i).slice(0, C.maxClips).sort((x, y) => x.a - y.a);
  const scenarios = [];
  for (const w of chosen) {
    const ks = steps.filter((k) => tAt(k) >= w.a - 1e-6 && tAt(k) <= w.b + 1e-6);
    if (ks.length < 2) continue;
    const main = w.items.find((it) => PRIO[it[0]] === w.prio) ?? w.items[0];
    // Bramka atakowana przez drużynę akcji (w zapisie: gospodarze w prawo w 1. połowie, w lewo w 2.).
    const side = main[2];
    let goal = null;
    if (side === 0 || side === 1) {
      const right = (side === 0) === (w.half === 1);
      const half = PITCH.goalWidth / 2;
      goal = { x: right ? GX : 0, y0: r2(GW / 2 - half), y1: r2(GW / 2 + half) };
    }
    scenarios.push(scenario(`klip-${scenarios.length + 1}`, main[1], w.items.map((it) => it[1]).join('; '), ks, ks, tAt(ks[0]), tAt(ks[ks.length - 1]), goal));
  }
  // Pełny mecz: zawodnicy co fullDt s, piłka co fullBallDt s.
  const every = (d) => Math.max(1, Math.round(d / dt));
  const kp = steps.filter((k, i) => i % every(C.fullDt) === 0 || i === steps.length - 1);
  const kb = steps.filter((k, i) => i % every(C.fullBallDt) === 0 || i === steps.length - 1);
  const [h, a] = res.teams;
  scenarios.push(scenario('pelny-mecz', `Pełny mecz: ${h.name} ${res.score[0]}:${res.score[1]} ${a.name}`,
    `Cały mecz (${h.formation} - ${a.formation}), zawodnicy co ${C.fullDt} s, piłka co ${C.fullBallDt} s; druga połowa po zmianie stron.`,
    kp, kb, 0, Infinity, null));
  return { version: 1, pitch: { w: GX, h: GW }, dt: 1, scenarios };
}
