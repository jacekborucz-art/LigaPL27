// Krok M4 (docs/plan-krok-m4.md): bramka (src/engine/actions/goal.js), strzał (shots.js) i bramkarz (keeper.js).
// Testy z planu: bramkarz na dwusiecznej kąta (odchylenie najwyżej kilka stopni), bliższy słupek zakryty przy ostrym
// kącie, przy sam na sam dalej od linii niż przy strzale z 25 m, mocny strzał w róg z bliska broniony rzadziej niż
// słaby w środek, strzał w środek łapany częściej niż odbijany, REF 18 broni częściej niż REF 8, wysokie CHW łapie
// częściej i rzadziej odbija przed siebie, strzał zasłonięty broniony rzadziej, strzał z daleka częściej, słupek
// i poprzeczka przy strzałach w okolice słupka, piłka nad poprzeczką to nie gol, powtarzalność, brak NaN, zasady ruchu
// M1, płynność przy zmianie atrybutów bramkarza (poniżej 5 p.p. między sąsiednimi wartościami), skuteczność obron
// ok. 65-75 % celnych strzałów [SZAC] wyraźnie zależna od odległości. Błąd bramkarza (decyzja właściciela Dec 2, 2026):
// częściej przy niskim CHW i OPA w deszczu, nigdy poza zasięgiem, płynnie po CHW i OPA. Wyjście do luźnej piłki
// i dośrodkowania (podstawowo). Gra bez zmian: goal.js, shots.js i keeper.js nie są używane w meczu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT } from '../src/engine/actions/config.js';
import {
  goalOf, flightFrom, flightResult, classifyCross, lineCross,
} from '../src/engine/actions/goal.js';
import { planShot, shotFlight, scatterShot, sampleShot, zoneTarget } from '../src/engine/actions/shots.js';
import {
  keeperParams, keeperSpot, bisectorAngle, runKeeperScene, resolveShot, reachR, errorChance, crossCall, rushCall,
  isOneOnOne, screenDelay, bestContact, ooExitDepth,
} from '../src/engine/actions/keeper.js';
import { ballParams, ballPath } from '../src/engine/actions/ball.js';
import { createState, moveParams } from '../src/engine/actions/motion.js';
import { Rng } from '../src/core/rng.js';

const DT = ACT.step;
const KP = ACT.keeper;
const G = goalOf();
const BP = ballParams();
const DEG = 180 / Math.PI;
const pct = (a, b) => (b > 0 ? (100 * a) / b : 0);
const GL_VMAX = ACT.goal.shot.vMax;

/** Seria strzałów z jednego miejsca w strefę (rozrzut startu bramkarza i miejsca strzału): odsetki wyników. */
function series(shot, keeper = {}, n = 1200, extra = {}) {
  const c = { n: 0, on: 0, saved: 0, catch: 0, front: 0, touched: 0, blad: 0, wood: 0 };
  const out = {};
  for (let s = 1; s <= n; s++) {
    const r = runKeeperScene({ shot, keeper: { attr: keeper }, record: false, ...extra }, s);
    c.n++;
    out[r.outcome] = (out[r.outcome] ?? 0) + 1;
    if (r.rec.res0.wood) c.wood++;
    if (r.onTarget) { c.on++; if (r.saved) c.saved++; }
    if (r.save === 'catch') c.catch++;
    if (r.save === 'front') c.front++;
    if (r.save === 'blad') c.blad++;
    if (r.touched) c.touched++;
  }
  return { ...c, out, save: pct(c.saved, c.on) };
}

/** Mieszanka meczowa strzałów (sampleShot, strzelcy z atrybutami 10): ten sam strzał dla danego ziarna. */
function mix(keeper = {}, n = 2000, extra = {}) {
  const c = { on: 0, saved: 0, band: [[0, 0], [0, 0], [0, 0]], catch: 0, blad: 0, touched: 0 };
  for (let s = 1; s <= n; s++) {
    const p = sampleShot(new Rng(s * 7919 + 13), { attr: {} });
    const r = runKeeperScene({ shot: { x: p.x, y: p.y, ty: p.ty, tz: p.tz, speed: p.speed }, keeper: { attr: keeper }, record: false, ...extra }, s);
    if (!r.onTarget) continue;
    c.on++; c.band[p.band][0]++;
    if (r.saved) { c.saved++; c.band[p.band][1]++; }
    if (r.save === 'catch') c.catch++;
    if (r.save === 'blad') c.blad++;
    if (r.touched) c.touched++;
  }
  return { ...c, save: pct(c.saved, c.on), bands: c.band.map(([a, b]) => pct(b, a)) };
}

test('bramka: geometria 7,32 x 2,44 i wynik przejścia przez linię', () => {
  assert.ok(Math.abs(G.y1 - G.y0 - 7.32) < 1e-9);
  assert.equal(G.h, 2.44);
  const c = (y, z, vx = 25, vy = 0, vz = 0) => classifyCross({ t: 0.5, x: G.x, y, z, vx, vy, vz }, G);
  assert.equal(c(34, 1).kind, 'gol');
  assert.equal(c(34, 2.7).kind, 'nad');
  assert.equal(c(25, 0.5).kind, 'obok');
  // Środek słupka: odbicie w pole; muśnięcie od środka bramki: gol; od zewnątrz: obok.
  const post = G.y0 - ACT.goal.postR;
  const r = ACT.goal.ballR + ACT.goal.postR;
  assert.equal(c(post, 1).kind, 'slupek');
  assert.ok(c(post, 1).rebound.vx < 0);
  assert.equal(c(post + 0.95 * r, 1).kind, 'gol');
  assert.equal(c(post + 0.95 * r, 1).wood, 'slupek');
  assert.equal(c(post - 0.95 * r, 1).kind, 'obok');
  // Poprzeczka: środek odbija w pole, muśnięcie od dołu do bramki, od góry nad bramkę.
  const bar = G.h + ACT.goal.postR;
  assert.equal(c(34, bar).kind, 'poprzeczka');
  assert.equal(c(34, bar - 0.95 * r).kind, 'gol');
  assert.equal(c(34, bar + 0.95 * r).kind, 'nad');
});

test('bramka: odbicie od słupka i poprzeczki z kąta toru (parametr zderzenia prostopadle do toru)', () => {
  // Przegląd QA M4: wcześniej liczyła się tylko odległość w poprzek w chwili przejścia linii.
  const post = G.y0 - ACT.goal.postR;
  const c = (y, z, vx, vy, vz = 0) => classifyCross({ t: 0.5, x: G.x, y, z, vx, vy, vz }, G);
  // Piłka 0,3 m od osi słupka: prosto mija słupek (gol), bardzo skośnie wzdłuż linii zahacza o słupek.
  assert.equal(c(post + 0.3, 1, 25, 0).wood, null);
  assert.equal(c(post + 0.3, 1, 3, 25).wood, 'slupek');
  // Skośny tor od zewnątrz do środka bramki, styk po stronie światła: gol po słupku; od środka na zewnątrz: odbicie albo obok.
  const inw = c(post + 0.12, 1, 20, 12);
  assert.equal(inw.wood, 'slupek');
  // Poprzeczka: piłka spadająca stromo 0,3 m pod osią poprzeczki zahacza o nią, lecąca poziomo nie.
  const bar = G.h + ACT.goal.postR;
  assert.equal(c(34, bar - 0.3, 25, 0, 0).wood, null);
  assert.equal(c(34, bar - 0.3, 3, 0, -25).wood, 'poprzeczka');
  // Tor prostopadły do linii: wynik jak wcześniej (środek słupka odbija w pole).
  assert.equal(c(post, 1, 25, 0).kind, 'slupek');
  for (const k of [inw]) for (const v of Object.values(k.rebound)) assert.ok(Number.isFinite(v));
});

test('strzał: plan trafia w zadany punkt bramki na zadanej wysokości (lot z ball.js)', () => {
  for (const [x, y, ty, tz, v] of [[89, 34, 36.5, 0.5, 25], [80, 25, 31, 2.1, 28], [99, 40, 34, 1.2, 20], [94, 34, 32, 0, 22]]) {
    const p = planShot(x, y, ty, tz, v, G);
    const res = flightResult(shotFlight(p, BP), G);
    assert.equal(res.kind, 'gol');
    assert.ok(Math.abs(res.cross.y - ty) < 0.02, `y ${res.cross.y} wobec ${ty}`);
    assert.ok(Math.abs(res.cross.z - tz) < 0.03, `z ${res.cross.z} wobec ${tz}`);
  }
  // Lot z wysokości: ta sama parabola co kopnięcie z ziemi (flightFrom).
  const F = flightFrom(100, 34, 1.5, 0, 10, 2, BP);
  const c = lineCross(F, G);
  assert.ok(c && c.t > 0 && Number.isFinite(c.z));
  assert.ok(Math.abs(c.z - (1.5 + 2 * c.t - 9.81 * c.t * c.t / 2)) < 1e-6);
});

