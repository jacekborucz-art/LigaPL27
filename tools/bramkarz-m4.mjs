// Krok M4 (docs/plan-krok-m4.md): serie strzałów na bramkarza i scenariusze do podglądu 2D.
// Liczy serie runKeeperScene (src/engine/actions/keeper.js): skuteczność obron według odległości i miejsca w bramce,
// według siły strzału, według profilu bramkarza (mieszanka meczowa strzałów z shots.js sampleShot), zasłona, sam na sam,
// rodzaje wyników; zapisuje kilka scen do tools/bramkarz-m4-scenariusze.json (czyta go podgląd tools/podglad-ruchu.html).
// Format jak M3 (tools/gra-m3.mjs) z dodatkami M4:
//   { version: 4, pitch: { w: 105, h: 68 }, dt: 0.2, scenarios: [ { id, title, desc,
//     players: [ { id, label, color, frames: [ [t, x, y, v, face], ... ] } ], targets: [],
//     ball: [ [t, x, y, z], ... ], events: [ [t, "typ", "tekst"], ... ], passes: [],
//     goal: { x: 105, y0: 30.34, y1: 37.66 }, dives: [ [t, x0, y0, x1, y1], ... ] } ] }
// Typy zdarzeń M4: strzal, obrona, zlapanie, odbicie, gol, slupek, poprzeczka, obok, nad, wyjscie, blad (błąd bramkarza)
// oraz przyjecie (napastnik dochodzi do dośrodkowania). Klatki bramkarza po rozpoczęciu rzutu to rzut (linia w dives),
// nie bieg M1.
// Scenariusze: dla każdego opisu pierwsze ziarno 1, 2, 3, ..., którego przebieg pokazuje opisane zdarzenie (wybór
// przykładu do obejrzenia; silnik liczy każdą próbę tak samo, bez wiedzy o wyniku).
// Uruchomienie: node tools/bramkarz-m4.mjs [liczba prób na komórkę, domyślnie 2000]. Nie jest częścią npm test.
// Gra bez zmian: goal.js, shots.js i keeper.js nie są używane w meczu.
import fs from 'node:fs';
import { ACT } from '../src/engine/actions/config.js';
import { runKeeperScene } from '../src/engine/actions/keeper.js';
import { sampleShot } from '../src/engine/actions/shots.js';
import { Rng } from '../src/core/rng.js';

const DT = ACT.step;
const OUT = new URL('./bramkarz-m4-scenariusze.json', import.meta.url);
const N = Math.max(1, Math.floor(Number(process.argv[2]) || 2000));
const pct = (a, b) => (b > 0 ? ((100 * a) / b).toFixed(1) : '-');
const GX = 105;

/** Seria scen: odsetki (obrony celnych, złapania, odbicia przed siebie, rożne, gole, obok/nad, błędy). */
function run(cfgOf, n = N) {
  const c = { on: 0, saved: 0, catch: 0, front: 0, touched: 0, gol: 0, rozny: 0, off: 0, blad: 0, wood: 0, n: 0 };
  let ms = performance.now();
  for (let s = 1; s <= n; s++) {
    const r = runKeeperScene({ ...cfgOf(s), record: false }, s);
    c.n++;
    if (r.onTarget) { c.on++; if (r.saved) c.saved++; }
    if (r.save === 'catch') c.catch++;
    if (r.save === 'front') c.front++;
    if (r.save === 'blad') c.blad++;
    if (r.touched) c.touched++;
    if (r.outcome === 'gol') c.gol++;
    if (r.outcome === 'rozny') c.rozny++;
    if (r.outcome === 'obok' || r.outcome === 'nad') c.off++;
    if (r.rec?.res0.wood) c.wood++;
  }
  ms = (performance.now() - ms) / n;
  return { ...c, save: pct(c.saved, c.on), ms };
}
/** Strzał mieszanki meczowej dla ziarna s (ten sam dla każdego profilu bramkarza). */
const mixShot = (s) => {
  const p = sampleShot(new Rng(s * 7919 + 13), { attr: {} });
  return { x: p.x, y: p.y, ty: p.ty, tz: p.tz, speed: p.speed };
};
const table = (head, rows) => {
  const w = head.map((h, i) => Math.max(String(h).length, ...rows.map((r) => String(r[i]).length)));
  const line = (r) => r.map((v, i) => String(v).padStart(w[i])).join('  ');
  console.log(line(head));
  for (const r of rows) console.log(line(r));
};