test('strzał: przy zbyt wysokim celu tor najbliższy celowi, celność płynna po sile, wejścia nie-liczby bez NaN', () => {
  // Przegląd QA M4 (W2): słaby strzał 10 m/s z 16 m w górę bramki leciał lobem pod 40 st. (0 % celnych), 11 m/s 100 %.
  for (const v of [9, 10, 11, 12]) {
    const p = planShot(89, 34, 35, 2.0, v, G);
    assert.equal(flightResult(shotFlight(p, BP), G).kind, 'gol', `${v} m/s`);
  }
  for (const [x, tz] of [[89, 1.2], [80, 1.2], [84, 1.0]]) {
    let prev = null;
    const row = [];
    for (let v = 10; v <= 30; v++) {
      let on = 0;
      for (let k = 1; k <= 800; k++) {
        if (flightResult(shotFlight(scatterShot(new Rng(k), { attr: {} }, x, 34, 35, tz, v, G), BP), G).kind === 'gol') on++;
      }
      const c = pct(on, 800);
      row.push(c.toFixed(1));
      if (prev != null) assert.ok(Math.abs(c - prev) < 5, `celność ${x}, ${tz}: ${row.join(' ')}`);
      prev = c;
    }
  }
  const p = planShot(NaN, Infinity, NaN, NaN, NaN, G);
  for (const v of Object.values(p)) if (typeof v === 'number') assert.ok(Number.isFinite(v));
  const r = runKeeperScene({ shot: { x: NaN, y: NaN, ty: NaN, tz: NaN, speed: NaN } }, 1);
  assert.ok(r.events.every((e) => !/NaN|Infinity/.test(e[2])));
});

test('rozrzut strzału obraca kierunek lotu: strzał z linii końcowej nie leci do tyłu', () => {
  // Przegląd QA M4 (W4): przy kierunku ponad 90 st. rzutowanie celu na linię odwracało strzał.
  const base = Math.atan2(31 - 22, G.x - 104.8);
  let back = 0;
  for (let s = 1; s <= 2000; s++) {
    const p = scatterShot(new Rng(s), { attr: { WYK: 4, TEC: 4 } }, 104.8, 22, 31, 1, 22, G);
    const d = Math.abs(Math.atan2(Math.sin(p.dir - base), Math.cos(p.dir - base))) * DEG;
    assert.ok(d < 15, `odchylenie ${d.toFixed(1)} st. (ziarno ${s})`);
    if (Math.cos(p.dir) * G.dir <= 0) back++;
    assert.ok(Math.sin(p.dir) > 0, `strzał odwrócony (ziarno ${s})`);
  }
  assert.ok(back > 0, 'brak strzałów z kierunkiem od bramki (test nie sprawdza przypadku z raportu)');
});

test('piłka nad poprzeczką nie jest golem', () => {
  for (const tz of [2.7, 3.2, 4]) {
    const res = flightResult(shotFlight(planShot(88, 34, 34, tz, 26, G), BP), G);
    assert.equal(res.kind, 'nad');
    for (let s = 1; s <= 200; s++) {
      const r = runKeeperScene({ shot: { x: 88, y: 34, ty: 34, tz, speed: 26 }, record: false, startJitter: false }, s);
      assert.notEqual(r.outcome, 'gol');
      assert.equal(r.onTarget, false);
    }
  }
});

test('ustawienie: bramkarz na dwusiecznej kąta (odchylenie najwyżej kilka stopni)', () => {
  const kp = keeperParams({});
  for (const [bx, by] of [[89, 34], [89, 26], [85, 45], [94, 28], [80, 20], [95, 40], [75, 50]]) {
    const sp = keeperSpot(bx, by, kp, { goal: G });
    const ang = Math.atan2(sp.y - by, sp.x - bx);
    const dev = Math.abs(ang - bisectorAngle(bx, by, G)) * DEG;
    assert.ok(dev < 3, `(${bx}, ${by}): odchylenie ${dev.toFixed(2)} st.`);
    assert.ok(sp.depth >= KP.lineMin && sp.depth < 12);
  }
});

test('ustawienie: przy ostrym kącie bliższy słupek zakryty', () => {
  const kp = keeperParams({});
  for (const [bx, by] of [[100, 18], [98, 22], [101, 25], [97, 50]]) {
    const sp = keeperSpot(bx, by, kp, { goal: G });
    const near = by < G.yc ? G.y0 : G.y1;
    // Odległość bramkarza od linii piłka-bliższy słupek mniejsza niż zasięg ustawienia (rzut z miejsca, covR),
    // a bramkarz po stronie bliższego słupka.
    const dx = G.x - bx; const dy = near - by;
    const L = Math.hypot(dx, dy);
    const perp = Math.abs((sp.x - bx) * dy - (sp.y - by) * dx) / L;
    assert.ok(perp < KP.covR, `(${bx}, ${by}): ${perp.toFixed(2)} m od linii do bliższego słupka`);
    assert.ok(by < G.yc ? sp.y < G.yc : sp.y > G.yc);
  }
});

test('ustawienie: przy sam na sam dalej od linii niż przy strzale z 25 m; WYJ wysuwa', () => {
  const kp = keeperParams({});
  const d25 = keeperSpot(80, 34, kp, { goal: G }).depth;
  const d1 = keeperSpot(95, 34, kp, { goal: G, oneOnOne: true }).depth;
  assert.ok(d1 > d25 + 2, `sam na sam ${d1.toFixed(2)} m, 25 m ${d25.toFixed(2)} m`);
  assert.ok(isOneOnOne(88, 34, [], G));
  assert.ok(!isOneOnOne(88, 34, [{ x: 95, y: 34.5 }], G));
  // Scena sam na sam: głębokość w chwili strzału.
  let deep = 0; let n = 0;
  for (let s = 1; s <= 100; s++) {
    const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 70, y: 32 }, record: false }, s);
    deep += r.stats.depthAtShot; n++;
  }
  assert.ok(deep / n > d25 + 1, `sam na sam w scenie ${(deep / n).toFixed(2)} m`);
  const hi = keeperParams({ attr: { WYJ: 18 } });
  const lo = keeperParams({ attr: { WYJ: 4 } });
  assert.ok(keeperSpot(86, 30, hi, { goal: G }).depth > keeperSpot(86, 30, lo, { goal: G }).depth);
  assert.ok(keeperSpot(60, 34, hi, { goal: G }).depth > keeperSpot(60, 34, lo, { goal: G }).depth);
});

test('mocny strzał w róg z bliska broniony rzadziej niż słaby w środek; środek łapany częściej niż odbijany', () => {
  const hard = series({ x: 93, y: 34, zone: 'rog-dol-P', speed: 28 });
  const weak = series({ x: 89, y: 34, zone: 'srodek-nisko', speed: 17 });
  assert.ok(hard.save + 40 < weak.save, `róg ${hard.save.toFixed(1)} %, środek ${weak.save.toFixed(1)} %`);
  assert.ok(weak.catch > 2 * (weak.touched - weak.catch), `złapane ${weak.catch}, dotknięte ${weak.touched}`);
});

test('strzał w róg: obrony nie maleją z odległością 6-30 m i zmieniają się płynnie', () => {
  // Przegląd znawcy M4: przy 0,3 x odległość i bloku tylko z bliska róg dolny z 6 m był broniony częściej niż z 11 m.
  for (const [zone, v] of [['rog-dol-P', 24], ['rog-gora-P', 24], ['rog-dol-P', 30], ['bok-P', 22]]) {
    const row = [];
    for (let d = 6; d <= 30; d += 2) row.push(series({ x: 105 - d, y: 34, zone, speed: v }, {}, 800).save);
    const txt = row.map((x) => x.toFixed(1)).join(' ');
    for (let i = 1; i < row.length; i++) {
      assert.ok(row[i] >= row[i - 1] - 2.5, `${zone} ${v} m/s: spadek przy ${6 + 2 * i} m (${txt})`);
      assert.ok(row[i] - row[i - 1] < 20, `${zone} ${v} m/s: skok przy ${6 + 2 * i} m (${txt})`);
    }
  }
});