console.log(`Bramkarz (krok M4): ${N} prób na komórkę, ziarna 1-${N}; bramkarz z atrybutami 10, strzał bez rozrzutu, jeśli nie podano.`);
console.log('W komórce: skuteczność obron celnych strzałów w % (cele [SZAC], znawca: ok. 65-75 % w mieszance meczowej).');

// ---- Odległość (środek boiska) i miejsce w bramce, siła 24 m/s. ----
const ZONES = [['srodek-nisko', 'środek nisko'], ['srodek-wysoko', 'środek wysoko'], ['bok-P', 'bok 1,1 m'], ['rog-dol-P', 'róg dolny'], ['rog-gora-P', 'róg górny'], ['po-ziemi-P', 'po ziemi przy słupku']];
const DISTS = [6, 11, 16, 20, 25, 30];
console.log('\nOdległość x miejsce w bramce (strzał z osi bramki, 24 m/s):');
table(['strefa', ...DISTS.map((d) => `${d} m`)], ZONES.map(([z, name]) => [name, ...DISTS.map((d) => run(() => ({ shot: { x: GX - d, y: 34, zone: z, speed: 24 } })).save)]));

// ---- Siła strzału. ----
const SPEEDS = [16, 20, 24, 28, 32];
console.log('\nSiła strzału (m/s) x sytuacja:');
table(['sytuacja', ...SPEEDS.map((v) => `${v}`)], [
  ['16 m, róg dolny', { x: 89, y: 34, zone: 'rog-dol-P' }], ['16 m, bok', { x: 89, y: 34, zone: 'bok-P' }],
  ['25 m, róg górny', { x: 80, y: 34, zone: 'rog-gora-P' }], ['11 m z ukosa (y 26), róg dalszy', { x: 94, y: 26, zone: 'rog-dol-P' }],
].map(([name, sh]) => [name, ...SPEEDS.map((v) => run(() => ({ shot: { ...sh, speed: v } })).save)]));

// ---- Profile bramkarza na mieszance meczowej. ----
const PROFILES = [
  ['przeciętny (10)', {}], ['świetny (16)', { REF: 16, CHW: 16, UST: 16, WYJ: 16, JNJ: 16, ZWI: 16, SKO: 16, OPA: 16 }],
  ['słaby (6)', { REF: 6, CHW: 6, UST: 6, WYJ: 6, JNJ: 6, ZWI: 6, SKO: 6, OPA: 6 }],
  ['REF 18', { REF: 18 }], ['REF 6', { REF: 6 }], ['CHW 18', { CHW: 18 }], ['CHW 6', { CHW: 6 }],
  ['ZWI 18', { ZWI: 18 }], ['SKO 18', { SKO: 18 }], ['UST 18', { UST: 18 }], ['UST 4', { UST: 4 }],
];
console.log('\nProfile bramkarza, mieszanka meczowa (6-30 m, 55 % w róg; strzelcy 10 z rozrzutem):');
console.log('  obrony: % celnych; złap.: % dotkniętych; przed s.: odbicia przed siebie % dotkniętych; rożne, gole, obok/nad, obramowanie, błędy: % strzałów.');
table(['profil', 'obrony', 'złap.', 'przed s.', 'rożne', 'gole', 'obok/nad', 'obram.', 'błędy', 'ms/strz.'], PROFILES.map(([name, attr]) => {
  const r = run((s) => ({ shot: mixShot(s), keeper: { attr } }));
  return [name, r.save, pct(r.catch, r.touched), pct(r.front, r.touched), pct(r.rozny, r.n), pct(r.gol, r.n), pct(r.off, r.n), pct(r.wood, r.n), pct(r.blad, r.n), r.ms.toFixed(3)];
}));
console.log('\nPrzedziały odległości w mieszance (przeciętny bramkarz):');
{
  const B = [[0, 0], [0, 0], [0, 0]];
  for (let s = 1; s <= 3 * N; s++) {
    const p = sampleShot(new Rng(s * 7919 + 13), { attr: {} });
    const r = runKeeperScene({ shot: { x: p.x, y: p.y, ty: p.ty, tz: p.tz, speed: p.speed }, record: false }, s);
    if (r.onTarget) { B[p.band][0]++; if (r.saved) B[p.band][1]++; }
  }
  table(['przedział', 'celne', 'obrony %'], ACT.goal.shot.mix.dist.map(([a, b], i) => [`${a}-${b} m`, B[i][0], pct(B[i][1], B[i][0])]));
}

// ---- Zasłona, sam na sam, błąd. ----
console.log('\nZasłona (strzał z 21 m w bok, 25 m/s; zawodnik na linii wzroku):');
table(['ustawienie', 'obrony'], [
  ['bez zasłony', run(() => ({ shot: { x: 84, y: 34, zone: 'bok-P', speed: 25 } })).save],
  ['zasłona 9 m przed bramką', run(() => ({ shot: { x: 84, y: 34, zone: 'bok-P', speed: 25 }, blockers: [{ x: 96, y: 34.3 }] })).save],
  ['zasłona 16 m przed bramką', run(() => ({ shot: { x: 84, y: 34, zone: 'bok-P', speed: 25 }, blockers: [{ x: 89, y: 34.2 }] })).save],
  ['zawodnik 3 m obok linii', run(() => ({ shot: { x: 84, y: 34, zone: 'bok-P', speed: 25 }, blockers: [{ x: 96, y: 37 }] })).save],
]);
const ooStart = (s) => ({ x: 66 + 8 * ((s * 0.754877) % 1), y: 28 + 12 * ((s * 0.56984) % 1) });
console.log('\nSam na sam (napastnik z 31-39 m biegnie na bramkę; strzał, gdy bramkarz bliżej niż ok. 5 m, najpóźniej z ok. 10 m, nisko w róg z większą luką albo lob nad wysuniętym):');
table(['bramkarz', 'obrony', 'gole % prób'], [['przeciętny (10)', {}], ['WYJ 18', { WYJ: 18 }], ['JNJ 18', { JNJ: 18 }], ['WYJ i JNJ 18', { WYJ: 18, JNJ: 18 }], ['WYJ i JNJ 4', { WYJ: 4, JNJ: 4 }]]
  .map(([name, attr]) => { const r = run((s) => ({ mode: 'sam-na-sam', attacker: ooStart(s), keeper: { attr } })); return [name, r.save, pct(r.gol, r.n)]; }));
console.log('\nBłąd bramkarza (łatwy strzał z 17 m w środek nisko, 22 m/s): % prób zakończonych błędem:');
const easy = { x: 88, y: 34, zone: 'srodek-nisko', speed: 22 };
table(['bramkarz', 'sucho', 'deszcz', 'śnieg'], [['CHW/OPA 4', { CHW: 4, OPA: 4 }], ['przeciętny (10)', {}], ['CHW/OPA 18', { CHW: 18, OPA: 18 }]]
  .map(([name, attr]) => [name, ...[null, 'deszcz', 'snieg'].map((w) => pct(run(() => ({ shot: easy, keeper: { attr }, weather: w }), 4 * N).blad, 4 * N))]));