test('UST: lepiej ustawiający się broni częściej z ostrego kąta i w sam na sam (błąd ustawienia, spóźniony odczyt piłki)', () => {
  const acute = (attr) => {
    let on = 0; let sv = 0;
    for (let s = 1; s <= 1500; s++) {
      const r = runKeeperScene({ shot: { x: 98, y: 20 + 3 * ((s * 0.618) % 1), zone: s % 2 ? 'rog-dol-L' : 'rog-dol-P', speed: 22 }, keeper: { attr }, record: false }, s);
      if (r.onTarget) { on++; if (r.saved) sv++; }
    }
    return pct(sv, on);
  };
  const oo = (attr) => {
    let on = 0; let sv = 0;
    for (let s = 1; s <= 1500; s++) {
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) }, keeper: { attr }, record: false }, s);
      if (r.onTarget) { on++; if (r.saved) sv++; }
    }
    return pct(sv, on);
  };
  const [a18, a4] = [acute({ UST: 18 }), acute({ UST: 4 })];
  const [o18, o4] = [oo({ UST: 18 }), oo({ UST: 4 })];
  assert.ok(a18 > a4 + 4, `ostry kąt UST 18 ${a18.toFixed(1)} %, UST 4 ${a4.toFixed(1)} %`);
  // Sam na sam: próg przywrócony 1 -> 4 p.p. (przegląd QA Q2, warunek M5). Po wyjściu z hamowaniem bramkarz z UST 4
  // częściej biegnie przy strzale (spóźniony odczyt), a lob nie jest już prawie pewny, więc różnica ok. 12 p.p.
  assert.ok(o18 > o4 + 4, `sam na sam UST 18 ${o18.toFixed(1)} %, UST 4 ${o4.toFixed(1)} %`);
  // Opóźnienie odczytu piłki maleje z UST.
  assert.ok(keeperParams({ attr: { UST: 18 } }).lag < keeperParams({ attr: { UST: 4 } }).lag);
});

// ---- Testy z przeglądu QA M4 (W3): mechanizmy, których zmiana nie była wcześniej wykrywana. ----

test('QA: dwusieczna i cofanie do bliższego słupka z ostrych pozycji', () => {
  const kp = keeperParams({});
  for (const [bx, by] of [[101, 25], [102, 28], [100, 43], [100, 18], [103, 26]]) {
    const sp = keeperSpot(bx, by, kp, { goal: G });
    const dev = Math.abs(Math.atan2(sp.y - by, sp.x - bx) - bisectorAngle(bx, by, G)) * DEG;
    assert.ok(dev < 3, `(${bx}, ${by}): odchylenie od dwusiecznej ${dev.toFixed(2)} st.`);
  }
  // Bardzo ostry kąt: punkt na prostej wypada przed światłem bramki, więc bramkarz cofa się po tej prostej do bliższego
  // słupka (głębokość wyraźnie mniejsza niż zwykłe 0,2 x odległość, przy krawędzi światła bramki).
  for (const [bx, by] of [[100, 10], [101, 12], [99, 8]]) {
    const sp = keeperSpot(bx, by, kp, { goal: G });
    const bu = G.x - bx;
    assert.ok(sp.depth < 0.8 * KP.depFrac * bu, `(${bx}, ${by}): głębokość ${sp.depth.toFixed(2)}`);
    assert.ok(Math.abs(sp.y - (G.y0 + KP.postIn)) < 0.05, `(${bx}, ${by}): y ${sp.y.toFixed(2)}`);
  }
});

test('QA: kara za ruch w złą stronę, ZWI na zasięg rzutu, SKO na wysoką piłkę', () => {
  const kp = keeperParams({});
  const F = shotFlight(planShot(89, 34, 36.5, 1, 24, G), BP);
  const still = createState(103, 34, Math.PI);
  // Ta sama prędkość od piłki i do piłki, bez sunięcia w czasie reakcji (początek reakcji 0): różnica to tylko kara za
  // ruch w złą stronę (czas na zatrzymanie).
  const away = createState(103, 34, Math.PI); away.vy = -3;
  const toward = createState(103, 34, Math.PI); toward.vy = 3;
  assert.ok(bestContact(F, 0.8, away, kp, 0).m < bestContact(F, 0.8, toward, kp, 0).m - 0.5);
  assert.ok(reachR(keeperParams({ attr: { ZWI: 18 } }), 0.6) > reachR(keeperParams({ attr: { ZWI: 4 } }), 0.6) + 0.08);
  const FH = shotFlight(planShot(89, 34, 35.5, 2.3, 24, G), BP);
  const s18 = bestContact(FH, 0.8, still, keeperParams({ attr: { SKO: 18 } }), 0.26).m;
  const s4 = bestContact(FH, 0.8, still, keeperParams({ attr: { SKO: 4 } }), 0.26).m;
  assert.ok(s18 > s4 + 0.15, `SKO 18 zapas ${s18.toFixed(3)}, SKO 4 ${s4.toFixed(3)}`);
});

test('QA: pogoda obniża chwytanie; puszczanie piłek wyraźnie obok', () => {
  const st = createState(103, 34, Math.PI);
  const F = shotFlight(planShot(89, 34, 34.3, 0.8, 18, G), BP);
  const dry = resolveShot(st, keeperParams({}), F, { goal: G, bp: BP }, null);
  const wet = resolveShot(st, keeperParams({}, 'deszcz'), F, { goal: G, bp: BP, weather: 'deszcz' }, null);
  assert.ok(dry.pCatch > 0 && wet.pCatch < dry.pCatch - 0.02, `złapanie sucho ${dry.pCatch}, deszcz ${wet.pCatch}`);
  for (let s = 1; s <= 300; s++) {
    const r = runKeeperScene({ shot: { x: 90, y: 34, ty: G.y1 + 1.0, tz: 0.8, speed: 20 }, record: false }, s);
    assert.equal(r.touched, false, `piłka 1 m obok dotknięta (ziarno ${s})`);
    assert.ok(r.rec.leave || r.outcome === 'obok');
  }
});

test('QA: błąd i obrona tylko przy strzale celnym, złapanie niecelnego to nie obrona', () => {
  let caught = 0;
  for (let s = 1; s <= 3000; s++) {
    // Nad poprzeczką o ok. 0,15 m (poniżej progu puszczania): bramkarz sięga, ale strzał nie był celny.
    const r = runKeeperScene({ shot: { x: 92, y: 34, ty: 34.5, tz: 2.6, speed: 18 }, keeper: { attr: { CHW: 2, OPA: 2 } }, weather: 'deszcz', record: false }, s);
    assert.equal(r.onTarget, false);
    assert.notEqual(r.save, 'blad');
    assert.equal(r.saved, false);
    if (r.touched && r.save !== 'catch' && r.save !== 'tip') assert.equal(r.rec.ctl, 1);
    if (r.save === 'catch') caught++;
  }
  assert.ok(caught > 50, `złapania niecelnych ${caught}`);
});

test('QA: opóźnienie odczytu piłki z UST, błąd głębokości z WYJ, nasycenie kary błędu', () => {
  // Późne rozpoznanie sam na sam (ooSee = ooDist, napastnik widziany sam dopiero od 25 m, jak przed Dec 8, 2026): od
  // rozpoznania z ooSee 40 m każdy profil zdąży na swój zasięg ooMax i stoi, więc opóźnienie odczytu (UST) widać tylko
  // przy późnym rozpoznaniu, gdy decyduje wyścig czasu. Intencja testu bez zmian.
  const oo = (attr) => {
    let d = 0; let v = 0; const errs = [];
    for (let s = 1; s <= 200; s++) {
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) }, keeper: { attr }, ooSee: KP.ooDist, record: false }, s);
      d += r.stats.depthAtShot; errs.push(r.stats.ooErr);
      v += Math.hypot(r.stats.keeperAtShot.vx, r.stats.keeperAtShot.vy);
    }
    const sd = Math.sqrt(errs.reduce((a, e) => a + e * e, 0) / errs.length);
    return { d: d / 200, v: v / 200, sd };
  };
  // Krótsze opóźnienie odczytu (UST 18) to bramkarz, który nadąża za zbliżaniem się piłki: nie bliżej linii w chwili
  // strzału i ustawiony (stoi). Od wyjścia z hamowaniem (przegląd QA Q1, Dec 8, 2026) głębokość przy strzale różni się
  // mało (ok. 0,15 m), bo każdy bramkarz musi zdążyć stanąć; spóźniony odczyt widać w biegu przy strzale (UST 4 ok.
  // 0,7 m/s, UST 18 ok. 0,05 m/s). Poprzednio: UST 18 dalej od linii o ponad 0,3 m.
  const [u18, u4] = [oo({ UST: 18 }), oo({ UST: 4 })];
  assert.ok(u18.d >= u4.d, `głębokość UST 18 ${u18.d.toFixed(2)} m, UST 4 ${u4.d.toFixed(2)} m`);
  assert.ok(u18.v < 0.5 * u4.v, `prędkość przy strzale UST 18 ${u18.v.toFixed(2)} m/s, UST 4 ${u4.v.toFixed(2)} m/s`);
  assert.ok(keeperParams({ attr: { UST: 18 } }).lag < keeperParams({ attr: { UST: 4 } }).lag);
  // WYJ zmniejsza błąd oceny głębokości wyjścia.
  assert.ok(keeperParams({ attr: { WYJ: 18 } }).ooErr < keeperParams({ attr: { WYJ: 4 } }).ooErr);
  assert.ok(oo({ WYJ: 18 }).sd < 0.8 * oo({ WYJ: 4 }).sd);
  // Kara błędu za niskie CHW rośnie wolniej niż liniowo w logicie (nasycenie), ale rośnie.
  const p = (v) => errorChance(keeperParams({ attr: { CHW: v } }), 20, 0, {});
  const lin = Math.exp(KP.errChw * 9);
  assert.ok(p(1) > p(4) && p(4) > p(10));
  assert.ok(p(1) / p(10) < 0.8 * lin, `CHW 1 / 10 ${(p(1) / p(10)).toFixed(2)}, liniowo ${lin.toFixed(2)}`);
});

test('REF 18 broni częściej niż REF 8 przy tym samym strzale', () => {
  for (const shot of [{ x: 91, y: 34, zone: 'rog-dol-L', speed: 22 }, { x: 82, y: 34, zone: 'rog-gora-P', speed: 26 }]) {
    const a = series(shot, { REF: 18 });
    const b = series(shot, { REF: 8 });
    assert.ok(a.save > b.save + 5, `REF 18 ${a.save.toFixed(1)} %, REF 8 ${b.save.toFixed(1)} %`);
  }
});

test('wysokie CHW łapie częściej i rzadziej odbija przed siebie', () => {
  const a = mix({ CHW: 18 }, 2500);
  const b = mix({ CHW: 6 }, 2500);
  const fa = series({ x: 88, y: 34, zone: 'bok-L', speed: 25 }, { CHW: 18 });
  const fb = series({ x: 88, y: 34, zone: 'bok-L', speed: 25 }, { CHW: 6 });
  assert.ok(pct(a.catch, a.touched) > pct(b.catch, b.touched) + 10);
  assert.ok(pct(fa.front, fa.touched) < pct(fb.front, fb.touched), `przed siebie CHW 18 ${fa.front}, CHW 6 ${fb.front}`);
  // CHW wpływa też na odsetek obron: słabo kontrolowane odbicie wpada do bramki (mechanizm, bez premii).
  assert.ok(a.save > b.save + 1.5, `obrony CHW 18 ${a.save.toFixed(1)} %, CHW 6 ${b.save.toFixed(1)} %`);
});

test('strzał zasłonięty broniony rzadziej; strzał z daleka częściej', () => {
  const shot = { x: 84, y: 34, zone: 'bok-P', speed: 25 };
  const open = series(shot);
  const scr = series(shot, {}, 1200, { blockers: [{ x: 96, y: 34.3 }] });
  assert.ok(scr.save < open.save - 5, `zasłonięty ${scr.save.toFixed(1)} %, bez zasłony ${open.save.toFixed(1)} %`);
  const F = shotFlight(planShot(84, 34, 36, 1.1, 25, G), BP);
  const dl = screenDelay(F, 84, 34, 103, 34, [{ x: 96, y: 34.3 }]);
  assert.ok(dl > 0.05 && dl < 0.35, `opóźnienie przy zasłonie ${dl.toFixed(3)} s`);
  // Zasłona osłabia, ale nie wyłącza bramkarza (bramkarz widzi piłkę częściowo); bliżej bramki mocniej niż daleko.
  const scrFar = series(shot, {}, 1200, { blockers: [{ x: 89, y: 34.2 }] });
  assert.ok(scr.save > open.save - 35, `zasłonięty ${scr.save.toFixed(1)} %, bez zasłony ${open.save.toFixed(1)} %`);
  assert.ok(scrFar.save > scr.save, `zasłona 16 m ${scrFar.save.toFixed(1)} %, 9 m ${scr.save.toFixed(1)} %`);
  assert.equal(screenDelay(F, 84, 34, 103, 34, [{ x: 96, y: 40 }]), 0);
  const near = series({ x: 93, y: 34, zone: 'bok-P', speed: 25 });
  const far = series({ x: 77, y: 34, zone: 'bok-P', speed: 25 });
  assert.ok(far.save > near.save + 20, `z daleka ${far.save.toFixed(1)} %, z bliska ${near.save.toFixed(1)} %`);
});

test('słupek i poprzeczka występują przy strzałach w okolice słupka, nie przy strzałach w środek', () => {
  const sh = { attr: { WYK: 10, TEC: 10, OPA: 10 } };
  let wood = 0; let woodMid = 0;
  for (let s = 1; s <= 1500; s++) {
    const r = runKeeperScene({ shot: { x: 86, y: 34, ty: G.y1 - 0.05, tz: 1.0, speed: 24 }, shooter: sh, record: false }, s);
    if (r.rec.res0.wood) wood++;
    const m = runKeeperScene({ shot: { x: 94, y: 34, ty: 34, tz: 1.0, speed: 24 }, shooter: sh, record: false }, s);
    if (m.rec.res0.wood) woodMid++;
  }
  assert.ok(wood > 30, `obramowanie przy słupku: ${wood}`);
  assert.ok(woodMid * 5 < wood, `obramowanie przy strzale w środek: ${woodMid}`);
  let bar = 0;
  for (let s = 1; s <= 1500; s++) {
    const r = runKeeperScene({ shot: { x: 86, y: 34, ty: 34.5, tz: 2.4, speed: 24 }, shooter: sh, record: false }, s);
    if (r.rec.res0.wood === 'poprzeczka') bar++;
  }
  assert.ok(bar > 30, `poprzeczka: ${bar}`);
});

test('skuteczność obron ok. 65-75 % celnych strzałów [SZAC], wyraźnie zależna od odległości', () => {
  const m = mix({}, 4000);
  assert.ok(m.save >= 65 && m.save <= 75, `skuteczność ${m.save.toFixed(1)} %`);
  const [b1, b2, b3] = m.bands;
  assert.ok(b1 + 12 < b2 && b2 + 8 < b3, `6-11 m ${b1.toFixed(1)}, 11-18 m ${b2.toFixed(1)}, 18-30 m ${b3.toFixed(1)}`);
});

test('powtarzalność i brak NaN (wszystkie rodzaje scen)', () => {
  const cfgs = [
    { shot: { x: 88, y: 30, zone: 'rog-gora-P', speed: 27 }, shooter: { attr: { WYK: 12 } }, blockers: [{ x: 97, y: 31 }] },
    { mode: 'sam-na-sam', attacker: { x: 72, y: 38, attr: { WYK: 14 } } },
    { mode: 'wolna-pilka', loose: { x: 80, y: 30, vx: 10, vy: 1 }, attacker: { x: 76, y: 32 } },
    { mode: 'dosrodkowanie', cross: { x: 88, y: 6, tx: 100, ty: 33 }, attackers: [{ x: 94, y: 30 }], defenders: [{ x: 97, y: 33 }] },
    { shot: { x: 90, y: 34, zone: 'srodek-nisko', speed: 20 }, weather: 'deszcz', keeper: { attr: { CHW: 3, OPA: 3 }, fatigue: 1 } },
  ];
  for (const cfg of cfgs) {
    for (let s = 1; s <= 40; s++) {
      const a = runKeeperScene(cfg, s);
      const b = runKeeperScene(cfg, s);
      assert.deepEqual(JSON.stringify(a.players) + JSON.stringify(a.ball) + JSON.stringify(a.events), JSON.stringify(b.players) + JSON.stringify(b.ball) + JSON.stringify(b.events));
      assert.equal(a.outcome, b.outcome);
      const all = [...a.players.flatMap((p) => p.frames.flat()), ...a.ball.flat(), ...a.dives.flat(), ...a.events.map((e) => e[0])];
      assert.ok(all.every(Number.isFinite), `NaN w scenie ${cfg.mode ?? 'strzal'}, ziarno ${s}`);
      const n = a.players[0].frames.length;
      assert.ok(a.players.every((p) => p.frames.length === n) && a.ball.length === n);
      assert.ok(a.ball.every((f) => f[3] >= 0));
    }
  }
  // Wejścia błędne nie dają NaN.
  const kp = keeperParams({ attr: { REF: NaN, CHW: 'x', ZWI: 99 } });
  for (const v of Object.values(kp)) if (typeof v === 'number') assert.ok(Number.isFinite(v));
  assert.ok(Number.isFinite(reachR(kp, NaN)) && Number.isFinite(reachR(kp, 1e9)));
  const sp = keeperSpot(NaN, 34, kp, { goal: G });
  assert.ok(Number.isFinite(sp.x) && Number.isFinite(sp.y));
});