// ---- Scenariusze do podglądu. ----
const COL = { gk: '#f2c200', s: '#e33', a0: '#e33', a1: '#f66', a2: '#36f', a3: '#69f', z0: '#36f', z1: '#69f' };
const SC = [
  {
    id: 'strzal-zlapanie', title: 'Słaby strzał w środek: bramkarz łapie',
    desc: 'Strzał z 16 m w środek bramki, 17 m/s. Bramkarz ustawiony na dwusiecznej kąta, ok. 2 m przed linią, łapie piłkę.',
    cfg: { shot: { x: 89, y: 34, zone: 'srodek-nisko', speed: 17 } }, pred: (r) => r.save === 'catch',
  },
  {
    id: 'rog-gol', title: 'Mocny strzał w dolny róg: gol mimo rzutu',
    desc: 'Strzał z 16 m w dolny róg, 28 m/s. Bramkarz reaguje po ok. 0,26 s (REF 10) i rzuca się, ale nie sięga piłki.',
    cfg: { shot: { x: 89, y: 34, zone: 'rog-dol-P', speed: 28 } }, pred: (r) => r.outcome === 'gol' && r.dives.length > 0,
  },
  {
    id: 'parada-do-boku', title: 'Parada: odbicie do boku',
    desc: 'Strzał z 20 m w bok bramki, 25 m/s. Bramkarz rzuca się i odbija piłkę do boku, poza światło bramki.',
    cfg: { shot: { x: 85, y: 30, zone: 'bok-P', speed: 25 } }, pred: (r) => r.save === 'wide' && r.outcome === 'odbicie',
  },
  {
    id: 'odbicie-przed-siebie', title: 'Odbicie przed siebie (okazja do dobitki)',
    desc: 'Mocny strzał z 14 m blisko bramkarza o słabym chwytaniu (CHW 6): piłka odbita przed siebie, zostaje w polu karnym (dobitka w kroku M5).',
    cfg: { shot: { x: 91, y: 34, zone: 'bok-L', speed: 29 }, keeper: { attr: { CHW: 6 }, label: 'Bramkarz CHW 6' } }, pred: (r) => r.save === 'front',
  },
  {
    id: 'nad-poprzeczke', title: 'Przeniesienie nad poprzeczkę: rzut rożny',
    desc: 'Strzał z 25 m w górny róg, 27 m/s. Bramkarz sięga piłki na granicy zasięgu i przenosi ją nad poprzeczką.',
    cfg: { shot: { x: 80, y: 34, zone: 'rog-gora-P', speed: 27 } }, pred: (r) => (r.save === 'over' || r.save === 'tip') && r.outcome === 'rozny',
  },
  {
    id: 'slupek', title: 'Strzał w słupek',
    desc: 'Strzał z 18 m przy słupku (strzelec 10, rozrzut wykonania). Piłka trafia w słupek i wraca w pole.',
    cfg: { shot: { x: 87, y: 34, ty: 37.6, tz: 1, speed: 24 }, shooter: { attr: {}, label: 'Strzelec 10' } }, pred: (r) => r.outcome === 'slupek',
  },
  {
    id: 'poprzeczka', title: 'Strzał w poprzeczkę',
    desc: 'Strzał z 18 m pod poprzeczkę (rozrzut wykonania). Piłka odbija się od poprzeczki.',
    cfg: { shot: { x: 87, y: 34, ty: 34.8, tz: 2.4, speed: 24 }, shooter: { attr: {}, label: 'Strzelec 10' } }, pred: (r) => r.outcome === 'poprzeczka',
  },
  {
    id: 'nad-bramka', title: 'Strzał nad bramką',
    desc: 'Strzał z 22 m za wysoko: piłka przechodzi nad poprzeczką (to nie gol), bramkarz ją puszcza.',
    cfg: { shot: { x: 83, y: 34, ty: 33, tz: 3.1, speed: 26 } }, pred: (r) => r.outcome === 'nad',
  },
  {
    id: 'obok-bramki', title: 'Strzał obok bramki',
    desc: 'Strzał z 20 m z ukosa przy słupku, strzelec o słabym wykończeniu (WYK 6): piłka mija słupek, bramkarz ją puszcza.',
    cfg: { shot: { x: 86, y: 26, ty: 37.4, tz: 0.6, speed: 25 }, shooter: { attr: { WYK: 6, TEC: 6 }, label: 'Strzelec WYK 6' } },
    pred: (r) => r.outcome === 'obok' && !r.rec.res0.wood,
  },
  {
    id: 'zaslona', title: 'Strzał zza zasłony',
    desc: 'Obrońca stoi na linii wzroku bramkarza 9 m przed bramką: bramkarz widzi piłkę tylko częściowo, reaguje później i nie sięga.',
    cfg: { shot: { x: 84, y: 34, zone: 'bok-P', speed: 25 }, blockers: [{ x: 96, y: 34.3, label: 'Obrońca (zasłona)' }] }, pred: (r) => r.outcome === 'gol' && r.rec.tSee > 0.1,
  },
  {
    id: 'sam-na-sam', title: 'Sam na sam: bramkarz skraca kąt i broni',
    desc: 'Napastnik biegnie z piłką na bramkę z ok. 37 m; bramkarz (WYJ 15, JNJ 15) rusza, gdy tylko widzi go samego, wychodzi na swój zasięg ok. 13 m od linii, staje tam przed strzałem i broni.',
    cfg: { mode: 'sam-na-sam', attacker: { x: 68, y: 31, label: 'Napastnik' }, keeper: { attr: { WYJ: 15, JNJ: 15 }, label: 'Bramkarz WYJ 15' } }, pred: (r) => r.saved,
  },
  {
    id: 'wyjscie-do-pilki', title: 'Wyjście do prostopadłej piłki',
    desc: 'Piłka toczy się w pole karne, napastnik goni ją z tyłu. Bramkarz liczy, że zdąży pierwszy (czas dotarcia z ruchu M1), wychodzi i zbiera piłkę.',
    cfg: { mode: 'wolna-pilka', loose: { x: 82, y: 33, vx: 9, vy: 0.6 }, attacker: { x: 75, y: 31, label: 'Napastnik' } }, pred: (r) => r.outcome === 'zlapanie',
  },
  {
    id: 'dosrodkowanie-piastka', title: 'Dośrodkowanie w tłok: piąstkowanie',
    desc: 'Dośrodkowanie z boku w pole bramkowe, przy piłce kilku zawodników; bramkarz wychodzi i piąstkuje zamiast łapać.',
    cfg: {
      mode: 'dosrodkowanie', cross: { x: 92, y: 6, tx: 100.5, ty: 33.5, angle: 22 },
      attackers: [{ x: 95, y: 31, label: 'Napastnik' }, { x: 96, y: 36, label: 'Napastnik' }], defenders: [{ x: 98, y: 32, label: 'Obrońca' }, { x: 99, y: 35, label: 'Obrońca' }],
    },
    pred: (r) => r.pre?.outcome === 'piastkowanie',
  },
  {
    id: 'blad-bramkarza', title: 'Błąd bramkarza w deszczu',
    desc: 'Łatwy strzał z 17 m, bramkarz o słabym chwytaniu i opanowaniu (CHW 4, OPA 4), mokra piłka: piłka wyślizguje się z rąk albo przechodzi pod ręką.',
    cfg: { shot: { x: 88, y: 34, zone: 'srodek-nisko', speed: 22 }, keeper: { attr: { CHW: 4, OPA: 4 }, label: 'Bramkarz CHW 4' }, weather: 'deszcz' }, pred: (r) => r.save === 'blad',
  },
];