test('zasady ruchu M1: ustawianie się i wyjście bez teleportacji, prędkość do sprintu bramkarza', () => {
  const par = moveParams({}, { gk: true });
  const lim = par.vSprint * DT * 1.02 + 1e-6;
  const check = (r, tShot) => {
    const f = r.players[0].frames;
    for (let i = 1; i < f.length; i++) {
      if (f[i][0] > tShot + 1e-9) break;
      const d = Math.hypot(f[i][1] - f[i - 1][1], f[i][2] - f[i - 1][2]);
      assert.ok(d <= lim, `krok ${d.toFixed(3)} m > ${lim.toFixed(3)} m (t ${f[i][0]})`);
      assert.ok(f[i][3] <= par.vSprint * 1.02);
    }
  };
  for (let s = 1; s <= 30; s++) {
    const a = runKeeperScene({ shot: { x: 80, y: 20, zone: 'rog-dol-P', speed: 24 } }, s);
    check(a, a.events.find((e) => e[1] === 'strzal')[0]);
    const b = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 68, y: 26 } }, s);
    check(b, b.events.find((e) => e[1] === 'strzal')[0]);
  }
});

/** Płynność: odsetek przy wartościach 1-20 bez skoku ponad lim p.p. między sąsiednimi wartościami. */
function smooth(name, f, lim = 5) {
  let prev = null;
  const row = [];
  for (let v = 1; v <= 20; v++) {
    const x = f(v);
    row.push(x.toFixed(1));
    if (prev != null) assert.ok(Math.abs(x - prev) < lim, `${name} ${v - 1} -> ${v}: ${prev.toFixed(1)} -> ${x.toFixed(1)} (${row.join(' ')})`);
    prev = x;
  }
  return row;
}

test('płynność: REF, CHW, UST, ZWI, SKO (mieszanka strzałów) bez skoków ponad 5 p.p.', () => {
  for (const k of ['REF', 'CHW', 'UST', 'ZWI', 'SKO']) smooth(k, (v) => mix({ [k]: v }, 1200).save);
  smooth('CHW (złapania)', (v) => { const m = mix({ CHW: v }, 1200); return pct(m.catch, m.touched); });
});

test('płynność: WYJ i JNJ (sam na sam) bez skoków ponad 5 p.p.', () => {
  const oo = (attr) => {
    let on = 0; let sv = 0;
    for (let s = 1; s <= 800; s++) {
      // Start napastnika rozrzucony (ciąg o niskiej rozbieżności), bez wspólnego startu wszystkich prób.
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) }, keeper: { attr }, record: false }, s);
      if (r.onTarget) { on++; if (r.saved) sv++; }
    }
    return pct(sv, on);
  };
  smooth('WYJ', (v) => oo({ WYJ: v }));
  smooth('JNJ', (v) => oo({ JNJ: v }));
  // JNJ pomaga w sam na sam wyraźnie (czytanie strzelca od początku sytuacji, cel architekta ok. +8-12 p.p.).
  const [j18, j4] = [oo({ JNJ: 18 }), oo({ JNJ: 4 })];
  assert.ok(j18 > j4 + 8, `sam na sam JNJ 18 ${j18.toFixed(1)} %, JNJ 4 ${j4.toFixed(1)} %`);
});

test('WYJ nie obniża obron sam na sam (decyzja architekta Dec 3, 2026; przegląd QA Q1)', () => {
  // WYJ (zasięg, odwaga, trafność wyjścia zależnego od czasu) wysuwa bramkarza dalej; dalsze wyjście nie może obniżać
  // obron. 3000 prób na punkt (te same ziarna), tolerancja 1 p.p. tylko na szum próby. Przed poprawką: WYJ 4 47,4 %,
  // WYJ 18 44,8 % (test dopuszczał 5 p.p. różnicy w każdą stronę).
  const oo = (attr) => {
    let on = 0; let sv = 0;
    for (let s = 1; s <= 3000; s++) {
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) }, keeper: { attr }, record: false }, s);
      if (r.onTarget) { on++; if (r.saved) sv++; }
    }
    return pct(sv, on);
  };
  const [w18, w10, w4] = [oo({ WYJ: 18 }), oo({ WYJ: 10 }), oo({ WYJ: 4 })];
  const txt = `sam na sam WYJ 18 ${w18.toFixed(1)}, 10 ${w10.toFixed(1)}, 4 ${w4.toFixed(1)} %`;
  assert.ok(w18 >= w4 - 1, txt);
  assert.ok(w10 >= w4 - 1, txt);
  assert.ok(w18 >= w10 - 1, txt);
});

test('błąd bramkarza: częściej przy niskim CHW i OPA w deszczu, nigdy poza zasięgiem, płynnie po CHW i OPA', () => {
  const lo = keeperParams({ attr: { CHW: 5, OPA: 5 } }, 'deszcz');
  const mid = keeperParams({});
  const hi = keeperParams({ attr: { CHW: 18, OPA: 18 } });
  const pLo = errorChance(lo, 18, 0, { weather: 'deszcz' });
  const pMid = errorChance(mid, 18, 0, {});
  const pHi = errorChance(hi, 18, 0, {});
  assert.ok(pMid < 0.005 && pMid > 0.0005, `przeciętny ${(100 * pMid).toFixed(3)} %`);
  assert.ok(pLo > 4 * pMid && pLo > 0.01, `CHW/OPA 5 w deszczu ${(100 * pLo).toFixed(3)} %`);
  assert.ok(pHi < pMid / 3);
  // Kozioł tuż przed bramkarzem, rotacja i stawka zwiększają szansę błędu; zmęczenie też.
  assert.ok(errorChance(mid, 18, 1, {}) > pMid && errorChance(mid, 18, 0, { spin: 1 }) > pMid && errorChance(mid, 18, 0, { stake: 1 }) > pMid);
  assert.ok(errorChance(keeperParams({ fatigue: 1 }), 18, 0, {}) > pMid);
  // W serii: łatwe strzały, słaby bramkarz w deszczu myli się częściej niż dobry.
  const easy = { x: 88, y: 34, zone: 'srodek-nisko', speed: 22 };
  const a = series(easy, { CHW: 4, OPA: 4 }, 4000, { weather: 'deszcz' });
  const b = series(easy, { CHW: 18, OPA: 18 }, 4000);
  assert.ok(a.blad > b.blad + 20, `błędy: słaby w deszczu ${a.blad}, dobry ${b.blad}`);
  // Poza zasięgiem nie ma błędu: błąd tylko przy dotknięciu (pewny kontakt) piłki w zasięgu z zapasem.
  for (let s = 1; s <= 3000; s++) {
    const r = runKeeperScene({ shot: { x: 97, y: 34, zone: 'rog-dol-P', speed: 30 }, keeper: { attr: { CHW: 1, OPA: 1 } }, weather: 'deszcz', record: false }, s);
    if (r.save === 'blad') assert.ok(r.touched && r.rec.best.m > 0, `błąd przy zapasie ${r.rec.best.m}`);
    if (!r.touched) assert.notEqual(r.save, 'blad');
  }
  // Płynność po CHW i OPA (szansa błędu i odsetek błędów w serii).
  smooth('CHW (błąd)', (v) => 100 * errorChance(keeperParams({ attr: { CHW: v } }, 'deszcz'), 22, 0, { weather: 'deszcz' }), 1);
  smooth('OPA (błąd)', (v) => 100 * errorChance(keeperParams({ attr: { OPA: v } }, 'deszcz'), 22, 0, { weather: 'deszcz' }), 1);
  smooth('CHW (błędy w serii)', (v) => pct(series(easy, { CHW: v, OPA: 6 }, 1500, { weather: 'deszcz' }).blad, 1500));
});

test('wyjście do luźnej piłki: bliżej niż napastnik wychodzi, dużo dalej zostaje', () => {
  const kp = keeperParams({});
  const att = (x, y) => ({ st: createState(x, y, 0), par: moveParams({}) });
  const path = ballPath(88, 34, [1, 0], 8, 0, BP);
  const slow = ballPath(90, 34, [1, 0], 4, 0, BP);
  let come = 0; let stay = 0;
  for (let s = 1; s <= 400; s++) {
    const kst = createState(103, 34, Math.PI);
    if (rushCall(kst, kp, path, 0, [att(80, 34)], G, new Rng(s)).come) come++;
    if (rushCall(kst, kp, slow, 0, [att(93, 34)], G, new Rng(s)).come) stay++;
  }
  assert.ok(come > 300, `wyjście, gdy bliżej: ${come}/400`);
  assert.ok(stay < 100, `wyjście, gdy napastnik przy piłce: ${stay}/400`);
  // Scena: wychodzi i zbiera piłkę.
  let claimed = 0;
  for (let s = 1; s <= 100; s++) {
    const r = runKeeperScene({ mode: 'wolna-pilka', loose: { x: 84, y: 34, vx: 9, vy: 0 }, attacker: { x: 74, y: 34 }, record: false }, s);
    if (r.outcome === 'zlapanie' || r.outcome === 'odbicie') claimed++;
  }
  assert.ok(claimed > 70, `zebrane: ${claimed}/100`);
});