const scenarios = [];
console.log('\nScenariusze do podglądu:');
for (const sc of SC) {
  let seed = 0; let r = null;
  for (let s = 1; s <= 20000 && !r; s++) {
    const q = runKeeperScene({ ...sc.cfg, record: false }, s);
    if (sc.pred(q)) { seed = s; r = runKeeperScene({ ...sc.cfg, record: true }, s); }
  }
  if (!r) { seed = 1; r = runKeeperScene({ ...sc.cfg, record: true }, 1); }
  scenarios.push({
    id: sc.id, title: sc.title, desc: `${sc.desc} Wynik: ${r.outcome} (ziarno ${seed}).`,
    players: r.players.map((p) => ({ id: p.id, label: p.label, color: COL[p.id] ?? '#999', frames: p.frames })),
    targets: [], ball: r.ball, events: r.events, passes: [], goal: r.goal, dives: r.dives,
  });
  const nf = r.players[0].frames.length;
  const same = r.players.every((p) => p.frames.length === nf) && r.ball.length === nf;
  console.log(`  ${sc.id.padEnd(22)} ziarno ${String(seed).padStart(5)}, wynik ${String(r.outcome).padEnd(10)} ${r.events.length} zdarzeń, ${r.dives.length} rzutów, ${nf} klatek${same ? '' : ' BŁĄD: różna liczba klatek'}${sc.pred(r) ? '' : ' (BRAK opisanego zdarzenia)'}`);
}
fs.writeFileSync(OUT, `${JSON.stringify({ version: 4, pitch: { w: 105, h: 68 }, dt: DT, scenarios })}\n`);
console.log(`Zapisano ${OUT.pathname.split('/').slice(-2).join('/')}: ${scenarios.length} scenariuszy`);