test('luźna piłka: przejęcie nigdy za linią bramkową, piłka nietknięta w światło bramki to gol (zasada 9)', () => {
  // Przegląd QA M4 (W1): scena łapała piłkę za linią (np. luźna piłka { x: 80, y: 30, vx: 13, vy: 1 }).
  const LB = [{ x: 80, y: 30, vx: 13, vy: 1 }, { x: 82, y: 34, vx: 9, vy: 0 }, { x: 86, y: 34, vx: 16, vy: 0 },
    { x: 84, y: 28, vx: 12, vy: 2.5 }, { x: 103.5, y: 31, vx: 8, vy: 1.5 }, { x: 100, y: 26, vx: 9, vy: 4 }, { x: 96, y: 40, vx: 14, vy: -1.5 }];
  const AT = [{ x: 74, y: 31 }, { x: 84, y: 34 }, { x: 99, y: 30 }];
  let line = 0; let goals = 0;
  for (const loose of LB) {
    for (const attacker of AT) {
      for (let s = 1; s <= 60; s++) {
        const r = runKeeperScene({ mode: 'wolna-pilka', loose, attacker, record: false }, s);
        const L = r.stats.loose;
        assert.ok(L && (G.x - L.x) * G.dir >= -1e-9, `piłka za linią przy rozstrzygnięciu (${JSON.stringify(loose)}, ziarno ${s})`);
        if (L.who === 'gk') assert.ok(r.outcome === 'zlapanie' || r.outcome === 'odbicie');
        if (L.who === 'linia') {
          line++;
          assert.equal(r.outcome, L.kind);
          if (L.kind === 'gol') goals++;
        }
      }
    }
  }
  assert.ok(line > 0 && goals > 0, `przejścia linii ${line}, gole ${goals}`);
});

test('dośrodkowanie: w tłoku częściej piąstkuje niż łapie; WYJ częściej wychodzi', () => {
  const kp = keeperParams({});
  const lf = { vh: 18, vz: 8 };
  const path = ballPath(92, 8, [8, 26], lf.vh, lf.vz, BP);
  const attackers = [{ st: createState(97, 30, 0), par: moveParams({}) }];
  const crowd = [{ x: 0, y: 0 }];
  let pCalm = 0; let cCalm = 0; let pBusy = 0; let cBusy = 0; let comeHi = 0; let comeLo = 0;
  for (let s = 1; s <= 800; s++) {
    const kst = createState(104, 33, Math.PI);
    const a = crossCall(kst, kp, path, 0, attackers, [], G, new Rng(s));
    if (a.come) { if (a.result === 'piastkowanie') pCalm++; if (a.result === 'zlapanie') cCalm++; }
    const o = crossCall(kst, kp, path, 0, attackers, [], G, new Rng(s));
    const busy = Array.from({ length: 4 }, () => ({ x: o.x + 0.5, y: o.y }));
    const b = crossCall(kst, kp, path, 0, attackers, busy, G, new Rng(s));
    if (b.come) { if (b.result === 'piastkowanie') pBusy++; if (b.result === 'zlapanie') cBusy++; }
    if (crossCall(kst, keeperParams({ attr: { WYJ: 18 } }), path, 0, attackers, [], G, new Rng(s)).come) comeHi++;
    if (crossCall(kst, keeperParams({ attr: { WYJ: 4 } }), path, 0, attackers, [], G, new Rng(s)).come) comeLo++;
  }
  void crowd;
  assert.ok(pct(pBusy, pBusy + cBusy) > pct(pCalm, pCalm + cCalm) + 15, `piąstkowanie w tłoku ${pBusy}/${pBusy + cBusy}, bez tłoku ${pCalm}/${pCalm + cCalm}`);
  assert.ok(comeHi > comeLo, `wyjścia WYJ 18 ${comeHi}, WYJ 4 ${comeLo}`);
});

test('rozrzut strzału: lepszy strzelec celniej; bez generatora strzał dokładny; resolveShot bez generatora deterministyczny', () => {
  const miss = (attr) => {
    let n = 0;
    for (let s = 1; s <= 1500; s++) {
      const t = zoneTarget('bok-P', G);
      const p = scatterShot(new Rng(s), { attr }, 84, 34, t.ty, t.tz, 25, G);
      if (flightResult(shotFlight(p, BP), G).kind !== 'gol') n++;
    }
    return n;
  };
  assert.ok(miss({ WYK: 18, TEC: 18, OPA: 18 }) < miss({ WYK: 5, TEC: 5, OPA: 5 }));
  const p = scatterShot(null, { attr: {} }, 84, 34, 36, 1, 25, G);
  assert.ok(Math.abs(p.ty - 36) < 1e-9);
  const kst = createState(103, 34, Math.PI);
  const F = shotFlight(planShot(84, 34, 36, 1, 25, G), BP);
  const a = resolveShot(kst, keeperParams({}), F, { goal: G, bp: BP }, null);
  const b = resolveShot(kst, keeperParams({}), F, { goal: G, bp: BP }, null);
  assert.equal(a.outcome, b.outcome);
  assert.ok(Number.isFinite(a.best.m));
});

// ---- Wyjście w sam na sam zależne od czasu (plan docs/plan-bramkarz-wyjscie.md, Dec 8, 2026). ----

/** Seria sam na sam (start napastnika rozrzucony jak w kalibracji): głębokość przy strzale, przy piłce 16 m, obrony. */
function ooExit(attr = {}, n = 300, extra = {}) {
  const c = { on: 0, sv: 0, dep: 0, d5: 0, d16: 0, n16: 0, go: 0, nGo: 0, gap: 0 };
  for (let s = 1; s <= n; s++) {
    const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) }, keeper: { attr }, ...extra }, s);
    if (r.onTarget) { c.on++; if (r.saved) c.sv++; }
    c.dep += r.stats.depthAtShot; if (r.stats.depthAtShot < 5) c.d5++;
    c.gap += r.stats.gapAtShot;
    if (r.stats.ooGo) { c.go += r.stats.ooGo.bu; c.nGo++; }
    const gk = r.players.find((p) => p.id === 'gk').frames;
    const i = r.ball.findIndex((b) => Math.hypot(G.x - b[1], G.yc - b[2]) <= 16);
    if (i >= 0) { c.d16 += (G.x - gk[i][1]) * G.dir; c.n16++; }
  }
  return { save: pct(c.sv, c.on), dep: c.dep / n, d5: pct(c.d5, n), d16: c.d16 / c.n16, go: c.go / c.nGo, gap: c.gap / n };
}

test('wyjście sam na sam: bramkarz wychodzi wyraźnie wcześniej, napastnik rzadko dochodzi do bramkarza 5 m przed bramką', () => {
  const e = ooExit({});
  // Przed zmianą (ooFrac 0,36): głębokość przy strzale ok. 3,4 m (99 % strzałów przy bramkarzu bliżej linii niż 5 m),
  // przy piłce 16 m od bramki ok. 2,3 m.
  assert.ok(e.d16 > 4, `głębokość przy piłce 16 m: ${e.d16.toFixed(2)} m`);
  assert.ok(e.dep > 5.5, `głębokość przy strzale: ${e.dep.toFixed(2)} m`);
  assert.ok(e.d5 < 10, `strzały przy bramkarzu bliżej linii niż 5 m: ${e.d5.toFixed(1)} %`);
  // Decyzja wyjścia zapada zaraz po rozpoznaniu sam na sam (piłka do 25 m, odczyt z opóźnieniem), nie przy 5 m.
  assert.ok(e.go > 18, `decyzja wyjścia przy piłce ${e.go.toFixed(1)} m od linii`);
  // Podjęta głębokość tylko rośnie: bramkarz nie cofa się z wyjścia (klatki do strzału).
  for (let s = 1; s <= 20; s++) {
    const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 68, y: 30 + (s % 5) } }, s);
    const tS = r.events.find((x) => x[1] === 'strzal')[0];
    const f = r.players.find((p) => p.id === 'gk').frames.filter((x) => x[0] > (r.stats.ooGo?.t ?? Infinity) + 0.6 && x[0] <= tS);
    for (let i = 1; i < f.length; i++) assert.ok((G.x - f[i][1]) * G.dir >= (G.x - f[i - 1][1]) * G.dir - 0.05, `ziarno ${s}: cofa się przy t ${f[i][0]}`);
  }
});

test('wyjście sam na sam: WYJ i UST zmieniają moment wyjścia płynnie, obrony bez skoków ponad 5 p.p.', () => {
  const kp = (a) => keeperParams({ attr: a });
  const kst = createState(G.x - 3, G.yc, Math.PI);
  // Głębokość z decyzji rośnie z WYJ (zasięg i odwaga) płynnie, bez skoków ponad 1 m między sąsiednimi wartościami.
  let prev = null;
  for (let v = 1; v <= 20; v++) {
    const d = ooExitDepth(kst, kp({ WYJ: v }), G.x - 20, G.yc, 6, { goal: G });
    assert.ok(Number.isFinite(d) && d > 0, `WYJ ${v}: ${d}`);
    if (prev != null) { assert.ok(d >= prev - 1e-6, `WYJ ${v}: ${prev.toFixed(2)} -> ${d.toFixed(2)}`); assert.ok(d - prev < 1, `WYJ ${v}: skok ${prev.toFixed(2)} -> ${d.toFixed(2)}`); }
    prev = d;
  }
  // Szybszy napastnik: bramkarz wychodzi płycej (mniej czasu).
  assert.ok(ooExitDepth(kst, kp({}), G.x - 20, G.yc, 8, { goal: G }) < ooExitDepth(kst, kp({}), G.x - 20, G.yc, 5, { goal: G }));
  // W scenie: WYJ 18 i UST 18 dalej od linii przy strzale niż WYJ 4 i UST 4.
  assert.ok(ooExit({ WYJ: 18 }, 200).dep > ooExit({ WYJ: 4 }, 200).dep + 0.3);
  // UST: nie bliżej linii (różnica głębokości mała od wyjścia z hamowaniem; ustawienie przy strzale: test QA wyżej).
  // Przy późnym rozpoznaniu (ooSee = ooDist, Dec 8, 2026): przy rozpoznaniu z ooSee 40 m obaj stają na zasięgu ooMax
  // (różnica ok. 0,01 m na korzyść UST 4, bo UST 18 dokładniej poprawia ustawienie w poprzek, znane Q6).
  const late = { ooSee: KP.ooDist };
  assert.ok(ooExit({ UST: 18 }, 200, late).dep >= ooExit({ UST: 4 }, 200, late).dep);
  // Obrony sam na sam bez skoków ponad 5 p.p. przy UST 1-20 (WYJ i JNJ: test płynności wyżej).
  smooth('UST (sam na sam)', (v) => {
    let on = 0; let sv = 0;
    for (let s = 1; s <= 800; s++) {
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) }, keeper: { attr: { UST: v } }, record: false }, s);
      if (r.onTarget) { on++; if (r.saved) sv++; }
    }
    return pct(sv, on);
  });
});

test('wyjście sam na sam: brak NaN przy skrajnych atrybutach i błędnych wejściach', () => {
  const lo = Object.fromEntries(['REF', 'CHW', 'UST', 'WYJ', 'JNJ', 'ZWI', 'SKO', 'OPA', 'DEC'].map((k) => [k, 1]));
  const hi = Object.fromEntries(Object.keys(lo).map((k) => [k, 20]));
  for (const attr of [lo, hi, { WYJ: 1, UST: 20 }, { WYJ: 20, UST: 1 }, { WYJ: NaN, UST: 'x' }]) {
    const kp = keeperParams({ attr });
    for (const k of ['ooMarg', 'ooRead', 'ooMax', 'setDist']) assert.ok(Number.isFinite(kp[k]), `${k}: ${kp[k]}`);
    for (let s = 1; s <= 15; s++) {
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { x: 64 + s, y: 26 + s } , keeper: { attr } }, s);
      const all = [...r.players.flatMap((p) => p.frames.flat()), ...r.ball.flat(), r.stats.depthAtShot, r.stats.gapAtShot, r.stats.ooRead];
      assert.ok(all.every(Number.isFinite), `NaN: ${JSON.stringify(attr)}, ziarno ${s}`);
      if (r.stats.ooGo) assert.ok(Number.isFinite(r.stats.ooGo.bu) && Number.isFinite(r.stats.ooGo.dep));
    }
  }
  const kp = keeperParams({});
  const kst = createState(G.x - 2, G.yc, Math.PI);
  for (const [bx, by, v] of [[NaN, 34, 6], [G.x - 20, NaN, 6], [G.x - 20, 34, NaN], [G.x - 20, 34, -3], [G.x - 20, 34, 1e9], [G.x, 34, 6], [G.x - 0.5, 34, 6]]) {
    const d = ooExitDepth(kst, kp, bx, by, v, { goal: G });
    assert.ok(d === -Infinity || Number.isFinite(d), `(${bx}, ${by}, ${v}): ${d}`);
  }
  const st = createState(NaN, NaN, NaN);
  const d = ooExitDepth(st, kp, G.x - 20, 34, 6, { goal: G });
  assert.ok(d === -Infinity || Number.isFinite(d));
});

test('wyjście sam na sam: nieskończenie szybki napastnik to brak wyjścia, nie najwolniejszy (przegląd QA Q5)', () => {
  const kp = keeperParams({});
  const kst = createState(G.x - 2, G.yc, Math.PI);
  assert.equal(ooExitDepth(kst, kp, G.x - 20, G.yc, Infinity, { goal: G }), -Infinity);
  assert.equal(ooExitDepth(kst, kp, G.x - 20, G.yc, 1e6, { goal: G }), -Infinity);
  // Nie-liczba i prędkość ujemna jak najwolniejszy napastnik (ooVMin): wyjście najdalsze.
  const slow = ooExitDepth(kst, kp, G.x - 20, G.yc, KP.ooVMin, { goal: G });
  assert.ok(Number.isFinite(slow) && slow > 0);
  assert.equal(ooExitDepth(kst, kp, G.x - 20, G.yc, NaN, { goal: G }), slow);
  assert.equal(ooExitDepth(kst, kp, G.x - 20, G.yc, -3, { goal: G }), slow);
});

// ---- Testy na mutacje, które przeżyły przegląd QA wyjścia (docs/przeglad-qa-wyjscie.md Q4), po jednym na mutację. ----

/** Start napastnika w sam na sam jak w kalibracji (ciąg o niskiej rozbieżności). */
const ooAtt = (s) => ({ x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) });

test('mutacja B2: WYJ wysuwa wyjście (zasięg i odwaga): WYJ 20 co najmniej 0,5 m dalej niż WYJ 1', () => {
  const kst = createState(G.x - 3, G.yc, Math.PI);
  const d = (v) => ooExitDepth(kst, keeperParams({ attr: { WYJ: v } }), G.x - 20, G.yc, 6, { goal: G });
  assert.ok(d(20) > d(1) + 0.5, `WYJ 20 ${d(20).toFixed(2)} m, WYJ 1 ${d(1).toFixed(2)} m`);
});

test('mutacja C: UST zmniejsza błąd odczytu prędkości napastnika (parametr i losowanie w scenie)', () => {
  assert.ok(keeperParams({ attr: { UST: 18 } }).ooRead < keeperParams({ attr: { UST: 4 } }).ooRead);
  const sd = (U) => {
    const e = [];
    for (let s = 1; s <= 200; s++) e.push(runKeeperScene({ mode: 'sam-na-sam', attacker: ooAtt(s), keeper: { attr: { UST: U } }, record: false }, s).stats.ooRead);
    return Math.sqrt(e.reduce((a, x) => a + x * x, 0) / e.length);
  };
  const [s18, s4] = [sd(18), sd(4)];
  assert.ok(s18 > 0 && s18 < 0.6 * s4, `odchylenie odczytu UST 18 ${s18.toFixed(3)}, UST 4 ${s4.toFixed(3)}`);
});

test('mutacja C2: błąd odczytu prędkości napastnika zmienia wyjście w scenie', () => {
  // Późne rozpoznanie (ooSee = ooDist, Dec 8, 2026): przy rozpoznaniu z 40 m napastnik jeszcze stoi (odczyt 0, czyli
  // ooVMin) i decyduje zasięg ooMax, więc błąd odczytu prędkości działa, gdy bramkarz widzi napastnika samego później.
  const dep = () => Array.from({ length: 100 }, (_, i) => runKeeperScene({ mode: 'sam-na-sam', attacker: ooAtt(i + 1), ooSee: KP.ooDist, record: false }, i + 1).stats.depthAtShot);
  const a = dep();
  const keep = KP.ooRead0;
  let b;
  try { KP.ooRead0 = 0; b = dep(); } finally { KP.ooRead0 = keep; }
  // Bez błędu odczytu (te same ziarna, ten sam ciąg losowy) głębokość przy strzale inna w większości scen.
  const diff = a.filter((x, i) => Math.abs(x - b[i]) > 1e-6).length;
  assert.ok(diff >= 50, `różne sceny: ${diff} na 100`);
});

test('mutacja D2: prędkość napastnika w scenie: przy wolnym bramkarz wychodzi dalej niż przy szybkim', () => {
  const go = (SZY) => {
    let d = 0; let n = 0;
    for (let s = 1; s <= 200; s++) {
      // Późne rozpoznanie (ooSee = ooDist, Dec 8, 2026), jak w teście C2: napastnik już biegnie, gdy bramkarz decyduje.
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: { ...ooAtt(s), attr: { SZY } }, ooSee: KP.ooDist, record: false }, s);
      if (r.stats.ooGo) { d += r.stats.ooGo.dep; n++; }
    }
    return d / Math.max(1, n);
  };
  const [slow, fast] = [go(1), go(20)];
  assert.ok(slow > fast + 1, `głębokość decyzji SZY 1 ${slow.toFixed(2)} m, SZY 20 ${fast.toFixed(2)} m`);
});

test('mutacja H: błąd oceny ooErr zmienia głębokość wyjścia (ujemny błąd zapasu: dalej)', () => {
  const kst = createState(G.x - 3, G.yc, Math.PI);
  const kp = keeperParams({});
  const d = (e) => ooExitDepth(kst, kp, G.x - 20, G.yc, 6, { goal: G, ooErr: e });
  assert.ok(d(-0.3) > d(0) && d(0) > d(0.3) && d(-0.3) > d(0.3) + 0.5, `ooErr -0,3: ${d(-0.3).toFixed(2)}, 0: ${d(0).toFixed(2)}, +0,3: ${d(0.3).toFixed(2)} m`);
});

/** Loby z serii sam na sam: zamierzony lob przed rozrzutem (stats.lob). */
function ooLobs(n = 400) {
  const out = [];
  for (let s = 1; s <= n; s++) {
    const r = runKeeperScene({ mode: 'sam-na-sam', attacker: ooAtt(s), record: false }, s);
    if (r.stats.chip) out.push(r.stats.lob);
  }
  return out;
}

test('mutacja L: siła lobu najmniejsza, przy której lob doleci pod poprzeczkę (bez nadmiaru)', () => {
  const lobs = ooLobs();
  const far = lobs.filter((l) => l.speed > KP.chipV + 1e-6);
  assert.ok(far.length >= 20, `loby mocniejsze niż chipV: ${far.length}`);
  for (const l of far) {
    assert.ok(l.speed < GL_VMAX, `lob ${l.speed.toFixed(2)} m/s`);
    assert.ok(!planShot(l.x, l.y, l.ty, l.tz, l.speed - 0.05, G).reach, `lob ${l.speed.toFixed(2)} m/s nie jest najsłabszy`);
  }
});

test('mutacja L2: lob z dalszej odległości dolatuje pod poprzeczkę (siła dobrana, gdy chipV nie wystarcza)', () => {
  const lobs = ooLobs();
  assert.ok(lobs.some((l) => !planShot(l.x, l.y, l.ty, l.tz, KP.chipV, G).reach), 'brak lobu, przy którym chipV nie wystarcza');
  for (const l of lobs) assert.ok(planShot(l.x, l.y, l.ty, l.tz, l.speed, G).reach, `lob ${l.speed.toFixed(2)} m/s z (${l.x.toFixed(1)}, ${l.y.toFixed(1)}) nie dolatuje`);
});

test('mutacja E: bramkarz nie cofa się od decyzji wyjścia do strzału, kilka profili, bez pomijania początku', () => {
  // Tolerancja 0,15 m: przy UST 20 znane cofnięcie o ok. 0,11 m w części scen (przegląd QA Q6, zmiana kierunku prostej
  // przy ruchu piłki); bez ograniczenia z dołu (mutacja E) cofnięcia do ok. 1-1,5 m.
  for (const attr of [{}, { UST: 20 }, { UST: 1 }, { WYJ: 20 }, { WYJ: 1 }, { JNJ: 20 }]) {
    for (let s = 1; s <= 100; s++) {
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: ooAtt(s), keeper: { attr } }, s);
      const tS = r.events.find((x) => x[1] === 'strzal')[0];
      const f = r.players.find((p) => p.id === 'gk').frames.filter((x) => x[0] >= (r.stats.ooGo?.t ?? Infinity) && x[0] <= tS);
      let mx = -Infinity;
      for (const x of f) {
        const d = (G.x - x[1]) * G.dir;
        if (d > mx) mx = d;
        assert.ok(mx - d <= 0.15, `${JSON.stringify(attr)}, ziarno ${s}: cofa się o ${(mx - d).toFixed(2)} m przy t ${x[0]}`);
      }
    }
  }
});

// ---- Wyjście na 11-15 m (Dec 8, 2026, uwaga właściciela: bramkarz przy strzale tylko ok. 7 m od linii). ----

test('wyjście 11-15 m: bramkarz rusza, gdy widzi napastnika samego z daleka, i przy strzale stoi na swoim zasięgu', () => {
  for (const attr of [{}, { WYJ: 15, JNJ: 15 }, { WYJ: 20, JNJ: 20 }, { WYJ: 4 }, { UST: 4 }]) {
    const kp = keeperParams({ attr });
    let d = 0; let v = 0; let go = 0; let nGo = 0;
    const n = 150;
    for (let s = 1; s <= n; s++) {
      const r = runKeeperScene({ mode: 'sam-na-sam', attacker: ooAtt(s), keeper: { attr }, record: false }, s);
      d += r.stats.depthAtShot; v += Math.hypot(r.stats.keeperAtShot.vx, r.stats.keeperAtShot.vy);
      if (r.stats.ooGo) { go += r.stats.ooGo.bu; nGo++; }
    }
    d /= n; v /= n; go /= Math.max(1, nGo);
    const tag = JSON.stringify(attr);
    // Decyzja wyjścia zapada zaraz po rozpoznaniu (napastnik z 31-39 m), nie dopiero przy ooDist 25 m.
    assert.equal(nGo, n, `${tag}: brak decyzji wyjścia`);
    assert.ok(go > KP.ooDist + 3, `${tag}: decyzja przy piłce ${go.toFixed(1)} m`);
    // Głębokość przy strzale: zasięg ooMax (z daleka wyścig czasu nie ogranicza), bez wybiegania dalej.
    assert.ok(d > kp.ooMax - 0.3 && d < kp.ooMax + 0.2, `${tag}: głębokość ${d.toFixed(2)} m, zasięg ${kp.ooMax.toFixed(2)} m`);
    // Bramkarz, który doszedł na swoją głębokość, stoi przy strzale (średnio poniżej 0,5 m/s jak w warunku QA 2 R1;
    // WYJ i JNJ 20 przy starcie z ok. 31-33 m czasem jeszcze hamuje: średnio ok. 0,37 m/s).
    assert.ok(v < 0.5, `${tag}: prędkość przy strzale ${v.toFixed(2)} m/s`);
  }
  // Przeciętny bramkarz co najmniej ok. 11 m od linii (oczekiwanie właściciela 11-15 m), WYJ i JNJ 20 nie dalej niż 16 m.
  assert.ok(ooExit({}, 150).dep > 10.7);
  assert.ok(ooExit({ WYJ: 20, JNJ: 20 }, 150).dep < 16);
});

test('wyjście 11-15 m: późniejsze rozpoznanie (napastnik bliżej) to płytsze wyjście, płynnie', () => {
  let prev = null;
  for (let see = 22; see <= 40; see += 2) {
    const d = ooExit({}, 120, { ooSee: see }).dep;
    if (prev != null) assert.ok(d >= prev - 0.15, `ooSee ${see}: ${prev.toFixed(2)} -> ${d.toFixed(2)} m`);
    if (prev != null) assert.ok(d - prev < 1.5, `ooSee ${see}: skok ${prev.toFixed(2)} -> ${d.toFixed(2)} m`);
    prev = d;
  }
  assert.ok(ooExit({}, 120, { ooSee: KP.ooDist }).dep < ooExit({}, 120).dep - 2);
});

test('wyjście: bramkarz stoi przy strzale także przy późnym rozpoznaniu (przegląd QA 2 R1, czas hamowania)', () => {
  // Bez czasu hamowania w ooExitDepth domyślny bramkarz przy strzale biegnie ok. 1,8 m/s (pomiar QA 2), z nim ok. 0,2.
  let v = 0;
  const n = 300;
  for (let s = 1; s <= n; s++) {
    const r = runKeeperScene({ mode: 'sam-na-sam', attacker: ooAtt(s), ooSee: KP.ooDist, record: false }, s);
    v += Math.hypot(r.stats.keeperAtShot.vx, r.stats.keeperAtShot.vy);
  }
  assert.ok(v / n < 0.5, `prędkość przy strzale ${(v / n).toFixed(2)} m/s`);
});
