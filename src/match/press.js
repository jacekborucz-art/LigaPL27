// Konferencja prasowa po meczu: klimat w mediach (agresywna, neutralna, pozytywna), sala z nazwanymi
// dziennikarzami fikcyjnych redakcji, słowo wstępne, pytania zależne od sytuacji, dopytania, tony odpowiedzi,
// pamięć prasy (obietnice, unikanie mediów) i presja na morale drużyny, także gdy trener pominie konferencję.
//
// Zasady (jak w briefings.js): czyste funkcje, wynik to nowe obiekty, losowość tylko z ziarna.
// Gracz nie widzi liczb: skutki opisuje effectWords(). Opis i uzasadnienie: docs/konferencja-prasowa.md.
// Wartości balansowe oznaczone [SZAC].

import { Rng, clamp } from '../core/rng.js';
import { PASSIVE } from '../training/scouting.js';

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

// ================================================================ Klimat

export const CLIMATES = {
  agresywna: {
    label: 'Prasa agresywna', short: 'Agresywna',
    mood: 'Na sali gorąco. Dziennikarze szukają winnych i mocnych słów.',
    skip: 'Jeśli pominiesz konferencję, krytyka trafi do szatni bez twojej odpowiedzi, a media napiszą, że unikasz pytań.',
    base: -0.8, // [SZAC] bazowa presja na morale kadry (skala 1-20)
  },
  neutralna: {
    label: 'Prasa neutralna', short: 'Neutralna',
    mood: 'Spokojna sala. Pytania o mecz, skład i kolejne cele.',
    skip: 'Jeśli pominiesz konferencję, na salę pójdzie asystent. Media odnotują twoją nieobecność.',
    base: 0,
  },
  pozytywna: {
    label: 'Prasa pozytywna', short: 'Pozytywna',
    mood: 'Życzliwa atmosfera. Media kibicują drużynie i chcą usłyszeć trenera.',
    skip: 'Jeśli pominiesz konferencję, dobre artykuły i tak się ukażą, ale bez twoich słów podbudują szatnię słabiej.',
    base: 0.4, // [SZAC]
  },
};
export const CLIMATE_IDS = Object.keys(CLIMATES);

// Limity łącznych skutków jednej konferencji [SZAC]
export const PRESS_LIMITS = { teamMorale: [-1.5, 0.7], board: [-5, 4], fans: [-6, 6], media: [-10, 8], player: [-2, 1.5] };
// Konferencja przedmeczowa: mniejszy wpływ (zapowiedź, nie recenzja meczu) [SZAC]
export const PRESS_LIMITS_PRE = { teamMorale: [-0.8, 0.4], board: [-3, 3], fans: [-4, 4], media: [-8, 6] };

// Zawyżona pochwała (decyzja eksperta futbolu, Dec 20, 2026, wariant C): trener chwali jakość gry (praise: 'result'),
// a mecz pokazał co innego (xG) albo drużyna przegrywa seriami. Media tracą zaufanie, zarząd chce, żeby trener widział
// problemy, kibice reagują tylko przy serii porażek; pochwała nie podnosi morale. Powtórki w 3 ostatnich konferencjach
// x1,5 i x2. Przed meczem skutki x0,6. Bez losowania. Wyłącznik: enabled. Opis: docs/konferencja-prasowa.md rozdz. 8. [SZAC]
export const PRESS_PRAISE = { enabled: true, media: -1.5, board: -1, fans: -1, rep: [1, 1.5, 2], climate: -0.6, pre: 0.6 };
const OP_HEADLINE = { post: '{coach}: byliśmy lepsi. Statystyki mówią co innego', pre: '{coach}: jesteśmy w formie. Wyniki mówią co innego' };

/**
 * Czy odpowiedź jest zawyżoną pochwałą. a: odpowiedź (pole praise), c: kontekst konferencji, pre: konferencja przedmeczowa.
 * Po meczu: praise 'result' i (porażka przy xG rywala wyższym o 0,3 albo xG rywala wyższe o 0,8).
 * Przed meczem: praise 'result' i co najmniej 2 porażki z rzędu. Odpowiedź bez pola praise: nigdy.
 */
export function isOverpraise(a, c = {}, pre = false) {
  if (!PRESS_PRAISE.enabled || a?.praise !== 'result') return false;
  if (pre) return (c.lossStreak ?? 0) >= 2;
  const gap = (c.xgAgainst ?? 0) - (c.xgFor ?? 0);
  return (c.res === 'P' && gap >= 0.3) || gap >= 0.8;
}

/** Stan prasy w grze (leniwie: stare zapisy nie mają tego pola). */
export function pressState(game) {
  const p = game.press && typeof game.press === 'object' ? game.press : {};
  game.press = {
    v: 1,
    climate: CLIMATES[p.climate] ? p.climate : 'neutralna',
    left: Number.isFinite(p.left) ? p.left : 0,
    streak: Number.isFinite(p.streak) ? p.streak : 0,
    relation: Number.isFinite(p.relation) ? p.relation : 50,
    promises: Array.isArray(p.promises) ? p.promises : [],
    last: p.last ?? null,
    log: Array.isArray(p.log) ? p.log : [],
    pre: p.pre ?? null,
    preLog: Array.isArray(p.preLog) ? p.preLog : [],
    cases: Array.isArray(p.cases) ? p.cases : [], // sprawy dyscyplinarne czekające na decyzję
    discipline: Array.isArray(p.discipline) ? p.discipline : [], // decyzje (upomnienia, kary) do recydywy
    asked: Array.isArray(p.asked) ? p.asked : [], // id pytań zadanych w ostatnich konferencjach (mniej powtórek)
  };
  // Zawyżona pochwała (1/0) w 3 ostatnich konferencjach i ich suma: pola pojawiają się po pierwszej konferencji
  // (nextPressState), więc zapis bez konferencji ma ten sam kształt co wcześniej (tests/bitGolden.test.mjs)
  if (Array.isArray(p.opRecent)) {
    game.press.opRecent = p.opRecent.slice(-3);
    game.press.overpraise = overpraiseOf(game.press);
  }
  return game.press;
}

/**
 * Wynik meczu i kontekst klubu w liczbach (bez losowania). Zwraca listę składników z opisem.
 * ctx: patrz pressCtx w matchday.js.
 */
export function climateFactors(ctx, state = {}) {
  const f = [];
  const add = (v, text) => { if (Math.abs(v) >= 0.05) f.push({ v: r2(v), text }); };
  const d = ctx.pts == null ? 0 : ctx.pts - (ctx.expPts ?? 1.2); // przed meczem: bez wyniku
  if (ctx.pts != null) add(1.6 * d, d >= 0.8 ? 'Wynik ponad oczekiwania' : d > 0 ? 'Wynik zgodny z oczekiwaniami' : d <= -1.5 ? 'Porażka z teoretycznie słabszym rywalem' : 'Wynik poniżej oczekiwań');
  const l5 = ctx.last5 ?? [];
  const w = l5.filter((x) => x === 'W').length; const l = l5.filter((x) => x === 'P').length;
  add(0.5 * (w - l), w - l >= 2 ? `${w} ${plural(w, 'zwycięstwo', 'zwycięstwa', 'zwycięstw')} w ostatnich ${l5.length} meczach` : l - w >= 2 ? `${l} ${plural(l, 'porażka', 'porażki', 'porażek')} w ostatnich ${l5.length} meczach`
    : w > l ? 'Więcej zwycięstw niż porażek w ostatnich meczach' : 'Więcej porażek niż zwycięstw w ostatnich meczach');
  if (ctx.position && ctx.goalTarget && (ctx.roundsPlayed ?? 0) >= 5) {
    const gap = ctx.goalTarget - ctx.position;
    add(clamp(gap * 0.25, -2, 1.5), gap >= 0 ? 'Drużyna realizuje cel zarządu' : 'Drużyna poniżej celu zarządu');
  }
  const pr = ctx.prestige ?? 5;
  if (pr > 6) add(-(pr - 6) * 0.3, 'Wielki klub, wielkie oczekiwania');
  else if (pr <= 4) add(0.3, 'Media lubią mniejsze kluby');
  if (ctx.redUser) add(-0.5, `Czerwona kartka: ${ctx.redUser.name}`);
  if ((ctx.boardTrust ?? 60) < 35) add(-1, 'Zarząd traci cierpliwość');
  if ((ctx.fansMood ?? 55) < 35) add(-0.8, 'Kibice są wściekli');
  const rel = state.relation ?? 50;
  add((rel - 50) / 15, rel >= 50 ? 'Dobre relacje trenera z dziennikarzami' : 'Napięte relacje trenera z dziennikarzami');
  if (state.last?.mode === 'skipped') add(-1, 'Media pamiętają, że ominąłeś ostatnią konferencję');
  if (state.last?.mode === 'walkout') add(-1.5, 'Media pamiętają, że wyszedłeś z ostatniej konferencji');
  if (PRESS_PRAISE.enabled && overpraiseOf(state) >= 2) add(PRESS_PRAISE.climate, 'Media nie wierzą w zapewnienia trenera');
  const sum = f.reduce((s, x) => s + x.v, 0);
  return { factors: f, score: r2(ctx.derby ? sum * 1.3 : sum) };
}

/**
 * Klimat prasy po meczu: kontekst daje wagi, ziarno wybiera (deterministycznie).
 * Narracja: dopóki state.left > 0, obecny klimat dostaje +0,3 do wagi. [SZAC]
 */
export function pickClimate(ctx, state = {}, seed = 'prasa') {
  const { factors, score } = climateFactors(ctx, state);
  // Popularność trenera w mediach (src/career/coachCareer.js): do +-8 % w stronę życzliwej albo krytycznej prasy [SZAC]
  const tilt = 0.08 * clamp(((ctx.coachMedia ?? 50) - 50) / 50, -1, 1);
  const pAgr = clamp(0.28 - 0.09 * score - tilt, 0.04, 0.88);
  const pPos = clamp(0.28 + 0.09 * score + tilt, 0.04, 0.88);
  const weights = { agresywna: pAgr, pozytywna: pPos, neutralna: Math.max(0.12, 1 - pAgr - pPos) };
  const inertia = (state.left ?? 0) > 0 && CLIMATES[state.climate];
  if (inertia) weights[state.climate] += 0.3;
  const total = Object.values(weights).reduce((s, v) => s + v, 0);
  const probs = Object.fromEntries(CLIMATE_IDS.map((k) => [k, r2(weights[k] / total)]));
  const climate = new Rng(`${seed}|klimat`).weighted(CLIMATE_IDS, (k) => weights[k]);
  const sign = climate === 'agresywna' ? -1 : climate === 'pozytywna' ? 1 : 0;
  let reasons = sign ? factors.filter((x) => Math.sign(x.v) === sign).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 2).map((x) => x.text)
    : [score <= -1 ? 'Wynik dał powody do krytyki, ale media wstrzymują się z oceną' : score >= 1 ? 'Dobry wynik, ale media nie dają się porwać' : 'Bez wielkich emocji wokół klubu'];
  if (ctx.derby) reasons = ['Derby podgrzały atmosferę', ...reasons].slice(0, 3);
  if (inertia && state.climate === climate && (state.streak ?? 0) >= 1) reasons.push(`Ta narracja trwa od ${state.streak + 1} ${plural(state.streak + 1, 'meczu', 'meczów', 'meczów')}`);
  if (!reasons.length) reasons.push(sign < 0 ? 'Media zawsze znajdą temat' : sign > 0 ? 'Media są w dobrym nastroju' : 'Bez wielkich emocji wokół klubu');
  return { climate, score, probs, reasons, factors };
}

/** Liczba zawyżonych pochwał w 3 ostatnich konferencjach (stary zapis bez pola: 0). */
export function overpraiseOf(state = {}) {
  if (Array.isArray(state?.opRecent)) return state.opRecent.slice(-3).reduce((s, x) => s + (x ? 1 : 0), 0);
  return Number.isFinite(state?.overpraise) ? state.overpraise : 0;
}

function plural(n, one, few, many) {
  if (n === 1) return one;
  const d = n % 10; const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

// ================================================================ Sala: redakcje i dziennikarze (fikcyjne)

export const OUTLETS = {
  dziennik: { name: 'Przegląd Ligowy', kind: 'dziennik ogólnopolski' },
  portal: { name: 'PoGwizdku.pl', kind: 'portal' },
  tabloid: { name: 'Plotka Boiskowa', kind: 'tabloid' },
  kanal: { name: 'Kanał Trybuna', kind: 'kanał internetowy' },
  tygodnik: { name: 'Tygodnik Futbol', kind: 'tygodnik' },
  lokalne: { name: 'Kurier Sportowy', kind: 'media lokalne' },
  klubowa: { name: 'Klubowa telewizja', kind: 'telewizja klubu' },
};
const ROOMS = {
  agresywna: ['tabloid', 'kanal', 'portal', 'dziennik', 'lokalne'],
  neutralna: ['dziennik', 'lokalne', 'portal', 'tygodnik'],
  pozytywna: ['lokalne', 'klubowa', 'dziennik', 'portal'],
};
const CITY = {
  warszawa: 'Warszawa', poznan: 'Poznań', czestochowa: 'Częstochowa', bialystok: 'Białystok', lodz: 'Łódź', szczecin: 'Szczecin',
  krakow: 'Kraków', slask: 'Śląsk', wroclaw: 'Wrocław', 'dolny-slask': 'Dolny Śląsk', lublin: 'Lublin', kielce: 'Kielce', radom: 'Radom',
  plock: 'Płock', trojmiasto: 'Trójmiasto', podkarpacie: 'Podkarpacie', malopolska: 'Małopolska', rzeszow: 'Rzeszów', bielsko: 'Podbeskidzie',
  opole: 'Opole', mazowsze: 'Mazowsze', lodzkie: 'Ziemia Łódzka', bydgoszcz: 'Bydgoszcz', pomorze: 'Pomorze', kujawy: 'Kujawy',
  lubuskie: 'Lubuskie', wielkopolska: 'Wielkopolska',
};
// Imiona i nazwiska do losowania fikcyjnych dziennikarzy (nazwiska nieodmienne przez rodzaj)
const FIRST_F = ['Anna', 'Katarzyna', 'Marta', 'Agnieszka', 'Joanna', 'Dorota', 'Ewa', 'Karolina', 'Magdalena', 'Natalia', 'Monika', 'Aleksandra'];
const FIRST_M = ['Paweł', 'Tomasz', 'Michał', 'Piotr', 'Krzysztof', 'Łukasz', 'Jakub', 'Bartosz', 'Grzegorz', 'Marcin', 'Wojciech', 'Rafał', 'Adrian', 'Dariusz'];
const LAST = ['Wrona', 'Sikora', 'Kubiak', 'Pawlak', 'Sobczak', 'Zając', 'Krawczyk', 'Wilk', 'Kowal', 'Stelmach', 'Gil', 'Kasprzak', 'Michalak', 'Szulc', 'Kłos', 'Mazur', 'Ryba', 'Socha', 'Grzelak', 'Tomczyk', 'Olejnik', 'Wójcik', 'Kaczmarek', 'Jasiak', 'Bartczak', 'Domagała', 'Furman', 'Rosiak'];

function personFrom(rng) {
  const female = rng.chance(0.4);
  return { name: `${rng.pick(female ? FIRST_F : FIRST_M)} ${rng.pick(LAST)}`, female };
}

/** Dziennikarz redakcji: losowany raz na grę (lokalny i klubowy raz na klub), więc wraca co mecz. */
export function journalist(outletId, { gameSeed = 'gra', clubId = '', region = '' } = {}, salt = 0) {
  const local = outletId === 'lokalne' || outletId === 'klubowa';
  const p = personFrom(new Rng(`dziennikarz:${gameSeed}:${outletId}:${local ? clubId : ''}${salt ? `:${salt}` : ''}`));
  const o = OUTLETS[outletId];
  const outlet = outletId === 'lokalne' ? `${o.name} ${CITY[region] ?? 'Region'}` : o.name;
  return { id: outletId, name: p.name, female: p.female, outlet, kind: o.kind };
}

// ================================================================ Tony odpowiedzi

export const TONES = {
  spokojny: { label: 'Spokojnie', base: { media: 1, board: 1, fans: 0, morale: 0.1 }, loud: 0.5 },
  pewny: { label: 'Pewny siebie', base: { media: 0, board: 0, fans: 1, morale: 0.2 }, loud: 1.2 },
  dyplomatyczny: { label: 'Dyplomatycznie', base: { media: 1, board: 1, fans: 0, morale: 0 }, loud: 0.4 },
  konfrontacyjny: { label: 'Konfrontacyjnie', base: { media: -3, board: -1, fans: 1, morale: 0.1 }, loud: 3 },
  humor: { label: 'Z humorem', base: { media: 2, board: 0, fans: 0, morale: 0.1 }, loud: 1.5 },
  bezkomentarza: { label: 'Bez komentarza', base: { media: -2, board: 0, fans: 0, morale: 0 }, loud: 0.8 },
};
const NO_COMMENT = { tone: 'bezkomentarza', text: 'Bez komentarza.' };

// ================================================================ Pytania
// q: tekst neutralny albo { neu, agr, pos } (wariant wg klimatu). w(c): waga wyboru (0 = nie pasuje).
// by: preferowane redakcje. a(c): odpowiedzi { tone, text, fans, board, media, morale, player:{who, d},
// fine, promise, drop, follow, h:{agr, neu, pos} (nagłówek) }. sensitive: dodaje "Bez komentarza".
// Efekty odpowiedzi DOKŁADAJĄ się do bazy tonu. morale: cała drużyna (skala 1-20). [SZAC]

const ambition = (c) => (c.tier === 1 ? { text: 'mistrzostwo', target: 1 } : { text: 'awans', target: 2 });

// Słowo wstępne po meczu pucharowym: rozstrzygnięcie (trofeum, awans, odpadnięcie, seria karnych, pierwszy mecz dwumeczu)
function openingKo(c) {
  const pens = c.so ? ' po rzutach karnych' : '';
  if (c.outcome === 'trophy') return [
    { tone: 'spokojny', text: c.so ? 'Rzuty karne to nerwy do ostatniej chwili. Zawodnicy wytrzymali presję i to trofeum należy do nich.' : 'To trofeum należy do zawodników i kibiców. Zasłużyli na nie.', morale: 0.3 },
    { tone: 'pewny', text: 'Przyjechaliśmy po trofeum i je zdobyliśmy. Ta drużyna chce więcej.', fans: 2, morale: 0.2 },
    { tone: 'dyplomatyczny', text: `Szacunek dla drużyny ${c.oppName}. Taki mecz zostaje w pamięci na lata.` },
  ];
  if (c.outcome === 'promoted') return [
    { tone: 'spokojny', text: `Awans do wyższej ligi${pens}. To nagroda za cały sezon pracy.`, morale: 0.3 },
    { tone: 'pewny', text: 'Nie przyszliśmy tu na wycieczkę. Ta drużyna zasłużyła na wyższą ligę.', fans: 2, morale: 0.2 },
    { tone: 'dyplomatyczny', text: `Szacunek dla drużyny ${c.oppName}. Baraże zawsze są loterią nerwów.` },
  ];
  if (c.outcome === 'adv' || c.outcome === 'padv') return [
    { tone: 'spokojny', text: c.so ? 'Awans po rzutach karnych smakuje podwójnie. Brawo zawodnicy za zimną krew.' : 'Zrobiliśmy swoje. Jesteśmy w kolejnej rundzie i tylko to się liczy.', morale: 0.2 },
    { tone: 'pewny', text: 'Awans był celem i go zrealizowaliśmy. Chcemy zajść jak najdalej.', fans: 1, morale: 0.2 },
    { tone: 'dyplomatyczny', text: `Szacunek dla drużyny ${c.oppName}, postawiła trudne warunki. Cieszy awans.` },
  ];
  if (c.outcome === 'lostFinal') return [
    { tone: 'spokojny', text: `Gratuluję zwycięzcom. Przegraliśmy finał${pens}, ale droga do niego była dużym krokiem dla klubu.`, board: 1 },
    { tone: 'pewny', text: 'Wrócimy do finału i wtedy trofeum będzie nasze.', fans: 1, morale: 0.3 },
    { tone: 'dyplomatyczny', text: 'Nie szukam wymówek. W finale decydują detale i dziś były po stronie rywala.', fans: 1 },
  ];
  if (c.outcome === 'out' || c.outcome === 'pout') return [
    { tone: 'spokojny', text: c.so ? 'Rzuty karne bywają okrutne. Drużyna dała z siebie wszystko.' : 'Gratuluję rywalowi awansu. Przeanalizujemy ten mecz na chłodno.', morale: 0.2 },
    { tone: 'pewny', text: 'Odpadamy, ale ta drużyna jeszcze pokaże swoją wartość.', morale: 0.3 },
    { tone: 'dyplomatyczny', text: 'Biorę odpadnięcie na siebie. Zawiedliśmy kibiców.', fans: 1, morale: 0.3 },
  ];
  // pierwszy mecz dwumeczu
  return [
    { tone: 'spokojny', text: 'To dopiero połowa dwumeczu. Wszystko rozstrzygnie się w rewanżu.', morale: 0.1 },
    { tone: 'pewny', text: c.res === 'P' ? 'Strata jest do odrobienia. W rewanżu zobaczycie inną drużynę.' : 'Mamy dobrą pozycję przed rewanżem i nie zamierzamy jej oddać.', fans: 1, morale: 0.2 },
    { tone: 'dyplomatyczny', text: `Szacunek dla drużyny ${c.oppName}. Rewanż będzie trudny dla obu stron.` },
  ];
}
// Mecz pucharowy rozstrzygnięty albo pierwszy mecz dwumeczu: pytania o wynik meczu zastępują pytania o rozstrzygnięcie
const koCtx = (c) => !!(c.knockout && (c.outcome || c.leg === 1));

const OPENING = {
  id: 'opening', officer: true,
  q: { neu: 'Panie trenerze, prosimy o krótki komentarz do meczu.' },
  a: (c) => (koCtx(c) ? openingKo(c) : c.res === 'W' ? [
    { tone: 'spokojny', text: 'Gratuluję drużynie i dziękuję kibicom. Zrobiliśmy swoje, ale jutro wracamy do pracy.', morale: 0.2 },
    { tone: 'pewny', text: 'Byliśmy lepsi od pierwszej do ostatniej minuty i tak to wyglądało.', fans: 1, morale: 0.2, praise: 'result' }, // dawne media -1 zastępuje PRESS_PRAISE
    { tone: 'dyplomatyczny', text: `Szacunek dla drużyny ${c.oppName}, postawiła trudne warunki. ${isLeagueCtx(c) ? 'Cieszą trzy punkty.' : c.comp === 'friendly' ? 'Cieszy dobry sprawdzian.' : 'Cieszy zwycięstwo.'}` },
  ] : c.res === 'R' ? [
    { tone: 'spokojny', text: isLeagueCtx(c) || c.points ? 'Punkt szanujemy, ale wiemy, że stać nas na więcej.' : 'Remis szanujemy, ale wiemy, że stać nas na więcej.' },
    { tone: 'pewny', text: 'Mieliśmy ten mecz pod kontrolą. Zabrakło kropki nad i.', fans: 1, praise: 'result' },
    { tone: 'dyplomatyczny', text: 'Remis jest sprawiedliwy. Obie drużyny miały swoje momenty.', fans: -1 },
  ] : [
    { tone: 'spokojny', text: 'Gratuluję rywalowi. Przeanalizujemy ten mecz na chłodno.' },
    { tone: 'pewny', text: 'Wynik nie oddaje tego, co działo się na boisku.', morale: 0.3, praise: 'result' }, // dawne media -2 zastępuje PRESS_PRAISE
    { tone: 'dyplomatyczny', text: 'Nie szukam wymówek. Zagraliśmy słabo i biorę to na siebie.', fans: 1, morale: 0.3 },
  ]),
};

// Pomocniki pytań (wszystkie pola z pressCtx / pressCtxPre)
const isLeagueComp = (c) => /^(ekstraklasa|liga)/.test(c?.comp ?? '');
const monthOf = (c) => String(c?.date ?? '').slice(5, 7);
const winlessRun = (c) => { const l = c?.last5 ?? []; let n = 0; for (let i = l.length - 1; i >= 0 && l[i] !== 'W'; i--) n++; return n; };

const BANK = [
  {
    id: 'win-key', w: (c) => (c.res === 'W' && c.margin < 3 ? 4 : 0), by: ['dziennik', 'tygodnik', 'portal'],
    q: { neu: 'Co zadecydowało o zwycięstwie?', agr: 'Wygraliście, ale czy to była gra na miarę ambicji tego klubu?', pos: 'Kolejny dobry występ. Co zadecydowało o zwycięstwie?' },
    a: () => [
      { tone: 'spokojny', text: 'Cała drużyna wykonała plan. To zwycięstwo zespołu, nie jednego zawodnika.', morale: 0.2 },
      { tone: 'pewny', text: 'Taktyka zadziałała dokładnie tak, jak zakładaliśmy w tygodniu.', board: 1, morale: -0.2 },
      { tone: 'humor', text: 'Chyba kawa przed meczem była mocniejsza niż zwykle.' },
    ],
  },
  {
    id: 'win-big', w: (c) => (c.res === 'W' && c.margin >= 3 ? 6 : 0), by: ['portal', 'dziennik', 'lokalne'],
    q: { neu: 'Rozbiliście rywala. Czy to najlepszy mecz pod pana wodzą?', agr: 'Wysoka wygrana, tylko z kim? Czy to coś mówi o sile drużyny?' },
    a: (c) => [
      { tone: 'pewny', text: `Tak. I to dopiero początek. Gramy o ${ambition(c).text}.`, fans: 2, morale: 0.2, promise: 'season', h: { agr: '{coach} już mówi o: {ambition}', neu: '{coach}: „Gramy o {ambition}”' } },
      { tone: 'spokojny', text: 'Cieszymy się dziś wieczorem, a jutro wracamy do pracy.', board: 1 },
      { tone: 'humor', text: 'Nie mówcie tego głośno, bo zawodnicy zażądają podwyżek.' },
    ],
  },
  {
    id: 'win-lucky', w: (c) => (c.res === 'W' && c.xgFor < c.xgAgainst - 0.6 ? 5 : 0), by: ['tabloid', 'kanal', 'dziennik'],
    q: { neu: 'Rywal miał więcej sytuacji. Czy to zwycięstwo było szczęśliwe?', agr: 'Czy nie wstyd wygrać w takim stylu?', pos: 'Nie zawsze pięknie, ale skutecznie. Tak wygrywają mistrzowie?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Szczęściu trzeba pomóc. Punkty zostają u nas.' },
      { tone: 'konfrontacyjny', text: 'Tabela nie pyta o styl. Następne pytanie.', fans: 1, h: { agr: '{coach} zirytowany pytaniem o styl' } },
      { tone: 'dyplomatyczny', text: 'Mamy nad czym pracować i wiem o tym najlepiej.', board: 1 },
    ],
  },
  {
    id: 'draw', w: (c) => (c.res === 'R' ? 4 : 0), by: ['dziennik', 'lokalne', 'portal'],
    q: { neu: 'Remis to dobry czy zły wynik?', agr: 'Kolejne punkty uciekają. Kibice mają prawo być zaniepokojeni?', pos: 'Punkt w trudnym meczu. Jest pan zadowolony?' },
    a: () => [
      { tone: 'spokojny', text: 'Szanujemy ten punkt. W lidze każdy się liczy.', fans: -1 },
      { tone: 'pewny', text: 'Chcieliśmy więcej. Nie jestem zadowolony i drużyna też nie.', fans: 1, morale: -0.1 },
      { tone: 'humor', text: 'Remis to jak kawa bez cukru. Da się wypić, ale bez przyjemności.' },
    ],
  },
  {
    id: 'loss-why', w: (c) => (c.res === 'P' && c.margin > -3 ? 4 : 0), by: ['dziennik', 'portal', 'kanal'],
    q: { neu: 'Dlaczego drużyna przegrała?', agr: 'Czy ta drużyna ma w ogóle pomysł na grę?', pos: 'Mimo porażki gra momentami wyglądała dobrze. Czego zabrakło?' },
    a: () => [
      { tone: 'spokojny', text: 'Zabrakło skuteczności. Pracujemy dalej, nie panikujemy.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Zawiedliśmy wszyscy, zaczynając ode mnie.', fans: 2, morale: 0.4 },
      { tone: 'konfrontacyjny', text: 'Niektórzy zawodnicy nie dali dziś z siebie wszystkiego.', media: 2, morale: -0.8, follow: 'who-blame', h: { agr: '{coach} grzmi: nie wszyscy dali z siebie wszystko', neu: '{coach}: „Niektórzy nie dali z siebie wszystkiego”' } },
    ],
  },
  {
    id: 'ko-trophy', w: (c) => (c.outcome === 'trophy' ? 10 : 0), by: ['dziennik', 'lokalne', 'portal', 'klubowa'],
    q: (c) => (c.so ? { neu: 'Trofeum po serii rzutów karnych. Co pan czuł przy decydującym strzale?', pos: 'Rzuty karne, nerwy i trofeum. To najpiękniejszy wieczór w pana karierze?', agr: 'Trofeum wygrane dopiero w serii jedenastek. Czy gra w regulaminowym czasie pana zadowoliła?' }
      : { neu: 'Trofeum jest wasze: {title}. Co znaczy dla pana ten sukces?', pos: 'Trofeum! Jak będziecie świętować?', agr: 'Trofeum zdobyte. To początek czegoś większego czy szczyt możliwości tej drużyny?' }),
    a: (c) => [
      { tone: 'spokojny', text: c.so ? 'Karne trenowaliśmy cały tydzień. Zawodnicy wytrzymali presję i to trofeum należy do nich.' : 'To trofeum należy do zawodników i kibiców. Zasłużyli na nie.', morale: 0.3, fans: 1 },
      { tone: 'pewny', text: 'To dopiero pierwsze trofeum. Ta drużyna chce więcej.', fans: 3, morale: 0.2, h: { neu: '{coach}: „To dopiero pierwsze trofeum”', pos: '{coach}: „To dopiero pierwsze trofeum”', agr: '{coach} zapowiada kolejne trofea' } },
      { tone: 'humor', text: c.so ? 'Przy ostatnim strzale nie patrzyłem. Kibice powiedzieli mi, że wygraliśmy.' : 'Dziś pozwolę zawodnikom na wszystko. No, prawie na wszystko.', media: 1 },
    ],
  },
  {
    id: 'ko-final-lost', w: (c) => (c.outcome === 'lostFinal' ? 10 : 0), by: ['dziennik', 'tabloid', 'lokalne'],
    q: (c) => (c.so ? { neu: 'Finał przegrany dopiero w rzutach karnych. Jak to przeżyć?', agr: 'Seria karnych nie dla was. Czy drużyna była na nią przygotowana?' }
      : { neu: 'Przegrany finał. Czego zabrakło?', agr: 'Wielki mecz i wielkie rozczarowanie. Drużyna nie udźwignęła finału?', pos: 'Mimo porażki droga do finału była piękna. Co z niej zostanie?' }),
    sensitive: true,
    a: (c) => [
      { tone: 'spokojny', text: 'Gratuluję zwycięzcom. Dojście do finału to duży krok dla tego klubu.', board: 1 },
      { tone: 'pewny', text: 'Wrócimy do finału i wtedy trofeum będzie nasze.', fans: 2, morale: 0.3, h: { neu: '{coach}: „Wrócimy do finału”', agr: '{coach} obiecuje rewanż w finale' } },
      c.so ? { tone: 'dyplomatyczny', text: 'Seria karnych to loteria nerwów. Nie będę z nikogo robił winnego.', morale: 0.3 }
        : { tone: 'konfrontacyjny', text: 'Zabrakło zimnej krwi w kluczowych momentach. Porozmawiamy o tym w szatni.', media: 2, morale: -0.3, h: { agr: '{coach} rozczarowany drużyną po finale', neu: '{coach}: „Zabrakło zimnej krwi”' } },
    ],
  },
  {
    id: 'ko-shootout', w: (c) => (c.so && !c.final ? 9 : 0), by: ['kanal', 'portal', 'tabloid'],
    q: (c) => (c.so === 'W' ? { neu: 'Awans po rzutach karnych. Trenowaliście jedenastki przed meczem?', pos: 'Zimna krew w serii rzutów karnych. Kto był dziś bohaterem?', agr: 'Awans, ale dopiero po rzutach karnych. Czy to nie za mało jak na ambicje tego klubu?' }
      : { neu: 'Odpadacie po rzutach karnych. Loteria czy zabrakło przygotowania?', agr: 'Odpadnięcie po rzutach karnych. Kto zawiódł w serii?', pos: 'Odpadnięcie po rzutach karnych boli. Jak podnieść drużynę?' }),
    sensitive: true,
    a: (c) => (c.so === 'W' ? [
      { tone: 'spokojny', text: 'Trenowaliśmy karne cały tydzień. Zawodnicy wytrzymali presję.', morale: 0.3 },
      { tone: 'pewny', text: 'Wiedziałem, że w serii mamy przewagę. Ufam swoim strzelcom.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Przy rzutach karnych postarzałem się o pięć lat.', media: 1 },
    ] : [
      { tone: 'spokojny', text: 'Rzuty karne bywają okrutne. Drużyna dała z siebie wszystko.', morale: 0.3 },
      { tone: 'dyplomatyczny', text: 'Biorę to na siebie. To ja ustalałem kolejność strzelców.', fans: 1, morale: 0.3 },
      { tone: 'konfrontacyjny', text: 'Niektórzy nie wytrzymali presji przy jedenastce.', media: 3, morale: -0.5, h: { agr: '{coach} wini strzelców po serii karnych', neu: '{coach}: „Niektórzy nie wytrzymali presji”' } },
    ]),
  },
  {
    id: 'ko-adv', w: (c) => ((c.outcome === 'adv' || c.outcome === 'padv') && !c.so ? 8 : 0), by: ['dziennik', 'portal', 'lokalne'],
    q: (c) => (c.outcome === 'padv' ? { neu: 'Jesteście w finale baraży. Jak przygotować drużynę na mecz o awans?' }
      : { neu: 'Awans do kolejnej rundy. Na kogo chciałby pan trafić?', pos: 'Pewny awans. Jak daleko może zajść ta drużyna?', agr: 'Awans jest, ale czy gra przekonała?' }),
    a: (c) => [
      { tone: 'spokojny', text: c.outcome === 'padv' ? 'Odpoczynek, analiza i pełna koncentracja. Został jeden mecz.' : 'Cieszy awans. Każdego rywala przyjmiemy z szacunkiem.', morale: 0.1 },
      { tone: 'pewny', text: 'Nikogo się nie boimy. Chcemy zajść jak najdalej.', fans: 2, morale: 0.2, h: { neu: '{coach}: „Chcemy zajść jak najdalej”' } },
      { tone: 'humor', text: 'Najchętniej na drużynę, która nie ma napastników.' },
    ],
  },
  {
    id: 'ko-out', w: (c) => ((c.outcome === 'out' || c.outcome === 'pout') && !c.so ? 8 : 0), by: ['dziennik', 'tabloid', 'kanal'],
    q: (c) => (c.outcome === 'pout' ? { neu: 'Baraże przegrane. Co dalej z drużyną?', agr: 'Awans był na wyciągnięcie ręki. Kto za to odpowiada?' }
      : { neu: 'Odpadacie z rozgrywek: {title}. Co poszło nie tak?', agr: 'Kolejne rozczarowanie w pucharach. Kto za to odpowiada?', pos: 'Odpadnięcie boli. Co drużyna wyniesie z tego meczu?' }),
    sensitive: true,
    a: (c) => [
      { tone: 'dyplomatyczny', text: 'Biorę to na siebie. Zawiedliśmy kibiców.', fans: 2, morale: 0.3 },
      { tone: 'spokojny', text: c.outcome === 'pout' ? 'Wyciągniemy wnioski i za rok spróbujemy znowu.' : 'Teraz pełne skupienie na lidze.', board: 1 },
      { tone: 'konfrontacyjny', text: 'Rywal był lepszy, ale nie wszyscy zagrali na swoim poziomie.', media: 2, morale: -0.5, h: { agr: '{coach} krytykuje zawodników po odpadnięciu', neu: '{coach}: „Nie wszyscy zagrali na swoim poziomie”' } },
    ],
  },
  {
    id: 'ko-promoted', w: (c) => (c.outcome === 'promoted' ? 10 : 0), by: ['lokalne', 'dziennik', 'klubowa'],
    q: { neu: 'Awans do wyższej ligi! Co pan czuje?', pos: 'Miasto świętuje awans. Co pan powie kibicom?', agr: 'Awans jest, ale czy ta kadra wytrzyma wyższą ligę?' },
    a: () => [
      { tone: 'spokojny', text: 'Ogromną radość i wdzięczność dla zawodników. To ich sukces.', morale: 0.3, fans: 1 },
      { tone: 'pewny', text: 'W wyższej lidze też będziemy groźni. Zobaczycie.', fans: 2, morale: 0.2, h: { neu: '{coach}: „W wyższej lidze też będziemy groźni”' } },
      { tone: 'dyplomatyczny', text: 'Teraz czas na rozmowy z zarządem o wzmocnieniach.', board: 1 },
    ],
  },
  {
    id: 'ko-leg1', w: (c) => (c.knockout && c.leg === 1 ? 8 : 0), by: ['dziennik', 'portal', 'tygodnik'],
    q: (c) => (c.res === 'W' ? { neu: 'Zaliczka przed rewanżem. Czy to wystarczy?', agr: 'Zaliczka jest, ale czy nie za mała?' }
      : c.res === 'R' ? { neu: 'Remis w pierwszym meczu. Kto jest faworytem rewanżu?' }
        : { neu: 'Strata przed rewanżem. Wierzy pan w odrobienie strat?', agr: 'Czy po takim wyniku rewanż to tylko formalność?' }),
    a: (c) => [
      { tone: 'spokojny', text: 'To dopiero połowa dwumeczu. Wszystko rozstrzygnie się w rewanżu.', morale: 0.1 },
      { tone: 'pewny', text: c.res === 'P' ? 'Odrobimy straty. W rewanżu zobaczycie inną drużynę.' : 'W rewanżu przypieczętujemy awans.', fans: 1, morale: 0.2, promise: 'winNext', h: { neu: '{coach} zapowiada awans w rewanżu', agr: '{coach} obiecuje awans. Trzymamy za słowo' } },
      { tone: 'humor', text: 'Do przerwy jest remis. Mówię o dwumeczu.' },
    ],
  },
  {
    id: 'who-blame', follow: true, by: [],
    q: { neu: 'Kogo konkretnie ma pan na myśli?' },
    a: (c) => [
      ...(c.worst ? [{ tone: 'konfrontacyjny', text: `${c.worst.name} wie, o kogo chodzi.`, media: 4, fans: 1, morale: -0.3, player: { who: 'worst', d: -1.5 }, h: { agr: '{coach} wskazał winnego: {worst}', neu: '{coach} krytykuje publicznie: {worst}', pos: '{coach} nie oszczędza: {worst}' } }] : []),
      { tone: 'dyplomatyczny', text: 'To zostanie w szatni.', media: -1, morale: 0.4 },
      { tone: 'spokojny', text: 'Nie wskazuję nazwisk. Odpowiadamy jako zespół.', morale: 0.5 },
    ],
  },
  {
    id: 'loss-heavy', w: (c) => (c.res === 'P' && c.margin <= -3 ? 8 : 0), by: ['tabloid', 'kanal', 'lokalne'],
    q: { neu: 'Taka porażka boli. Co powie pan kibicom?', agr: 'Drużyna {opp} ośmieszyła pana zespół. Czy przeprasza pan kibiców?', pos: 'Trudny wieczór. Jak podnieść drużynę po takim meczu?' },
    a: () => [
      { tone: 'spokojny', text: 'Przepraszam kibiców. To było poniżej naszego poziomu.', fans: 3, board: 1, morale: 0.2 },
      { tone: 'pewny', text: 'Jeden mecz nie przekreśla tego zespołu. Wrócimy silniejsi.', fans: -1, morale: 0.5 },
      { tone: 'konfrontacyjny', text: 'Nie będę się nikomu tłumaczył po jednym meczu.', fans: -2, h: { agr: '{coach} nie przeprasza. Kibice wściekli', neu: '{coach}: „Nie będę się tłumaczył”' } },
    ],
  },
  {
    id: 'loss-unlucky', w: (c) => (c.res === 'P' && c.xgFor >= c.xgAgainst + 0.7 ? 4 : 0), by: ['dziennik', 'tygodnik', 'lokalne'],
    q: { neu: 'Stworzyliście więcej sytuacji. To był pech?', agr: 'Znowu dużo sytuacji i zero punktów. To już nie pech, tylko problem?' },
    a: () => [
      { tone: 'spokojny', text: 'Tak wygląda piłka. Jeśli będziemy tak grać, punkty przyjdą.', morale: 0.3 },
      { tone: 'pewny', text: 'Byliśmy lepsi. Zawodnicy zasłużyli dziś na więcej.', morale: 0.4, fans: 1, praise: 'result' },
      { tone: 'humor', text: 'Poproszę bramkarza rywala o numer do jego trenera.' },
    ],
  },
  {
    id: 'streak-loss', w: (c) => (c.lossStreak >= 3 ? 7 : 0), by: ['tabloid', 'dziennik', 'kanal'],
    q: { neu: 'To już {lossStreak}. porażka z rzędu. Jak przerwać tę serię?', agr: 'To już {lossStreak}. porażka z rzędu. Czy szatnia jeszcze pana słucha?' },
    sensitive: true,
    a: () => [
      { tone: 'pewny', text: 'Ta drużyna się podniesie. Ręczę za nią.', morale: 0.5 },
      { tone: 'spokojny', text: 'Ciężką pracą na treningach. Nie ma innej drogi.' },
      { tone: 'konfrontacyjny', text: 'Potrzebujemy wzmocnień. Mówię to od dawna.', board: -2, morale: -0.4, h: { agr: '{coach} uderza w zarząd: potrzebujemy wzmocnień', neu: '{coach} domaga się wzmocnień' } },
    ],
  },
  {
    id: 'streak-win', w: (c) => (c.winStreak >= 3 ? 5 : 0), by: ['portal', 'dziennik', 'lokalne', 'klubowa'],
    q: { neu: '{winStreak} zwycięstw z rzędu. Gdzie jest sufit tej drużyny?', agr: '{winStreak} zwycięstw z rzędu. Nie boi się pan, że drużyna odleci?' },
    a: (c) => [
      { tone: 'pewny', text: `Gramy o ${ambition(c).text}. Nie będę udawał, że jest inaczej.`, fans: 3, board: 1, promise: 'season', h: { neu: '{coach}: „Gramy o {ambition}”', agr: '{coach} zapowiada {ambition}. Odważnie' } },
      { tone: 'spokojny', text: 'Nie patrzę na serie. Myślę tylko o kolejnym meczu.', morale: 0.2 },
      { tone: 'humor', text: 'Sufit? Na razie nie widzę nawet żyrandola.' },
    ],
  },
  {
    id: 'derby', w: (c) => (c.derby ? 8 : 0), by: ['lokalne', 'tabloid', 'portal'],
    q: (c) => (c.res === 'W' ? { neu: 'Co dla pana znaczy wygranie derbów?', pos: 'Miasto świętuje. Co pan powie kibicom po derbach?' }
      : c.res === 'P' ? { neu: 'Przegrane derby. Jak spojrzy pan kibicom w oczy?', agr: 'Przegrane derby. Czy po takim meczu można jeszcze wyjść na miasto?' }
        : { neu: 'Remis w derbach: niedosyt czy ulga?' }),
    a: (c) => (c.res === 'W' ? [
      { tone: 'pewny', text: 'Miasto ma jednego gospodarza.', fans: 4, board: -1, morale: 0.3, h: { neu: '{coach}: „Miasto ma jednego gospodarza”', agr: '{coach} prowokuje rywala zza miedzy' } },
      { tone: 'spokojny', text: 'To mecz dla kibiców. Zostawiliśmy na boisku wszystko.', fans: 2 },
      { tone: 'dyplomatyczny', text: isLeagueCtx(c) ? 'To tylko trzy punkty, jak w każdym meczu.' : 'To tylko jeden mecz, jak każdy inny.', fans: -3 },
    ] : [
      { tone: 'spokojny', text: 'Przepraszamy kibiców. Wiemy, ile znaczą derby.', fans: 2 },
      { tone: 'pewny', text: 'Rewanż będzie nasz. Mówię to kibicom wprost.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Derby to nie wszystko. Sezon trwa.', fans: -3 },
    ]),
  },
  {
    id: 'referee', w: (c) => (c.controversy ? (c.againstUs ? 6 : 3) : 0), by: ['kanal', 'portal', 'tabloid'],
    q: { neu: 'Jak ocenia pan pracę sędziego {ref}?', agr: 'Czy sędzia {ref} skrzywdził dziś pana drużynę?', pos: 'Sędziowie mieli dziś dużo pracy. Jak ocenia pan ich decyzje?' },
    sensitive: true,
    a: (c) => [
      { tone: 'dyplomatyczny', text: 'Nie komentuję pracy sędziów.' },
      ...(c.res !== 'W' ? [{ tone: 'konfrontacyjny', text: c.outcome ? (c.final ? 'Te decyzje kosztowały nas trofeum.' : 'Te decyzje kosztowały nas awans.') : isLeagueCtx(c) || c.points ? 'Te decyzje kosztowały nas punkty.' : 'Te decyzje kosztowały nas zwycięstwo.', fans: 3, board: -1, morale: 0.3, ref: 1, follow: 'ref-bias', h: { agr: '{coach} atakuje sędziego!', neu: '{coach}: „Decyzje sędziego kosztowały nas punkty”', pos: '{coach} rozczarowany sędziowaniem' } }]
        : [{ tone: 'konfrontacyjny', text: 'Wygraliśmy mimo sędziego. To mówi wszystko.', fans: 2, board: -1, ref: 1, h: { agr: '{coach} drwi z sędziego', neu: '{coach}: „Wygraliśmy mimo sędziego”' } }]),
      { tone: 'humor', text: 'Może sędzia też miał dziś słabszy dzień. Jak my wszyscy.' },
    ],
  },
  {
    id: 'ref-bias', follow: true, by: [],
    q: { neu: 'Czyli uważa pan, że sędzia był stronniczy?' },
    a: () => [
      { tone: 'dyplomatyczny', text: 'Tego nie powiedziałem. Mówię o konkretnych decyzjach.', media: 1, board: 1, ref: -0.5 },
      { tone: 'konfrontacyjny', text: 'Niech każdy obejrzy powtórki i oceni sam.', fans: 2, board: -1, ref: 1, h: { agr: '{coach} nie odpuszcza sędziemu. Będzie kara?', neu: '{coach}: „Niech każdy obejrzy powtórki”' } },
      { tone: 'bezkomentarza', text: 'Powiedziałem, co miałem do powiedzenia.', media: 1 },
    ],
  },
  {
    id: 'red', w: (c) => (c.redUser ? 6 : 0), by: ['tabloid', 'dziennik', 'kanal'],
    q: { neu: '{red} osłabił drużynę czerwoną kartką. Rozmawiał pan z nim?', agr: '{red} zawalił mecz czerwoną kartką. Będą konsekwencje?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'To się zdarza. Stoimy za nim, jest częścią zespołu.', morale: 0.2, player: { who: 'redUser', d: 0.6 } },
      { tone: 'konfrontacyjny', text: 'Zachował się nieodpowiedzialnie. Wyciągnę konsekwencje.', board: 2, fans: 1, media: 4, player: { who: 'redUser', d: -1.5 }, h: { agr: '{coach} zapowiada kary dla: {red}', neu: '{coach} krytykuje zachowanie: {red}' } },
      { tone: 'dyplomatyczny', text: 'Porozmawiamy w cztery oczy. To sprawa wewnętrzna.', media: -1, player: { who: 'redUser', d: 0.2 } },
    ],
  },
  {
    id: 'star', w: (c) => (c.star ? 3 : 0), by: ['lokalne', 'dziennik', 'klubowa', 'tygodnik'],
    q: { neu: 'Jak ocenia pan występ, jaki dał dziś {star}?', pos: '{star} był dziś najlepszy na boisku. To materiał na reprezentację?', agr: '{star} ciągnął grę sam. Gdzie byli pozostali?' },
    a: () => [
      { tone: 'pewny', text: 'Wybitny mecz. Selekcjoner powinien to oglądać.', fans: 1, player: { who: 'star', d: 1 }, h: { neu: '{coach}: „{star} zasłużył na kadrę”', pos: '{coach}: „{star} zasłużył na kadrę”' } },
      { tone: 'dyplomatyczny', text: 'Dobry mecz, ale nie wyróżniam pojedynczych zawodników.', morale: 0.2 },
      { tone: 'spokojny', text: 'Może grać jeszcze lepiej i dobrze o tym wie.', player: { who: 'star', d: -0.4 } },
    ],
  },
  {
    id: 'rumour', w: (c) => (c.rumour && c.rumourRoll ? 3 : 0), by: ['kanal', 'portal', 'tabloid'],
    q: { neu: 'Mówi się o zainteresowaniu, jakim kluby z zagranicy darzą zawodnika {rumour}. Odejdzie zimą?' },
    sensitive: true,
    a: () => [
      { tone: 'pewny', text: 'Nie jest na sprzedaż. Koniec tematu.', fans: 2, board: -1, player: { who: 'rumour', d: 0.4 }, h: { neu: '{coach}: „{rumour} nie jest na sprzedaż”', agr: '{coach} zamyka temat transferu, ale na jak długo?' } },
      { tone: 'dyplomatyczny', text: 'Każdy zawodnik ma swoją cenę. Decyzja należy do zarządu.', board: 1, fans: -1, player: { who: 'rumour', d: -0.8 } },
      { tone: 'humor', text: 'Jeśli ktoś zapłaci sto milionów, sam go zawiozę na lotnisko.', player: { who: 'rumour', d: -0.3 } },
    ],
  },
  {
    id: 'injury', w: (c) => (c.injured ? 3 : 0), by: ['lokalne', 'portal', 'klubowa'],
    q: { neu: '{inj} zszedł z urazem. Wiadomo już coś więcej?' },
    a: () => [
      { tone: 'spokojny', text: 'Czekamy na badania. Nie chcę spekulować.' },
      { tone: 'pewny', text: 'To twardy zawodnik. Szybko wróci.', player: { who: 'injured', d: 0.4 } },
      { tone: 'dyplomatyczny', text: 'Mamy szeroką kadrę. Ktoś go zastąpi.', board: 1, player: { who: 'injured', d: -0.4 } },
    ],
  },
  {
    id: 'job', w: (c) => ((c.boardTrust ?? 60) < 40 && c.res !== 'W' ? 7 : (c.boardTrust ?? 60) < 30 ? 4 : 0), by: ['tabloid', 'kanal', 'dziennik'],
    q: { neu: 'Czy pana posada jest zagrożona?', agr: 'Czy to pana ostatnie dni w tym klubie?', pos: 'Zarząd mówi o spokoju wokół drużyny. Czuje pan zaufanie?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Biorę pełną odpowiedzialność i wierzę w ten zespół.', board: 1, morale: 0.3 },
      { tone: 'pewny', text: 'W następnym meczu wygramy. Zobaczycie.', fans: 1, morale: 0.3, promise: 'winNext', h: { neu: '{coach} obiecuje zwycięstwo w kolejnym meczu', agr: '{coach} gra va banque: „Wygramy następny mecz”' } },
      { tone: 'konfrontacyjny', text: 'Nie przyszedłem tu rozmawiać o swojej posadzie.', h: { agr: '{coach} ucina pytanie o posadę' } },
    ],
  },
  {
    id: 'board-goal', w: (c) => (c.goalText && c.position && (c.roundsPlayed ?? 0) >= 6 && c.position > (c.goalTarget ?? 99) ? 4 : 0), by: ['dziennik', 'tygodnik', 'tabloid'],
    q: { neu: 'Celem jest {goal}. Jesteście na {pos}. miejscu. Czy ten cel jest nadal realny?', agr: 'Celem jest {goal}, a jesteście na {pos}. miejscu. Kto tu się pomylił: pan czy zarząd?' },
    a: () => [
      { tone: 'pewny', text: 'Cel jest realny i go zrealizujemy.', fans: 1, promise: 'goal', h: { neu: '{coach}: „Zrealizujemy cel”' } },
      { tone: 'dyplomatyczny', text: 'Cele są ambitne, ale mamy pełne porozumienie z zarządem.', board: 1 },
      { tone: 'konfrontacyjny', text: 'Cele zarządu są oderwane od rzeczywistości.', board: -3, fans: 1, h: { agr: '{coach} kontra zarząd! Mocne słowa o celach', neu: '{coach} podważa cele zarządu' } },
    ],
  },
  {
    id: 'fans', w: (c) => ((c.fansMood ?? 55) < 32 ? 5 : 0), by: ['lokalne', 'tabloid'],
    q: { neu: 'Kibice wywiesili transparent przeciwko panu. Co pan na to?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Rozumiem ich frustrację. Odpowiemy na boisku.', fans: 2 },
      { tone: 'dyplomatyczny', text: 'Zapraszam przedstawicieli kibiców na rozmowę.', fans: 3, board: 1 },
      { tone: 'konfrontacyjny', text: 'Kibice mają prawo do opinii, a ja mam swoją pracę.', fans: -3, h: { agr: '{coach} odpowiada kibicom. Będzie wojna?' } },
    ],
  },
  {
    id: 'table-top', w: (c) => (c.position && c.position <= 3 && (c.roundsPlayed ?? 0) >= 8 && !c.promises?.some((p) => p.kind === 'season') ? 3 : 0), by: ['dziennik', 'portal', 'lokalne'],
    q: { neu: 'Jesteście na podium. Czas mówić o: {ambition}?', agr: 'Podium, ale czy ta drużyna wytrzyma presję do końca sezonu?' },
    a: (c) => [
      { tone: 'pewny', text: `Tak. Gramy o ${ambition(c).text}.`, fans: 2, promise: 'season', h: { neu: '{coach}: „Gramy o {ambition}”', agr: '{coach} rzuca wyzwanie: {ambition}' } },
      { tone: 'spokojny', text: 'Za wcześnie. Tabelę ocenimy w maju.', board: 1 },
      { tone: 'humor', text: 'Proszę zapytać mnie w maju. Albo jeszcze lepiej, w czerwcu.' },
    ],
  },
  {
    id: 'table-bottom', w: (c) => (c.position && c.relegationFrom && c.position >= c.relegationFrom && (c.roundsPlayed ?? 0) >= 6 ? 5 : 0), by: ['tabloid', 'dziennik', 'lokalne'],
    q: { neu: 'Jesteście w strefie spadkowej. Czy ta drużyna się utrzyma?', agr: 'Strefa spadkowa. Czy pan w ogóle wierzy w utrzymanie?' },
    a: () => [
      { tone: 'pewny', text: 'Utrzymamy się. Nie mam co do tego wątpliwości.', morale: 0.3, promise: 'goal' },
      { tone: 'spokojny', text: 'Mecz po meczu. Panika nikomu nie pomoże.', morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Z tą kadrą trudno o cuda.', morale: -0.6, board: -2, h: { agr: '{coach}: „Z tą kadrą trudno o cuda”', neu: '{coach} narzeka na kadrę' } },
    ],
  },
  {
    id: 'promise-broken', w: (c) => (c.promises?.some((p) => p.kind === 'winNext') && c.res !== 'W' ? 30 : 0), by: ['tabloid', 'dziennik', 'kanal'],
    q: { neu: 'Na poprzedniej konferencji obiecał pan zwycięstwo. Co się stało?', agr: 'Obiecał pan zwycięstwo i słowa nie dotrzymał. Jak kibice mają panu teraz wierzyć?' },
    a: () => [
      { tone: 'spokojny', text: 'Pomyliłem się. Biorę to na siebie.', fans: 1, media: 1 },
      { tone: 'konfrontacyjny', text: 'Obiecałem walkę i walka była.', fans: -1, h: { agr: '{coach} wykręca się od obietnicy', neu: '{coach}: „Obiecałem walkę”' } },
      { tone: 'humor', text: 'Następnym razem nie będę niczego obiecywał.', fans: -1 },
    ],
  },
  {
    id: 'promise-kept', w: (c) => (c.promises?.some((p) => p.kind === 'winNext') && c.res === 'W' ? 9 : 0), by: ['portal', 'lokalne', 'klubowa'],
    q: { neu: 'Obiecał pan zwycięstwo i słowa dotrzymał. To była ryzykowna deklaracja?' },
    a: () => [
      { tone: 'pewny', text: 'Znam tę drużynę. Wiedziałem, na co ją stać.', fans: 2, morale: 0.3, h: { neu: '{coach} dotrzymał słowa', pos: '{coach} dotrzymał słowa' } },
      { tone: 'humor', text: 'Gdybyśmy przegrali, nie byłoby mnie tu tak szybko.' },
      { tone: 'spokojny', text: 'To zasługa zawodników. Ja tylko powiedziałem to głośno.', morale: 0.4 },
    ],
  },
  {
    id: 'promise-season', w: (c) => (seasonPromiseBroken(c) ? 8 : 0), by: ['tabloid', 'dziennik', 'tygodnik'],
    q: { neu: 'Mówił pan, że celem jest {promise}. Dziś jesteście na {pos}. miejscu. Podtrzymuje pan te słowa?', agr: 'Gdzie jest {promise}, które pan zapowiadał? {pos}. miejsce to kpina?' },
    a: () => [
      { tone: 'pewny', text: 'Tak. Sezon jest długi.', fans: 1, media: -1 },
      { tone: 'dyplomatyczny', text: 'Najważniejsze, żeby drużyna się rozwijała. Tabela przyjdzie.', fans: -2, media: 1, drop: 'season' },
      { tone: 'konfrontacyjny', text: 'Nie łapcie mnie za słówka.', h: { agr: '{coach}: „Nie łapcie mnie za słówka”' } },
    ],
  },
  {
    id: 'skipped', w: (c) => (c.lastMode === 'skipped' || c.lastMode === 'walkout' ? 24 : 0), by: ['tabloid', 'kanal', 'dziennik'],
    q: (c) => (c.lastMode === 'walkout' ? { neu: 'Ostatnio wyszedł pan z konferencji przed czasem. Dziś zostanie pan do końca?' }
      : { neu: 'Ostatnio nie przyszedł pan na konferencję. Unika pan trudnych pytań?' }),
    a: () => [
      { tone: 'spokojny', text: 'Dziś jestem i odpowiadam na wszystko.', media: 2 },
      { tone: 'konfrontacyjny', text: 'Przychodzę wtedy, kiedy uważam to za stosowne.', h: { agr: '{coach}: „Przychodzę, kiedy uważam to za stosowne”' } },
      { tone: 'humor', text: 'Tęskniliście?', media: 1 },
    ],
  },
  {
    id: 'fans-thanks', w: (c) => (c.climate === 'pozytywna' && c.res !== 'P' ? 4 : 0), by: ['klubowa'],
    q: { neu: 'Co chce pan przekazać kibicom, którzy dziś przyszli na stadion?' },
    a: () => [
      { tone: 'spokojny', text: 'Dziękuję za doping. Czuliśmy was przez cały mecz.', fans: 2 },
      { tone: 'pewny', text: 'Do zobaczenia za tydzień. Będzie jeszcze lepiej.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Niech oszczędzają gardła. Przydadzą się w następnym meczu.', fans: 1 },
    ],
  },
  {
    id: 'opp', w: () => 2, by: ['tygodnik', 'dziennik', 'portal'],
    q: { neu: 'Co zaskoczyło pana w grze drużyny {opp}?', agr: 'Drużyna {opp} wyglądała na lepiej przygotowaną. Czego zabrakło w analizie?' },
    a: () => [
      { tone: 'spokojny', text: 'Wiedzieliśmy, czego się spodziewać. Analiza była dokładna.' },
      { tone: 'dyplomatyczny', text: 'To dobrze poukładana drużyna. Należą się jej słowa uznania.', fans: -1 },
      { tone: 'humor', text: 'Zaskoczyło mnie, ile biegali. Zapytam, co jedzą na śniadanie.' },
    ],
  },
  {
    id: 'lineup', w: () => 2, by: ['kanal', 'portal', 'lokalne'],
    q: { neu: 'Skąd takie decyzje personalne w wyjściowym składzie?', agr: 'Kibice nie rozumieją pana decyzji personalnych. Wytłumaczy je pan?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Skład wybieram na podstawie treningów. Każdy dostaje swoją szansę.', morale: 0.1 },
      { tone: 'pewny', text: 'Za skład odpowiadam ja i biorę to na siebie.', morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Skład ustalam ja, a nie komentarze w internecie.', fans: -2, h: { agr: '{coach} do kibiców: skład ustalam ja', neu: '{coach}: „Skład ustalam ja”' } },
    ],
  },
  {
    id: 'form', w: () => 2, by: ['tygodnik', 'dziennik', 'lokalne'],
    q: { neu: 'Jak ocenia pan formę drużyny w ostatnich tygodniach?', agr: 'Forma drużyny budzi niepokój. Co nie działa?', pos: 'Drużyna jest w dobrej formie. Co jest jej największą siłą?' },
    a: () => [
      { tone: 'spokojny', text: 'Idziemy krok po kroku. Widzę postęp na treningach.', morale: 0.1, praise: 'process' },
      { tone: 'pewny', text: 'Ta drużyna dopiero się rozkręca.', fans: 1, morale: 0.2, praise: 'result' },
      { tone: 'dyplomatyczny', text: 'Są lepsze i gorsze momenty. Pracujemy nad stabilnością.' },
    ],
  },
  {
    id: 'next', w: () => 1, by: ['tygodnik', 'dziennik', 'lokalne', 'portal'],
    q: { neu: 'Czego spodziewa się pan w kolejnym meczu?', agr: 'Kolejny mecz to już mecz o wszystko?' },
    a: () => [
      { tone: 'pewny', text: 'Wygramy. Mówię to wprost.', fans: 1, morale: 0.2, promise: 'winNext', h: { neu: '{coach} zapowiada zwycięstwo w kolejnym meczu', agr: '{coach} obiecuje wygraną. Trzymamy za słowo' } },
      { tone: 'spokojny', text: 'Najpierw odpoczynek, potem analiza rywala.', morale: 0.1 },
      { tone: 'humor', text: 'Spodziewam się, że znowu się tu spotkamy.' },
    ],
  },
  // ---- Dec 16, 2026: rozszerzenie banku (70 pomeczowych)
  // ---------- taktyka
  {
    id: 'post-press-high', w: (c) => (c.res !== 'P' ? 1 : 0.5), by: ['tygodnik', 'dziennik', 'kanal'],
    q: { neu: 'Jak ocenia pan dzisiejszy pressing drużyny?', agr: 'Wysoki pressing kosztuje mnóstwo sił. Nie boi się pan, że drużyna będzie gasła w końcówkach?', pos: 'Pressing robił dziś wrażenie. Skąd w drużynie tyle intensywności?' },
    a: () => [
      { tone: 'spokojny', text: 'Pracujemy nad nim od tygodni. Zawodnicy wiedzą, kiedy ruszyć do przodu, a kiedy się cofnąć.', morale: 0.2 },
      { tone: 'pewny', text: 'Chcę, żeby rywal bał się każdej straty piłki. Tak będziemy grać dalej.', fans: 1 },
      { tone: 'humor', text: 'Powiem tak: nasz fizjoterapeuta ma dziś więcej pracy niż ja.' },
    ],
  },
  {
    id: 'post-low-block', w: (c) => (c.res !== 'W' && c.xgAgainst > c.xgFor + 0.5 ? 2 : 0), by: ['kanal', 'tabloid', 'portal'],
    q: { neu: 'Przez długie fragmenty broniliście się nisko. To był plan czy konieczność?', agr: 'Cofnięcie się pod własne pole karne to brak odwagi?', pos: 'Obrona była dobrze zorganizowana. Jak długo nad tym pracowaliście?' },
    a: () => [
      { tone: 'spokojny', text: 'Rywal miał piłkę, my mieliśmy plan. Czasem trzeba umieć cierpieć.', morale: 0.1 },
      { tone: 'konfrontacyjny', text: 'Odwaga to także dyscyplina. Nie oddam wyniku za ładny styl.', fans: 1, media: -1, h: { agr: '{coach} broni defensywy: odwaga to dyscyplina' } },
      { tone: 'dyplomatyczny', text: 'Dopasowujemy ustawienie do przeciwnika. Dziś ten wariant wydawał się najrozsądniejszy.', board: 1 },
    ],
  },
  {
    id: 'post-formation', w: () => 0.5, by: ['tygodnik', 'dziennik', 'portal'],
    q: { neu: 'Na ile korygował pan ustawienie drużyny w trakcie meczu?', agr: 'Czy nie za długo czekał pan z korektą ustawienia?', pos: 'Drużyna płynnie zmieniała ustawienie w trakcie gry. To efekt pracy na treningach?' },
    a: () => [
      { tone: 'spokojny', text: 'Patrzyłem na środek pola i reagowałem na to, co tam widziałem. Taka jest rola trenera.', morale: 0.1 },
      { tone: 'pewny', text: 'Mamy kilka wariantów przećwiczonych w tygodniu. Zawodnicy przełączają się bez problemu.', morale: 0.2 },
      { tone: 'humor', text: 'Gdybym zdradził szczegóły, następny rywal poprosiłby o kopię moich notatek.' },
    ],
  },
  {
    id: 'post-setpieces', w: () => 0.5, by: ['tygodnik', 'portal', 'lokalne'],
    q: { neu: 'Ile znaczą dla pana stałe fragmenty gry? Kto w sztabie za nie odpowiada?', agr: 'Przy rzutach rożnych w waszym polu karnym robi się nerwowo. Kiedy to się skończy?', pos: 'Stałe fragmenty to coraz groźniejsza broń drużyny. Kto je wymyśla?' },
    a: () => [
      { tone: 'spokojny', text: 'Kilkanaście minut każdego treningu to rożne i wolne. To detal, ale detale wygrywają mecze.', morale: 0.1 },
      { tone: 'pewny', text: 'Mamy wysokich zawodników i dobrze bijących. Byłoby grzechem tego nie wykorzystać.' },
      { tone: 'humor', text: 'Odpowiada za nie mój asystent. Ja tylko kiwam głową, jakbym wszystko rozumiał.', media: 1 },
    ],
  },
  {
    id: 'post-possession', w: () => 0.5, by: ['kanal', 'portal', 'tygodnik'],
    q: { neu: 'Jak ważne jest dla pana posiadanie piłki? Czy liczy się tylko to, co robicie z nią pod bramką?', agr: 'Posiadanie piłki bez konkretów to puste liczby. Nie męczy pana ten styl?', pos: 'Drużyna chętnie utrzymuje się przy piłce. Tak ma wyglądać wasz futbol?' },
    a: () => [
      { tone: 'spokojny', text: 'Posiadanie samo nie wygrywa meczów. Liczy się, co robisz z piłką w ostatniej tercji.' },
      { tone: 'pewny', text: 'Wolę grać piłką niż się za nią uganiać. Skuteczność przyjdzie.', fans: 1 },
      { tone: 'humor', text: 'Piłka tak nas lubi, że czasem trudno jej się z nami rozstać. Zwłaszcza w polu karnym rywala.' },
    ],
  },
  {
    id: 'post-xg', w: () => 0.5, by: ['kanal', 'tygodnik', 'portal'],
    q: { neu: 'Śledzi pan wskaźnik oczekiwanych goli? Co liczby mówią o tym meczu?', agr: 'Liczby i tabelki to moda. Czy one naprawdę coś panu mówią?', pos: 'Analitycy chwalą jakość waszych sytuacji. Dane pomagają panu w pracy?' },
    a: () => [
      { tone: 'spokojny', text: 'Najpierw oglądam mecz, potem patrzę w liczby. Dane to narzędzie, nie wyrocznia.' },
      { tone: 'pewny', text: 'W długim dystansie liczby się wyrównują. Idziemy w dobrą stronę.', morale: 0.2 },
      { tone: 'humor', text: 'Mam analityka, który kocha te tabelki. Ja wolę patrzeć, jak piłka wpada do siatki.' },
    ],
  },
  {
    id: 'post-shots', w: (c) => (c.gf <= 1 && c.xgFor >= 1.2 ? 2 : 0), by: ['kanal', 'dziennik', 'portal'],
    q: { neu: 'Sytuacji było sporo, goli mało. Co zawiodło w wykończeniu?', agr: 'Strzelacie z pozycji, z których nie powinno się strzelać. To brak jakości?', pos: 'Drużyna regularnie dochodziła do sytuacji. Czego zabrakło przy ostatnim podaniu albo strzale?' },
    a: () => [
      { tone: 'spokojny', text: 'Wolę, żeby drużyna wchodziła w pole karne i próbowała. Skuteczność wróci.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'Widzę dwie, trzy akcje, w których trzeba było podać, a nie uderzać. Zajmiemy się tym na wideo.' },
      { tone: 'humor', text: 'Jedna piłka poleciała tak wysoko, że sprawdzam, czy nie trafiła na orbitę.' },
    ],
  },
  {
    id: 'post-counter', w: (c) => (c.res === 'W' && c.xgFor < c.xgAgainst ? 2 : 0), by: ['tygodnik', 'portal', 'lokalne'],
    q: { neu: 'Dziś liczyły się szybkie kontry. Tak planowaliście ten mecz?', agr: 'Czekanie na kontrę to styl dla słabszych. Czy ta drużyna aż tak nie wierzy w siebie?', pos: 'Szybkie kontry rozcinały obronę rywala. Kto za nie odpowiada?' },
    a: () => [
      { tone: 'spokojny', text: 'Szybkie przejście z obrony do ataku to nasza mocna strona. Wykorzystujemy ją z głową.' },
      { tone: 'konfrontacyjny', text: 'Kontra to nie wstyd. Połowa najlepszych drużyn Europy wygrywa w ten sposób.', fans: 1, media: -1 },
      { tone: 'pewny', text: 'Mamy szybkich skrzydłowych i będziemy z tego korzystać.', morale: 0.2 },
    ],
  },
  {
    id: 'post-subs', w: () => 1, by: ['portal', 'kanal', 'lokalne'],
    q: { neu: 'Jak ocenia pan wpływ zmienników na dzisiejszy mecz?', agr: 'Czy nie reagował pan zmianami zbyt późno?', pos: 'Rezerwowi wnieśli dużo energii. To efekt konkurencji w kadrze?' },
    a: () => [
      { tone: 'spokojny', text: 'Czytam mecz i patrzę na zmęczenie zawodników. Zmiany to część planu, nie improwizacja.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Ławka w tej drużynie nie jest dekoracją. Każdy może wejść i zmienić mecz.', morale: 0.3 },
      { tone: 'konfrontacyjny', text: 'Gdybym zmienił wcześniej, pytalibyście, czemu tak szybko. Zawsze znajdzie się jakieś ale.', media: -1 },
    ],
  },
  {
    id: 'post-halftime', w: () => 1, by: ['kanal', 'dziennik', 'tabloid'],
    q: { neu: 'Co powiedział pan zawodnikom w przerwie?', agr: 'W przerwie musiało być gorąco. Podniósł pan głos w szatni?', pos: 'Po przerwie drużyna wyglądała pewnie. Jakie słowa padły w szatni?' },
    a: () => [
      { tone: 'spokojny', text: 'Kilka korekt taktycznych i dużo spokoju. Nie ma sensu krzyczeć, gdy zawodnicy sami wiedzą, co poszło nie tak.', morale: 0.2 },
      { tone: 'humor', text: 'Powiedziałem im, że w szatni czeka ciepła herbata. Reszta to tajemnica zawodowa.' },
      { tone: 'konfrontacyjny', text: 'Co się dzieje w szatni, zostaje w szatni.', media: -1 },
    ],
  },
  // ---------- skład, rotacja, rola zawodników
  {
    id: 'post-rotation', w: () => 0.5, by: ['dziennik', 'portal', 'tygodnik'],
    q: { neu: 'Ma pan już ustaloną podstawową jedenastkę czy wciąż szuka pan składu?', agr: 'Ciągłe roszady rozbijają automatyzmy. Kiedy drużyna zacznie grać w stałym składzie?', pos: 'Rotacja daje szansę wielu zawodnikom. Kadra jest dla pana aż tak szeroka?' },
    a: () => [
      { tone: 'spokojny', text: 'Rotacja chroni zdrowie zawodników i trzyma wszystkich w gotowości.', morale: 0.1 },
      { tone: 'pewny', text: 'Mam kadrę, w której wielu zasługuje na grę. To nasza siła.', morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Skład to moja odpowiedzialność. Wyniki pokażą, kto miał rację.', media: -1 },
    ],
  },
  {
    id: 'post-uefa-ranking', w: (c) => (c.comp === 'uefa' && c.points ? 3 : 0), by: ['dziennik', 'tygodnik', 'portal'],
    q: (c) => (c.res === 'W'
      ? { neu: 'To zwycięstwo daje też punkty do rankingu UEFA dla polskich klubów. Czuje pan tę odpowiedzialność?', agr: 'Jedno zwycięstwo w Europie i już mówi się o rankingu. Nie za wcześnie na zachwyty?', pos: 'Cała polska piłka zyskuje na tym wyniku w rankingu. Co pan czuje?' }
      : { neu: 'Każdy punkt w Europie liczy się w rankingu dla całej polskiej piłki. Jak ocenia pan ten wynik z tej perspektywy?', agr: 'Polska znowu traci w rankingu UEFA. Czy pana drużyna jest gotowa na ten poziom?', pos: 'Mimo wyniku drużyna nie odstawała od rywala. Czego brakuje, żeby punktować regularnie?' }),
    a: () => [
      { tone: 'spokojny', text: 'Myślę o naszej drużynie, ale wiem, że gramy też dla innych polskich klubów. To dodatkowa motywacja.', board: 1 },
      { tone: 'dyplomatyczny', text: 'Europa szybko weryfikuje. Uczymy się i chcemy zbierać doświadczenie krok po kroku.', board: 1, fans: -1 },
      { tone: 'pewny', text: 'Nie gramy w Europie tylko po naukę. Chcemy tu punktować.', fans: 2, morale: 0.2 },
    ],
  },
  {
    id: 'post-veteran', w: () => 0.5, by: ['tygodnik', 'dziennik', 'klubowa'],
    q: { neu: 'Jaką rolę w tej drużynie odgrywają najbardziej doświadczeni zawodnicy?', agr: 'Stawia pan na weteranów, bo brakuje pomysłu na młodszych?', pos: 'Starsi zawodnicy prowadzą drużynę we właściwy sposób. To oni dają wam spokój?' },
    a: () => [
      { tone: 'spokojny', text: 'Doświadczenie jest bezcenne w trudnych momentach. Szukam równowagi wieku.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Metryka nie ma znaczenia. Gra ten, kto jest dziś najlepszy.' },
      { tone: 'humor', text: 'Niektórzy pamiętają jeszcze czasy, kiedy piłka nasiąkała wodą i ważyła tonę. Biegają jednak świetnie.' },
    ],
  },
  {
    id: 'post-bench', w: (c) => (c.res === 'W' ? 0.5 : 1), by: ['kanal', 'lokalne', 'portal'],
    q: { neu: 'Kilku piłkarzy z kadry prawie nie dostaje minut. Jak pan z nimi rozmawia?', agr: 'Niezadowoleni rezerwowi to bomba w szatni. Kiedy wybuchnie?', pos: 'Rezerwowi trzymają fason, choć grają mniej. Jak pan to osiąga?' },
    a: () => [
      { tone: 'spokojny', text: 'Z każdym rozmawiam osobno i szczerze. Znają swoją rolę.', morale: 0.2 },
      { tone: 'pewny', text: 'Kto chce grać, musi zapracować na to na treningu. To jasna zasada.' },
      { tone: 'dyplomatyczny', text: 'W długim sezonie zagrają wszyscy. Szanuję ich cierpliwość.', morale: 0.2 },
    ],
  },
  {
    id: 'post-captain', w: () => 0.5, by: ['klubowa', 'tygodnik', 'dziennik'],
    q: { neu: 'Jak ocenia pan rolę kapitana w drużynie, na boisku i poza nim?', agr: 'Od kapitana oczekuje się więcej w takich meczach. Spełnia te oczekiwania?', pos: 'Kapitan prowadzi drużynę przykładem. Co pan w nim najbardziej ceni?' },
    a: () => [
      { tone: 'spokojny', text: 'Kapitan to pomost między trenerem a szatnią. Pełni tę rolę wzorowo.', morale: 0.2 },
      { tone: 'pewny', text: 'Mogę na nim polegać w każdej sytuacji. Opaska jest we właściwych rękach.', morale: 0.3 },
      { tone: 'konfrontacyjny', text: 'Nie będę oceniał kapitana publicznie. Takie rozmowy prowadzę w cztery oczy.', media: -1 },
    ],
  },
  {
    id: 'post-keeper', w: (c) => (c.ga >= 2 ? 2 : 0), by: ['tygodnik', 'portal', 'lokalne'],
    q: { neu: 'Bramkarz kilka razy wyciągał dziś piłkę z siatki. Jak ocenia pan jego występ?', agr: 'Przy straconych golach bramkarz nie wyglądał pewnie. Ma pan pewność co do tej pozycji?', pos: 'Mimo straconych goli bramkarz miał też dobre interwencje. Jak pan go ocenia?' },
    a: () => [
      { tone: 'spokojny', text: 'Bramkarz to samotny zawód. Ma moje zaufanie po dobrych i po gorszych meczach.', morale: 0.3 },
      { tone: 'dyplomatyczny', text: 'Oceniam całą defensywę, nie jednego człowieka. Gole tracimy jako drużyna.' },
      { tone: 'konfrontacyjny', text: 'Przy jednym golu mógł zachować się lepiej i dobrze o tym wie. Porozmawiamy.', morale: -0.2, media: 1 },
    ],
  },
  {
    id: 'post-striker', w: (c) => (c.gf === 0 ? 3 : 0), by: ['tabloid', 'portal', 'lokalne'],
    q: { neu: 'Napastnicy nie byli dziś groźni. Brakuje drużynie zawodnika w ataku?', agr: 'Ofensywa bez gola. Kiedy klub kupi prawdziwą dziewiątkę?', pos: 'Napastnicy dużo pracowali bez piłki, choć gola zabrakło. Docenia pan tę pracę?' },
    a: () => [
      { tone: 'spokojny', text: 'Napastnik żyje bramkami, ale też pracą bez piłki. Tę pracę widzę.', morale: 0.2 },
      { tone: 'pewny', text: 'Mamy w kadrze ludzi, którzy będą strzelać. To kwestia czasu.' },
      { tone: 'dyplomatyczny', text: 'O wzmocnieniach rozmawiam z dyrektorem sportowym, nie przez media.', board: 1 },
    ],
  },
  {
    id: 'post-midfield', w: () => 0.5, by: ['tygodnik', 'kanal', 'dziennik'],
    q: { neu: 'Kto w środku pola jest dziś motorem tej drużyny?', agr: 'Rywal zbyt łatwo przechodził przez środek pola. Ta formacja wymaga wzmocnienia?', pos: 'Pomocnicy grali dziś jak z podręcznika. Kto był najpilniejszym uczniem?' },
    a: () => [
      { tone: 'spokojny', text: 'Środek pola to serce drużyny. Pracujemy nad zgraniem i widać postęp.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Nie wyróżnię jednego. Tam gra się w trójkę albo czwórkę, jak jeden organizm.' },
      { tone: 'humor', text: 'Gdyby pomocnicy dostawali ciastko za każdy odbiór, musieliby przejść na dietę.' },
    ],
  },
  // ---------- zdrowie, obciążenia, forma
  {
    id: 'post-fatigue', w: (c) => ((c.roundsPlayed ?? 0) >= 8 ? 1 : 0.5), by: ['portal', 'tygodnik', 'lokalne'],
    q: { neu: 'Terminarz jest napięty. Widzi pan oznaki zmęczenia w drużynie?', agr: 'Drużyna wyglądała na wypompowaną. Może treningi są za ciężkie?', pos: 'Mimo gęstego terminarza drużyna ma jeszcze siły. Jak dbacie o regenerację?' },
    a: () => [
      { tone: 'spokojny', text: 'Sztab monitoruje obciążenia na bieżąco. Gdy trzeba, zawodnik odpoczywa.', morale: 0.1 },
      { tone: 'pewny', text: 'Przygotowanie fizyczne to nasz atut. Na zmęczenie nie narzekam, to część zawodu.' },
      { tone: 'dyplomatyczny', text: 'Terminarz układa liga, nie ja. Korzystamy z tego, co mamy.' },
    ],
  },
  {
    id: 'post-recovery', w: (c) => (c.comp === 'uefa' || c.comp === 'pp' ? 2 : 0), by: ['lokalne', 'klubowa', 'portal'],
    q: { neu: 'Po meczu w pucharze szybko wracacie do ligi. Jak zregenerujecie drużynę?', agr: 'Za dużo meczów, za mało odpoczynku. Nie boi się pan, że liga za to zapłaci?', pos: 'Drużyna dobrze znosi grę na dwóch frontach. Jak to wygląda od kuchni?' },
    a: () => [
      { tone: 'spokojny', text: 'Lekki trening, basen, masaże i dużo snu. Zawodnicy wiedzą, jak o siebie dbać.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'W lidze kilku zawodników odpocznie. Sztab medyczny pomoże mi wybrać, kto.' },
      { tone: 'humor', text: 'Jedni dostaną lód, inni ciastko. Zgadnijcie, kto woli co.' },
    ],
  },
  {
    id: 'post-comeback', w: (c) => (c.injured ? 0 : 0.5), by: ['klubowa', 'lokalne', 'dziennik'],
    q: { neu: 'Czy po meczu ktoś zgłaszał urazy albo przeciążenia?', agr: 'W tym sezonie zawodnicy często łapią urazy. Nie warto przyjrzeć się metodom treningu?', pos: 'Zawodnicy po urazach szybko wracają do formy. Jak pracujecie nad ich powrotem?' },
    a: () => [
      { tone: 'spokojny', text: 'Nie ściągam nikogo za wcześnie. Zdrowie jest ważniejsze niż jeden mecz.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'Każdy przypadek rozpisujemy ze sztabem medycznym. Nie ma jednej recepty.' },
      { tone: 'humor', text: 'Najchętniej wszyscy grali by z bandażem. Moim zadaniem jest ich powstrzymać.' },
    ],
  },
  {
    id: 'post-formslump', w: (c) => (c.worst ? 2 : 0), by: ['kanal', 'dziennik', 'tabloid'],
    q: { neu: 'Niektórzy zawodnicy wyraźnie mają dołek formy. Jak im pan pomaga?', agr: 'Część drużyny gra dużo poniżej swojego poziomu. Kto w ogóle trzyma formę?', pos: 'Słabszy okres zdarza się każdemu. Wierzy pan w szybki powrót tych zawodników?' },
    a: () => [
      { tone: 'spokojny', text: 'Dołek formy to normalna sprawa. Rozmawiam, pracuję i czekam na przełom.', morale: 0.2 },
      { tone: 'pewny', text: 'Klasa nie ginie. Kiedy się odblokują, będzie jeszcze lepiej.', morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Kto gra poniżej poziomu, usiądzie na ławce. Zasady są jasne dla wszystkich.', morale: -0.3, media: -1 },
    ],
  },
  // ---------- rywal, sędzia, przebieg meczu
  {
    id: 'post-oppstyle', w: () => 0.5, by: ['tygodnik', 'portal', 'dziennik'],
    q: { neu: 'Jak drużyna radziła sobie z fizycznością rywala?', agr: 'Czy drużyna była gotowa na twardą grę drużyny {opp}?', pos: 'Drużyna nie cofnęła się w walce o każdy metr z drużyną {opp}. Jak się do tego przygotowaliście?' },
    a: () => [
      { tone: 'spokojny', text: 'Wiedzieliśmy, że tak będzie. Piłka nożna to też walka i zawodnicy ją podjęli.' },
      { tone: 'pewny', text: 'Nie ma sensu narzekać. Jesteśmy gotowi zagrać w każdy sposób.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Szacunek dla rywala. Grał ostro, ale w granicach przepisów.' },
    ],
  },
  {
    id: 'post-oppcoach', w: () => 0.5, by: ['dziennik', 'tygodnik', 'lokalne'],
    q: { neu: 'Jak ocenia pan pracę trenera drużyny {opp}?', agr: 'Trener drużyny {opp} sugeruje, że jego zespół był lepszy. Zgadza się pan?', pos: 'Wypowiada się pan o rywalach z szacunkiem. Co pan podziwia w drużynie {opp}?' },
    a: () => [
      { tone: 'dyplomatyczny', text: 'To doświadczony szkoleniowiec. Jego drużyna jest dobrze zorganizowana.', media: 1 },
      { tone: 'konfrontacyjny', text: 'Niech komentuje swoją drużynę, ja zajmę się swoją.', media: -1, h: { agr: '{coach} odpowiada trenerowi rywala' } },
      { tone: 'humor', text: 'Podziwiam jego spokój na ławce. Ja w takich momentach obgryzam paznokcie.' },
    ],
  },
  {
    id: 'post-var', w: (c) => (c.tier === 1 && !c.controversy ? 0.5 : 0), by: ['kanal', 'tabloid', 'portal'],
    q: { neu: 'Jaki jest pana stosunek do VAR? Pomaga piłce czy jej przeszkadza?', agr: 'VAR zabiera emocje i rozbija rytm gry. To jeszcze jest piłka nożna?', pos: 'Dziś obyło się bez zamieszania wokół VAR. Tak powinno to wyglądać?' },
    a: () => [
      { tone: 'spokojny', text: 'VAR ma pomagać i często pomaga. Ostateczne decyzje i tak podejmują ludzie.' },
      { tone: 'konfrontacyjny', text: 'Mam swoje zdanie o tym systemie i zostawię je dla siebie.', media: -1, fans: 1 },
      { tone: 'humor', text: 'Czekając kiedyś na decyzję VAR, zdążyłem zjeść baton i ułożyć skład na kolejny mecz.' },
    ],
  },
  {
    id: 'post-time-wasting', w: (c) => (c.res === 'P' && c.margin === -1 ? 2 : 0), by: ['kanal', 'tabloid', 'lokalne'],
    q: { neu: 'Pod koniec rywal grał na czas. Sędzia powinien bardziej to karać?', agr: 'Rywal zwlekał przy każdym wznowieniu, a sędzia tylko patrzył. Ma pan żal?', pos: 'Mimo gry rywala na czas drużyna do końca szukała gola. Docenia pan tę postawę?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'To element futbolu. Trzeba było wcześniej strzelić gola i nie byłoby tematu.' },
      { tone: 'konfrontacyjny', text: 'Każdy widział, co się działo w końcówce. Doliczony czas powinien być dłuższy.', media: -1, fans: 1 },
      { tone: 'humor', text: 'Zawodnicy rywala mieli dziś wyjątkowo dużo kłopotów z wiązaniem butów.' },
    ],
  },
  {
    id: 'post-defence', w: (c) => (c.ga >= 3 ? 3 : 0), by: ['dziennik', 'tygodnik', 'portal'],
    q: { neu: 'Straciliście kilka goli. Gdzie leżą słabości defensywy?', agr: 'Ta obrona przypomina dziurawe sito. Czy ktoś ją jeszcze organizuje?', pos: 'Obrona walczyła do końca, choć wynik tego nie pokazuje. Co dalej z tą formacją?' },
    a: () => [
      { tone: 'spokojny', text: 'Analizujemy każdy stracony gol. Poprawki wejdą na najbliższych treningach.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'Bronimy całą drużyną, od napastnika do bramkarza. Razem musimy ten problem rozwiązać.' },
      { tone: 'konfrontacyjny', text: 'Wiem, kto popełnił błędy. Porozmawiam z nimi w cztery oczy.', morale: -0.3, media: -1 },
    ],
  },
  {
    id: 'post-bestmoment', w: (c) => (c.res === 'W' ? 1 : 0.5), by: ['klubowa', 'lokalne', 'portal'],
    q: { neu: 'Który moment meczu zostanie panu w pamięci?', agr: 'Czy w tym meczu było w ogóle coś godnego zapamiętania?', pos: 'Był dziś moment, przy którym trybuny wstały z miejsc. Pan też to poczuł?' },
    a: () => [
      { tone: 'spokojny', text: 'Drużyna, która po ostatnim gwizdku podchodzi do kibiców. To zawsze wzrusza.', fans: 1 },
      { tone: 'humor', text: 'Ostatni gwizdek sędziego. Niektórzy się śmieją, ale to była prawdziwa ulga.' },
      { tone: 'pewny', text: 'Każda akcja, w której zrobiliśmy to, co ćwiczyliśmy w tygodniu. To daje największą satysfakcję.', morale: 0.2 },
    ],
  },
  {
    id: 'post-worstmoment', w: (c) => (c.res !== 'W' ? 1 : 0), by: ['kanal', 'dziennik', 'tabloid'],
    q: { neu: 'Który moment meczu przesądził pana zdaniem o wyniku?', agr: 'Jest w tym meczu moment, który chciałby pan wymazać z pamięci?', pos: 'Drużyna nie załamała się w trudnych chwilach. Który moment pokazał jej charakter?' },
    a: () => [
      { tone: 'spokojny', text: 'Wolę wyciągać wnioski z całości. Jedna akcja rzadko przesądza o meczu.' },
      { tone: 'dyplomatyczny', text: 'Takie momenty zobaczymy jutro na wideo. Tam łatwiej mówić o błędach niż tu na gorąco.' },
      { tone: 'humor', text: 'Gdybym miał pilota do cofania czasu, wiedziałbym, którą minutę przewinąć.' },
    ],
  },
  // ---------- kibice, atmosfera
  {
    id: 'post-atmosphere', w: (c) => (c.userHome ? 1 : 0.5), by: ['lokalne', 'klubowa', 'portal'],
    q: { neu: 'Jak ocenia pan atmosferę na trybunach podczas tego meczu?', agr: 'Trybuny momentami milczały. Kibice tracą wiarę w drużynę?', pos: 'Kibice stworzyli dziś świetną atmosferę. Czuł pan ich wsparcie przy ławce?' },
    a: () => [
      { tone: 'spokojny', text: 'Każdy głos z trybun dodaje zawodnikom energii. Tego nie da się wytrenować.', fans: 2 },
      { tone: 'pewny', text: 'Gramy dla nich. Jeśli będą z nami, zrobimy wszystko, żeby się odwdzięczyć.', fans: 2, morale: 0.2 },
      { tone: 'humor', text: 'Słyszałem ich nawet przez zamknięte drzwi szatni. Poczułem się jak na koncercie.' },
    ],
  },
  {
    id: 'post-away-fans', w: (c) => (!c.userHome && !c.neutral ? 1.5 : 0), by: ['klubowa', 'lokalne', 'dziennik'],
    q: (c) => ({ neu: 'Wasi kibice przyjechali za drużyną na wyjazd. Co chciałby im pan powiedzieć?', agr: c.res === 'W' ? 'Kibice przejechali kawał drogi. Drużyna odwdzięczyła się im grą czy tylko wynikiem?' : 'Kibice przejechali kawał drogi, a zobaczyli taki mecz. Należą im się przeprosiny?', pos: 'Wasz sektor był dziś słyszalny przez cały mecz. Jak pan im dziękuje?' }),
    a: () => [
      { tone: 'spokojny', text: 'Dziękuję, że byli z nami. Taki doping dodaje sił, zwłaszcza na obcym stadionie.', fans: 2 },
      { tone: 'pewny', text: 'Obiecuję, że będziemy dawać z siebie wszystko. Tak odwdzięczymy się za ich wierność.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'To oni są sercem tego klubu. Wiemy, ile kosztuje ich każda taka podróż.', fans: 1 },
    ],
  },
  {
    id: 'post-upset-win', w: (c) => (c.res === 'W' && !c.outcome && (c.expPts ?? 3) <= 1.0 ? 4 : 0), by: ['portal', 'tabloid', 'lokalne'],
    q: { neu: 'Mało kto stawiał na was przed tym meczem. Co pozwoliło sprawić niespodziankę?', agr: 'Wygrana z silniejszym rywalem to wypadek przy pracy czy zapowiedź czegoś więcej?', pos: 'Niespodzianka dnia jest wasza. Wierzył pan w nią od początku?' },
    a: () => [
      { tone: 'spokojny', text: 'Szanowaliśmy rywala, ale nie baliśmy się go. Zawodnicy zrealizowali plan co do joty.', morale: 0.3 },
      { tone: 'pewny', text: 'To nie była żadna niespodzianka. W szatni wszyscy wiedzieli, że możemy to wygrać.', fans: 2, morale: 0.2, media: -1, h: { neu: '{coach}: „To nie była niespodzianka”', agr: '{coach} nie widzi w wygranej sensacji' } },
      { tone: 'humor', text: 'Bukmacherzy chyba nie oglądali naszych treningów.' },
    ],
  },
  {
    id: 'post-high-scoring', w: (c) => (c.gf + c.ga >= 5 && c.ga >= 2 ? 3 : 0), by: ['portal', 'kanal', 'tabloid'],
    q: { neu: 'Kibice zobaczyli dziś mnóstwo goli. Jest pan zadowolony z widowiska czy zły na obronę?', agr: 'Taki wynik to bardziej festiwal błędów niż futbol. Gdzie była organizacja gry?', pos: 'Mecz pełen goli i emocji. Takie spotkania chce się oglądać, prawda?' },
    a: () => [
      { tone: 'spokojny', text: 'Kibice mieli emocje, ja mam materiał do analizy. Tylu goli nie możemy tracić.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'Obie drużyny grały otwarcie. Z perspektywy ławki wolałbym mniej nerwów.' },
      { tone: 'humor', text: 'Dla kibiców była to uczta. Dla mnie raczej ciężkostrawny obiad.' },
    ],
  },
  {
    id: 'post-crowd-boo', w: (c) => (c.userHome && !c.neutral ? (c.res === 'P' ? 3 : c.res === 'R' && (c.fansMood ?? 55) < 45 ? 2 : 0) : 0), by: ['tabloid', 'lokalne', 'kanal'],
    q: { neu: 'Po końcowym gwizdku część trybun gwizdała. Rozumie pan tę frustrację?', agr: 'Własna publiczność gwiżdże na drużynę. To już czerwona kartka od kibiców?', pos: 'Mimo niezadowolenia część trybun nagrodziła drużynę brawami. Co chce pan im powiedzieć?' },
    a: () => [
      { tone: 'spokojny', text: 'Rozumiem emocje. Kibice mają prawo oceniać, bo przychodzą w każdą pogodę.', fans: 2 },
      { tone: 'dyplomatyczny', text: 'Potrzebujemy ich także wtedy, gdy gramy słabiej. Wrócimy do dobrej gry.', fans: 1 },
      { tone: 'konfrontacyjny', text: 'Wolałbym doping niż gwizdy, ale to ich wybór.', fans: -2, media: -1 },
    ],
  },
  // ---------- klub, kadra, sztab
  {
    id: 'post-transfer-window', w: () => 0.5, by: ['tabloid', 'portal', 'dziennik'],
    q: { neu: 'Planuje pan wzmocnienia? Na jakiej pozycji drużyna potrzebuje ich najbardziej?', agr: 'Kadra jest za wąska. Zarząd zawiódł, nie dając panu pieniędzy na transfery?', pos: 'Drużyna już teraz wygląda dobrze. Jakiego zawodnika brakuje do pełni szczęścia?' },
    a: () => [
      { tone: 'spokojny', text: 'Rozmawiam z dyrektorem sportowym regularnie. Wiemy, czego brakuje, i działamy rozważnie.', board: 1 },
      { tone: 'pewny', text: 'Z tą kadrą można walczyć o dużo. Ewentualne transfery będą dodatkiem.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Nie zdradzę planów, bo utrudniłbym klubowi rozmowy na rynku.', media: -1 },
    ],
  },
  {
    id: 'post-budget', w: (c) => ((c.boardTrust ?? 60) < 55 ? 1 : 0.5), by: ['dziennik', 'tygodnik', 'tabloid'],
    q: { neu: 'Jak ocenia pan możliwości finansowe klubu? Budżet wystarcza na ambicje?', agr: 'W klubie jest za mało pieniędzy, żeby myśleć o czymś więcej. Zgadza się pan?', pos: 'Klub zadbał o stabilne finanse. Daje to trenerowi komfort pracy?' },
    a: () => [
      { tone: 'spokojny', text: 'Pracuję w ramach możliwości, które mam, i nie zamierzam ich przekraczać.', board: 1 },
      { tone: 'dyplomatyczny', text: 'Finanse to sprawa zarządu. Ufam, że działa w interesie klubu.', board: 1 },
      { tone: 'konfrontacyjny', text: 'Z większym budżetem byłoby łatwiej. Narzekanie nie wygrywa jednak meczów.', board: -2, media: 1 },
    ],
  },
  {
    id: 'post-contract', w: (c) => (c.star ? 1.5 : 0), by: ['portal', 'lokalne', 'tabloid'],
    q: { neu: '{star} był dziś wyróżniającą się postacią. Klub powinien jak najszybciej przedłużyć z nim umowę?', agr: 'Mówi się, że {star} czeka z nowym kontraktem na lepszą ofertę. Klub ma czym go przekonać?', pos: '{star} to filar zespołu. Zrobicie wszystko, żeby go zatrzymać?' },
    a: () => [
      { tone: 'spokojny', text: 'Takie sprawy załatwia się w gabinetach, nie w mediach. Liczę, że wszystko się ułoży.', board: 1 },
      { tone: 'pewny', text: 'Chcę, żeby kluczowi zawodnicy zostali. Zrobię wszystko, co w mojej mocy.', fans: 1, player: { who: 'star', d: 0.3 } },
      { tone: 'dyplomatyczny', text: 'Szanuję decyzje klubu i zawodnika. Skupiam się na boisku.' },
    ],
  },
  {
    id: 'post-dressing-room', w: (c) => (c.res === 'P' ? 1.5 : c.res === 'R' ? 1 : 0.5), by: ['kanal', 'tabloid', 'dziennik'],
    q: { neu: 'Jaka atmosfera panuje w szatni po takim meczu?', agr: 'Plotki mówią o konfliktach w szatni. Jest w tym ziarno prawdy?', pos: 'Widać, że drużyna jest zgrana. Jak buduje pan taką atmosferę?' },
    a: () => [
      { tone: 'spokojny', text: 'Szatnia jest zjednoczona. Mamy trudne chwile, ale przechodzimy przez nie razem.', morale: 0.3 },
      { tone: 'pewny', text: 'To grupa, która chce wygrywać. Tego nikt nam nie odbierze.', morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Plotki zostawiam plotkarzom. W drużynie jest dobrze.', media: -1 },
    ],
  },
  {
    id: 'post-staff', w: () => 0.5, by: ['klubowa', 'tygodnik', 'dziennik'],
    q: { neu: 'Kto z członków sztabu ma największy wpływ na przygotowanie drużyny?', agr: 'Czy sztab jest wystarczająco mocny na tę ligę?', pos: 'Sztab szkoleniowy działa jak dobrze naoliwiona maszyna. Jakie ma pan relacje z asystentami?' },
    a: () => [
      { tone: 'spokojny', text: 'Mam wokół siebie ludzi, którym ufam. Każdy odpowiada za swój obszar.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'Nie wyróżnię nikogo. Wynik to praca całego zespołu, także ludzi za kulisami.' },
      { tone: 'humor', text: 'Mój asystent parzy najlepszą kawę w lidze. Pomysły taktyczne to dodatek.' },
    ],
  },
  {
    id: 'post-amateur', w: (c) => ((c.tier ?? 1) >= 4 ? 1.5 : 0), by: ['lokalne', 'klubowa', 'portal'],
    q: { neu: 'W tej lidze wielu piłkarzy łączy grę z pracą zawodową. Jak to wpływa na drużynę?', agr: 'Trening po pracy i takie błędy na boisku. Da się tu w ogóle wymagać więcej?', pos: 'Ludzie po całym dniu pracy grają z takim zaangażowaniem. Czym ich pan motywuje?' },
    a: () => [
      { tone: 'spokojny', text: 'Szanuję każdego, kto po pracy przychodzi na trening. Dostosowuję obciążenia do ich życia.', morale: 0.3 },
      { tone: 'pewny', text: 'Wymagam tyle samo, co od zawodowców. Oni sami tego chcą.', morale: 0.1, fans: 1 },
      { tone: 'humor', text: 'Mamy w szatni elektryka, nauczyciela i dwóch kierowców. Taktykę tłumaczę na różne sposoby.' },
    ],
  },
  {
    id: 'post-favourite-slip', w: (c) => (!c.knockout && (c.expPts ?? 0) >= 1.9 && (c.pts ?? 3) <= 1 ? 4 : 0), by: ['tabloid', 'dziennik', 'kanal'],
    q: { neu: 'Byliście faworytem, a punkty zostały u rywala. Co poszło nie tak?', agr: 'Faworyt potknął się kolejny raz. Ta drużyna nie radzi sobie z presją?', pos: 'Faworytowi zdarza się gorszy dzień. Jak szybko otrząśniecie się po tym wyniku?' },
    a: () => [
      { tone: 'spokojny', text: 'Rola faworyta niczego nie gwarantuje. Rywal zagrał mądrze, my zbyt wolno.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'Zlekceważenia nie było, ale zabrakło nam koncentracji. Biorę to na siebie.', fans: 1, morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'To nie ja ogłosiłem nas faworytem. Grać trzeba na boisku, nie w zapowiedziach.', media: -2, h: { agr: '{coach} odbija pytania o rolę faworyta' } },
    ],
  },
  {
    id: 'post-schedule', w: () => 0.5, by: ['portal', 'lokalne', 'tygodnik'],
    q: { neu: 'Przed wami ważny odcinek sezonu. Jak ocenia pan terminarz najbliższych tygodni?', agr: 'Najbliższe tygodnie wyglądają trudno. Drużyna da radę?', pos: 'Terminarz układa się dla was korzystnie. To szansa na dobrą serię?' },
    a: () => [
      { tone: 'spokojny', text: 'Każdy rywal jest wymagający. Nie patrzę dalej niż na najbliższy mecz.' },
      { tone: 'pewny', text: 'Nie wybieramy rywali. Jesteśmy gotowi na każdego.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Terminarz czytam jak horoskop: wierzę tylko w to, co mi pasuje.' },
    ],
  },
  {
    id: 'post-cup-dream', w: (c) => (c.comp === 'pp' && c.outcome === 'adv' ? 2 : 0), by: ['dziennik', 'lokalne', 'klubowa'],
    q: { neu: 'Puchar Polski rządzi się swoimi prawami. Marzy pan o finale?', agr: 'W pucharze każde potknięcie kończy przygodę. Czy drużyna traktuje te rozgrywki poważnie?', pos: 'Droga do finału jest coraz krótsza. Jak bardzo wierzycie w trofeum?' },
    a: () => [
      { tone: 'spokojny', text: 'Idziemy runda po rundzie. Puchar jest piękny, bo jeden mecz może zmienić historię klubu.' },
      { tone: 'pewny', text: 'Chcemy wygrać każde rozgrywki, w których gramy. Nie ma tu miejsca na skromność.', fans: 2 },
      { tone: 'humor', text: 'Ja marzę o trofeum. Zawodnicy na razie marzą o wolnym dniu.' },
    ],
  },
  {
    id: 'post-history', w: (c) => ((c.prestige ?? 5) >= 7 ? 0.5 : 0), by: ['klubowa', 'lokalne', 'tygodnik'],
    q: { neu: 'Ten klub ma bogatą historię. Czuje pan jej ciężar jako trener?', agr: 'Dawne sukcesy klubu to już legenda. Obecna drużyna może się z nimi równać?', pos: 'Tradycja zobowiązuje. Wraca pan pamięcią do wielkich meczów z przeszłości?' },
    a: () => [
      { tone: 'spokojny', text: 'Historia to zobowiązanie, ale też motywacja. Szanuję ją i chcę dopisać własny rozdział.', fans: 1 },
      { tone: 'pewny', text: 'Ta drużyna pisze własną historię. Nie boi się porównań.', fans: 2, morale: 0.2 },
      { tone: 'humor', text: 'W korytarzu wiszą zdjęcia dawnych mistrzów. Czasem mam wrażenie, że patrzą na moje decyzje z ukosa.' },
    ],
  },
  {
    id: 'post-away-win', w: (c) => (c.res === 'W' && !c.userHome && !c.neutral && !c.outcome ? 2 : 0), by: ['portal', 'dziennik', 'lokalne'],
    q: { neu: 'Wygrana na wyjeździe. Ile jest dla pana warta?', agr: 'Na wyjeździe się udało, ale czy to nie był słabszy dzień gospodarzy?', pos: 'Na obcym stadionie drużyna grała jak u siebie. Skąd ta pewność?' },
    a: () => [
      { tone: 'spokojny', text: 'Na wyjeździe nic nie przychodzi łatwo. Tym bardziej cieszy, że zostawiliśmy na boisku wszystko.', morale: 0.2 },
      { tone: 'pewny', text: 'Gdzie gramy, tam chcemy wygrywać. Adres stadionu nie ma znaczenia.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Droga powrotna będzie dziś wyjątkowo krótka. Nikt nie będzie spał w autokarze.' },
    ],
  },
  {
    id: 'post-relegation-fear', w: (c) => (c.position && c.relegationFrom && c.position < c.relegationFrom && c.position >= c.relegationFrom - 3 && (c.roundsPlayed ?? 0) >= 6 ? 3 : 0), by: ['tabloid', 'dziennik', 'lokalne'],
    q: { neu: 'Po tym meczu jesteście na {pos}. miejscu, niedaleko strefy spadkowej. Jak bardzo to uwiera?', agr: 'Strefa spadkowa jest na wyciągnięcie ręki. Ma pan już plan awaryjny?', pos: 'Drużyna utrzymuje się nad kreską. Wierzy pan, że wkrótce będzie spokojniej?' },
    a: () => [
      { tone: 'spokojny', text: 'Kontrolujemy sytuację. Każdy punkt jest ważny, ale paniki nie ma.', morale: 0.2 },
      { tone: 'pewny', text: 'Mamy jakość, żeby uciec z dołu tabeli. Zrobimy to szybciej, niż się wydaje.', fans: 1, morale: 0.2, praise: 'result' },
      { tone: 'dyplomatyczny', text: 'Tabela jest ściśnięta i przed nami sporo meczów. Nie dramatyzujmy.' },
    ],
  },
  // ---------- media, presja, przyszłość
  {
    id: 'post-media-criticism', w: (c) => ((c.coachMedia ?? 50) < 40 || (c.coachMedia ?? 50) >= 65 ? 1.5 : 0), by: ['tabloid', 'kanal', 'dziennik'],
    q: (c) => ((c.coachMedia ?? 50) < 40
      ? { neu: 'Media są dla pana ostatnio krytyczne. Czyta pan te opinie?', agr: 'Prasa nie zostawia na panu suchej nitki. Może ma rację?' }
      : { neu: 'Media piszą o panu w samych superlatywach. Czyta pan te opinie?', agr: 'Media pana chwalą, ale czy nie za łatwo przychodzą te pochwały?', pos: 'Prasa jest dla pana bardzo przychylna. Ułatwia to pracę?' }),
    a: () => [
      { tone: 'spokojny', text: 'Czytam, ale nie biorę do siebie ani pochwał, ani krytyki. Skupiam się na pracy.', media: 1 },
      { tone: 'konfrontacyjny', text: 'Gazet nie czytam, a jeśli już, to tylko wyniki. Reszta mnie nie interesuje.', media: -2, h: { agr: '{coach}: „Nie czytam gazet”' } },
      { tone: 'humor', text: 'Jeśli piszecie o mnie dobrze, kupuję. Jeśli źle, mówię, że nie czytałem.', media: 1 },
    ],
  },
  {
    id: 'post-table-leader', w: (c) => (c.position === 1 && (c.roundsPlayed ?? 0) >= 5 ? 2 : 0), by: ['dziennik', 'portal', 'tygodnik'],
    q: { neu: 'Jesteście liderem tabeli. Czuje pan na plecach oddech rywali?', agr: 'Fotel lidera bywa niewygodny. Nie boi się pan, że drużyna zacznie się oglądać za siebie?', pos: 'Widok z pierwszego miejsca jest piękny. Jak smakuje?' },
    a: () => [
      { tone: 'spokojny', text: 'Tabela to zdjęcie na dziś. Liczy się, kto będzie pierwszy na końcu.', board: 1, morale: 0.1 },
      { tone: 'pewny', text: 'To rywale muszą gonić nas. Nie zamierzamy oddawać tego miejsca.', fans: 2, morale: 0.2, media: -1 },
      { tone: 'humor', text: 'Rywali za plecami nie słyszę. Pewnie dlatego, że nasi kibice są tak głośni.' },
    ],
  },
  {
    id: 'post-accountability', w: (c) => (c.res === 'P' && c.lossStreak === 2 ? 3 : 0), by: ['dziennik', 'tygodnik', 'portal'],
    q: { neu: 'Druga porażka z rzędu. Kto ponosi odpowiedzialność?', agr: 'Ile jeszcze takich wyników, zanim ktoś wyciągnie konsekwencje?', pos: 'Dwie porażki to jeszcze nie kryzys. Co trzeba poprawić w pierwszej kolejności?' },
    a: () => [
      { tone: 'spokojny', text: 'Odpowiadam ja. Zadaniem trenera jest znaleźć rozwiązanie.', fans: 1, board: 1, morale: 0.2 },
      { tone: 'pewny', text: 'Odpowiadamy wszyscy i razem to naprawimy. Szybko.', morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Nie będę szukał kozła ofiarnego. Kto chce czyjejś głowy, niech przyjdzie z lepszym pomysłem.', media: -2, h: { agr: '{coach} odpowiada krytykom bez ogródek' } },
    ],
  },
  {
    id: 'post-pressure', w: () => 0.5, by: ['kanal', 'dziennik', 'tygodnik'],
    q: { neu: 'Jak radzi pan sobie z presją, która towarzyszy tej pracy?', agr: 'Presja wyników nie zaczyna pana przerastać?', pos: 'Spokój wyróżnia pana wśród trenerów. Skąd go pan czerpie?' },
    a: () => [
      { tone: 'spokojny', text: 'Presja jest wpisana w ten zawód. Trzeba umieć się od niej odciąć po powrocie do domu.' },
      { tone: 'pewny', text: 'Presja mnie napędza. Lubię mecze, w których jest o co grać.', fans: 1 },
      { tone: 'humor', text: 'Mam psa, który nie interesuje się piłką. Spacer z nim szybko przywraca perspektywę.' },
    ],
  },
  {
    id: 'post-national-team', w: (c) => ((c.tier ?? 1) <= 2 ? 0.5 : 0), by: ['dziennik', 'portal', 'lokalne'],
    q: { neu: 'Czy któryś z pana zawodników zasługuje na powołanie do reprezentacji?', agr: 'Selekcjoner szuka zawodników, a z tej drużyny nikt nie puka do kadry. Dlaczego?', pos: 'Zawodnicy tej drużyny coraz śmielej pukają do kadry. Kto zasłużył najbardziej?' },
    a: () => [
      { tone: 'spokojny', text: 'Selekcjoner ma swoje kryteria. Ucieszyłbym się, gdyby moi zawodnicy dostali szansę.', morale: 0.2 },
      { tone: 'pewny', text: 'Mam takich zawodników. Udowadniają to na boisku co tydzień.', morale: 0.3, fans: 1 },
      { tone: 'dyplomatyczny', text: 'To nie moja decyzja. Moją rolą jest dobrze ich przygotować.' },
    ],
  },
  {
    id: 'post-europe-dream', w: (c) => (c.tier === 1 && c.position && c.position <= 5 && (c.roundsPlayed ?? 0) >= 8 ? 2 : 0), by: ['dziennik', 'tygodnik', 'portal'],
    q: { neu: 'Gra w europejskich pucharach to realny cel na ten sezon?', agr: 'Czy klub nie przecenia swoich możliwości, mówiąc o Europie?', pos: 'Europejskie puchary są w zasięgu. Jak bardzo chcecie tam zagrać?' },
    a: () => [
      { tone: 'spokojny', text: 'To piękny cel, ale droga do niego prowadzi przez każdy kolejny mecz.', board: 1 },
      { tone: 'pewny', text: 'Chcemy grać w Europie i zbudować drużynę, która tam nie będzie tylko statystą.', fans: 2, board: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'O Europie porozmawiamy, gdy w lidze zbierzemy wszystko, co potrzebne.', media: -1 },
    ],
  },
  {
    id: 'post-dedication', w: (c) => (c.res === 'W' ? 1 : 0), by: ['klubowa', 'lokalne', 'portal'],
    q: { neu: 'Komu dedykuje pan to zwycięstwo?', agr: 'Zwycięstwo jest, ale czy jest się czym chwalić?', pos: 'Piękny wieczór dla klubu. Komu chciałby pan zadedykować ten wynik?' },
    a: () => [
      { tone: 'spokojny', text: 'Kibicom, którzy są z nami bez względu na wynik. To ich wieczór.', fans: 2 },
      { tone: 'dyplomatyczny', text: 'Ludziom, których nie widać w telewizji: magazynierom, kucharzom, fizjoterapeutom.', morale: 0.2, board: 1 },
      { tone: 'humor', text: 'Mojej żonie. Obiecałem jej, że dziś wrócę do domu w dobrym humorze.', media: 1 },
    ],
  },
  {
    id: 'post-yellowcards', w: () => 0.5, by: ['kanal', 'portal', 'lokalne'],
    q: { neu: 'Jak pilnuje pan dyscypliny w drużynie, jeśli chodzi o kartki?', agr: 'Drużyna łapie za dużo niepotrzebnych kartek. Zrobi pan z tym porządek?', pos: 'Drużyna gra twardo, a mimo to unika głupich kartek. Jak to osiągacie?' },
    a: () => [
      { tone: 'spokojny', text: 'Uczulam zawodników na ryzyko. Pilnują się, ale to futbol kontaktowy.' },
      { tone: 'pewny', text: 'Nie chcę, żeby ktoś odpuszczał walkę. Odwaga czasem kosztuje żółtą kartkę.' },
      { tone: 'konfrontacyjny', text: 'Kartka za dyskusję z sędzią to szkoda dla całej drużyny. Za takie rzeczy będą kary.', morale: -0.2, board: 1 },
    ],
  },
  {
    id: 'post-tempo', w: () => 0.5, by: ['tygodnik', 'kanal', 'dziennik'],
    q: { neu: 'Mecz toczył się w wysokim tempie. Takie widowisko to wasz cel?', agr: 'To był futbol czy bieg przełajowy? Dużo chaosu, mało myśli.', pos: 'Tempo i ofensywna gra cieszą kibiców. Tak będziecie grać do końca sezonu?' },
    a: () => [
      { tone: 'spokojny', text: 'Intensywność jest ważna, ale ważniejsza jest jakość decyzji.' },
      { tone: 'pewny', text: 'Chcemy grać szybko i odważnie. Ta drużyna ma do tego nogi i głowy.', fans: 1 },
      { tone: 'humor', text: 'Skoro nikt na trybunach nie zasnął, chyba robimy coś dobrze.' },
    ],
  },
  {
    id: 'post-confidence', w: () => 0.5, by: ['portal', 'dziennik', 'lokalne'],
    q: { neu: 'Jak ocenia pan pewność siebie drużyny po tym meczu?', agr: 'Drużyna wyglądała na zagubioną. Zawodnikom brakuje wiary w siebie?', pos: 'Widać, że drużyna wierzy w siebie. Jak buduje pan tę pewność?' },
    a: () => [
      { tone: 'spokojny', text: 'Pewność rośnie z wyników i dobrej pracy. Idziemy w dobrą stronę.', morale: 0.2 },
      { tone: 'pewny', text: 'Wierzymy w to, co robimy. To podstawa dobrej gry.', morale: 0.3 },
      { tone: 'dyplomatyczny', text: 'Pewność siebie jest krucha. Trzeba ją pielęgnować, a nie się nią chwalić.' },
    ],
  },
  {
    id: 'post-goalfeast', w: (c) => (c.gf >= 3 && c.ga <= 1 ? 2 : 0), by: ['portal', 'tabloid', 'klubowa'],
    q: { neu: 'Drużyna strzeliła dziś kilka goli. Ofensywny styl nie odsłania was z tyłu?', agr: 'Gole cieszą, ale z mocniejszym rywalem obrona zostanie wystawiona na próbę. Co z tyłami?', pos: 'Ofensywa wyglądała dziś znakomicie. Jaki jest jej sekret?' },
    a: () => [
      { tone: 'spokojny', text: 'Gole to praca całej drużyny, nie tylko napastników. Pilnujemy równowagi.', morale: 0.2 },
      { tone: 'pewny', text: 'Lubimy strzelać, a kibice lubią na to patrzeć. Tak zostanie.', fans: 2 },
      { tone: 'humor', text: 'Sekret? Piłka musi wpaść do siatki. Resztę dopowie statystyk.' },
    ],
  },
  {
    id: 'post-cleansheet-pride', w: (c) => (c.ga === 0 && c.res === 'W' ? 2 : 0), by: ['lokalne', 'dziennik', 'klubowa'],
    q: (c) => ({ neu: 'Wygrana bez straty gola to ulubiony wynik trenerów. U pana też?', agr: c.gf === 1 ? 'Jeden gol i zero z tyłu. Kibice nie oczekiwali wyraźniejszej przewagi?' : 'Zero z tyłu, ale czy rywal w ogóle sprawdził waszą obronę?', pos: 'Wygrana bez straty gola. Dla kibiców to komfort. Dla trenera też?' }),
    a: () => [
      { tone: 'spokojny', text: 'Czyste konto to fundament. Z zerem z tyłu zawsze jesteśmy blisko wygranej.', morale: 0.2 },
      { tone: 'pewny', text: 'Takie zwycięstwa budują drużynę na cały sezon. Liczba goli ma drugorzędne znaczenie.', fans: 1 },
      { tone: 'humor', text: 'Jedni wolą deser, ja wolę solidne danie główne.' },
    ],
  },
  {
    id: 'post-lastminute', w: (c) => (c.res !== 'P' && Math.abs(c.margin) <= 1 && !c.outcome ? 1 : 0), by: ['portal', 'kanal', 'tabloid'],
    q: { neu: 'Mecz ważył się do ostatnich minut. Jak pan to przeżywał przy linii?', agr: 'Wynik wisiał na włosku do końca. To nie jest brak kontroli nad meczem?', pos: 'Takie emocje to piękno futbolu. Serce wytrzymało?' },
    a: () => [
      { tone: 'spokojny', text: 'Starałem się zachować spokój, żeby przekazać go zawodnikom. W środku bywało różnie.' },
      { tone: 'humor', text: 'Przeżyłem dwa zawały i jedno zmartwychwstanie. Dziękuję za troskę.', media: 1 },
      { tone: 'pewny', text: 'Mieliśmy kontrolę. Mecz był wyrównany, a końcówkę wytrzymaliśmy lepiej.', morale: 0.2, praise: 'result' },
    ],
  },
  {
    id: 'post-rollercoaster', w: (c) => ((c.last5 ?? []).filter((r) => r === 'W').length >= 2 && (c.last5 ?? []).filter((r) => r === 'P').length >= 2 ? 1.5 : 0), by: ['dziennik', 'tygodnik', 'kanal'],
    q: { neu: 'Wyniki drużyny przypominają huśtawkę: raz wygrana, raz porażka. Skąd ta nierówność?', agr: 'Nie wiadomo, która drużyna wyjdzie na boisko. Ta nieprzewidywalność pana nie niepokoi?', pos: 'Drużyna potrafi wygrać z każdym. Czego brakuje, żeby robić to regularnie?' },
    a: () => [
      { tone: 'spokojny', text: 'Stabilność przychodzi z czasem. Szukamy powtarzalności na treningach i w meczach.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'Zdaję sobie sprawę z problemu. Rozmawiamy o koncentracji, bo umiejętności nie brakuje.' },
      { tone: 'humor', text: 'Kibice mają przynajmniej emocje. Nudy u nas nie ma.' },
    ],
  },
  {
    id: 'post-fanwish', w: () => 0.5, by: ['lokalne', 'klubowa', 'portal'],
    q: { neu: 'Kibice oczekują coraz więcej. Czuje pan rosnące wymagania?', agr: 'Kibice żądają zmian, a pan trwa przy swoim. Do kiedy?', pos: 'Kibice pokochali tę drużynę. To dla pana dodatkowa odpowiedzialność?' },
    a: () => [
      { tone: 'spokojny', text: 'Oczekiwania to nic złego. Pokazują, że kibicom zależy.', fans: 1 },
      { tone: 'pewny', text: 'Stawiam sobie wysokie cele. Kibice zasługują na ambitny klub.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Szanuję emocje kibiców i pamiętam o nich przy każdej decyzji.', fans: 1 },
    ],
  },
  {
    id: 'post-bigmatch-mentality', w: (c) => (c.derby || c.knockout ? 1.5 : 0.5), by: ['tygodnik', 'kanal', 'dziennik'],
    q: { neu: 'W ważnych meczach decyduje głowa. Jak pracuje pan nad mentalnością zawodników?', agr: 'W wielkich meczach tej drużynie brakuje charakteru. Skąd to się bierze?', pos: 'W kluczowych chwilach drużyna potrafi się zmobilizować. Jak się tego uczy?' },
    a: () => [
      { tone: 'spokojny', text: 'Zawodnik, który nie boi się popełnić błędu, gra lepiej. Nad tym pracujemy.', morale: 0.2 },
      { tone: 'pewny', text: 'Mamy w szatni ludzi z charakterem. W ważnych meczach to widać.', morale: 0.2, praise: 'process' },
      { tone: 'humor', text: 'Mentalność ćwiczymy jak mięśnie: powoli, z bólem, ale skutecznie.' },
    ],
  },
  {
    id: 'post-hardest-decision', w: () => 0.5, by: ['tygodnik', 'dziennik', 'klubowa'],
    q: { neu: 'Która decyzja była dziś dla pana najtrudniejsza?', agr: 'Żałuje pan którejś z dzisiejszych decyzji?', pos: 'Pana decyzje dziś się obroniły. Która była najbardziej ryzykowna?' },
    a: () => [
      { tone: 'spokojny', text: 'Każda zmiana to ryzyko. Staram się decydować na chłodno i potem nie żałować.' },
      { tone: 'pewny', text: 'Niczego nie żałuję. Decyzje podejmuję z pełnym przekonaniem.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Dylematy są zawsze. Dobrze mieć sztab, z którym można je przegadać.' },
    ],
  },
  {
    id: 'post-fairplay', w: (c) => (c.controversy ? 0 : 0.5), by: ['dziennik', 'klubowa', 'portal'],
    q: { neu: 'Jak ważne jest dla pana fair play? Rozmawia pan o tym z zawodnikami?', agr: 'Fair play to ładne hasło, ale czy w tej lidze nie wygrywa się cwaniactwem?', pos: 'Drużyna gra twardo, ale czysto. To efekt pana filozofii?' },
    a: () => [
      { tone: 'spokojny', text: 'Szacunek dla rywala to podstawa. Powtarzam to w szatni przy każdej okazji.', fans: 1, media: 1 },
      { tone: 'pewny', text: 'Wygrywać trzeba uczciwie. Inaczej zwycięstwo nie smakuje.', fans: 2 },
      { tone: 'humor', text: 'W szatni się lubimy, więc na boisku też staramy się być grzeczni. Przynajmniej przez większość meczu.' },
    ],
  },
  {
    id: 'post-longterm', w: (c) => ((c.boardTrust ?? 60) >= 60 ? 1 : (c.boardTrust ?? 60) >= 40 ? 0.5 : 0), by: ['dziennik', 'tygodnik', 'klubowa'],
    q: { neu: 'Widzi pan swoją przyszłość w tym klubie na dłużej?', agr: 'Jak długo wytrzyma pan w tym klubie, jeśli wyniki się nie poprawią?', pos: 'Klub i trener wyglądają na dobrane małżeństwo. Planuje pan zostać na lata?' },
    a: () => [
      { tone: 'spokojny', text: 'Czuję się tu dobrze i mam plan rozwoju drużyny. Czas pokaże, jak długo to potrwa.', board: 1 },
      { tone: 'pewny', text: 'Chcę zbudować coś trwałego. To nie jest projekt na jeden sezon.', board: 1, fans: 1 },
      { tone: 'humor', text: 'Dopóki w moim gabinecie będzie ciepła kawa, nigdzie się nie wybieram.' },
    ],
  },
  {
    id: 'post-defensive-line', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'Wysoko ustawiona linia obrony nie wystawia was na kontry?', agr: 'Wysoka linia obrony to proszenie się o kłopoty. Ma pan pomysł, jak to zabezpieczyć?', pos: 'Odważnie ustawiona obrona pozwala wam narzucać warunki. To pana znak firmowy?' },
    a: () => [
      { tone: 'spokojny', text: 'Ryzyko jest wpisane w ten styl. Gramy wysoko, więc musimy lepiej zabezpieczać przejścia.' },
      { tone: 'pewny', text: 'Nie zmienię filozofii przez jeden mecz. Gramy odważnie i akceptujemy to ryzyko.', fans: 1 },
      { tone: 'humor', text: 'Nasza linia obrony lubi wysokości. Czekam, aż sama poprosi o drabinę.' },
    ],
  },
  {
    id: 'post-season-end', w: (c) => (c.position && (c.tier ?? 1) <= 4 && c.roundsPlayed === 34 ? 10 : 0), by: ['dziennik', 'tygodnik', 'lokalne'],
    q: { neu: 'Sezon dobiegł końca. Jak go pan podsumuje?', agr: 'Sezon się skończył. Czy ma pan odwagę powiedzieć, że był udany?', pos: 'Za wami sezon, który kibice zapamiętają. Co było jego najjaśniejszym punktem?' },
    a: () => [
      { tone: 'spokojny', text: 'Teraz czas na odpoczynek i chłodną analizę. Wnioski wyciągniemy przed okresem przygotowawczym.', board: 1 },
      { tone: 'pewny', text: 'Za rok ta drużyna będzie jeszcze mocniejsza. Mam już plan na lato.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Dziękuję zawodnikom, sztabowi i kibicom. Były lepsze i gorsze chwile, ale przeszliśmy przez nie razem.', fans: 1, board: 1 },
    ],
  },
  {
    id: 'post-goalless', w: (c) => (c.gf === 0 && c.ga === 0 && !c.outcome ? 3 : 0), by: ['tabloid', 'portal', 'lokalne'],
    q: { neu: 'Bezbramkowy remis. Kibice mieli na co patrzeć?', agr: 'Dziewięćdziesiąt minut bez gola. Czy tak ma wyglądać futbol, za który ludzie płacą?', pos: 'Zero z tyłu to dobra wiadomość. Czego zabrakło z przodu?' },
    a: () => [
      { tone: 'spokojny', text: 'To był mecz taktyczny. Obie drużyny bardziej pilnowały, niż ryzykowały.' },
      { tone: 'dyplomatyczny', text: 'Rozumiem rozczarowanie kibiców. Musimy odważniej grać w ostatniej tercji.', fans: 1 },
      { tone: 'humor', text: 'Dla miłośników defensywy to był koncert. Dla reszty pewnie długi wieczór.' },
    ],
  },
  {
    id: 'post-halfway', w: (c) => (c.position && (c.tier ?? 1) <= 4 && c.roundsPlayed === 17 ? 6 : 0), by: ['dziennik', 'tygodnik', 'lokalne'],
    q: { neu: 'Półmetek sezonu. Jak ocenia pan pierwszą rundę?', agr: 'Połowa sezonu za wami i {pos}. miejsce. To wynik na miarę tej kadry?', pos: 'Pierwsza runda wypadła dobrze. Co było kluczem?' },
    a: () => [
      { tone: 'spokojny', text: 'Mamy materiał do analizy, dobre i złe momenty. Druga runda zacznie się od uczciwej oceny.', board: 1 },
      { tone: 'pewny', text: 'Druga runda będzie lepsza. Drużyna dopiero się rozkręca.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Oceny zostawiam zarządowi i kibicom. Ja widzę postęp i rzeczy do poprawy.', board: 1 },
    ],
  },
  {
    id: 'post-clean-sheet-keeper-credit', w: (c) => (c.ga === 0 && c.xgAgainst > 1 ? 3 : 0), by: ['tygodnik', 'lokalne', 'portal'],
    q: { neu: 'Rywal miał groźne sytuacje, a gola nie strzelił. To zasługa bramkarza?', agr: 'Czyste konto, ale z dużą dozą szczęścia. Nie boi się pan, że następnym razem to się zemści?', pos: 'Zero z tyłu mimo naporu rywala. Bramkarz był dziś bohaterem?' },
    a: () => [
      { tone: 'spokojny', text: 'Cała drużyna zostawiła zdrowie w polu karnym, a bramkarz dołożył swoje.', morale: 0.3 },
      { tone: 'pewny', text: 'Na to zero zapracowaliśmy. Potrafimy się bronić z głową.', morale: 0.2 },
      { tone: 'humor', text: 'Słupek i poprzeczka też grały dziś w naszych barwach. Dostaną premię.' },
    ],
  },
];
// Mecz o punkty (liga): w pucharach, sparingach i Superpucharze odpowiedzi nie mówią o punktach (docs/odprawy-kontekst.md)
const isLeagueCtx = (c) => ['ekstraklasa', 'liga1', 'liga2'].includes(c?.comp) || String(c?.comp ?? '').startsWith('liga3-');
// Pytania przed meczem (konferencja przedmeczowa, dzień przed meczem w prawdziwym kalendarzu)
const PRE_BANK = [
  {
    id: 'pre-expect', phase: 'pre', first: true, w: () => 5, by: ['dziennik', 'lokalne', 'portal'],
    q: (c) => (c.favourite ? { neu: 'Jesteście faworytem meczu z drużyną {opp}. Czego się pan spodziewa?', agr: 'Wszyscy oczekują zwycięstwa z drużyną {opp}. Udźwigniecie tę presję?' }
      : c.underdog ? { neu: 'Drużyna {opp} jest faworytem. Na co stać pana zespół?', agr: 'Czy z drużyną {opp} macie w ogóle szanse?', pos: 'Ostatnio gracie dobrze. Stać was na niespodziankę z drużyną {opp}?' }
        : { neu: 'Czego spodziewa się pan po meczu z drużyną {opp}?', agr: 'Kolejny mecz, który trzeba wygrać. Czuje pan presję?' }),
    a: (c) => [
      { tone: 'pewny', text: isLeagueCtx(c) ? 'Gramy o trzy punkty i wygramy ten mecz.' : c.comp === 'friendly' ? 'To sparing, ale wychodzimy, żeby wygrać.' : c.comp === 'super' ? 'Gramy o trofeum i wygramy ten mecz.' : 'Gramy o awans i wygramy ten mecz.', fans: 1, morale: 0.2, promise: 'winNext', h: { neu: '{coach} przed meczem: wygramy', agr: '{coach} zapowiada zwycięstwo. Trzymamy za słowo' } },
      { tone: 'spokojny', text: 'Szanujemy rywala, ale skupiamy się na sobie.', morale: 0.1 },
      { tone: 'dyplomatyczny', text: 'To będzie wyrównany mecz. Zdecydują detale.', fans: -1 },
    ],
  },
  {
    id: 'pre-opp', phase: 'pre', w: () => 3, by: ['tygodnik', 'portal', 'kanal'],
    q: (c) => (c.oppStar ? { neu: '{oppStar} jest w świetnej formie. Jak go zatrzymać?', agr: '{oppStar} rozbija każdą obronę. Ma pan na niego sposób?' } : { neu: 'Czym może was zaskoczyć drużyna {opp}?' }),
    a: () => [
      { tone: 'spokojny', text: 'Mamy plan. Szczegóły zostaną w szatni.' },
      { tone: 'pewny', text: 'Nikogo się nie boimy. To rywal powinien martwić się o nas.', fans: 1, media: -1, morale: 0.2, h: { neu: '{coach}: „Nikogo się nie boimy”', agr: '{coach} lekceważy rywala?' } },
      { tone: 'humor', text: 'Najbardziej obawiam się ich kucharza. Podobno świetnie gotuje.' },
    ],
  },
  {
    id: 'pre-lineup', phase: 'pre', w: () => 3, by: ['kanal', 'lokalne', 'portal'],
    q: (c) => (c.absent ? { neu: 'Jak drużyna poradzi sobie bez zawodnika, którym jest {absent}?', agr: 'Bez zawodnika, którym jest {absent}, ta drużyna gra o połowę słabiej. Ma pan plan B?' } : { neu: 'Czy szykuje pan zmiany w składzie?' }),
    sensitive: true,
    a: (c) => [
      { tone: 'spokojny', text: c.absent ? 'Mamy szeroką kadrę. Ktoś dostanie swoją szansę.' : 'Skład poznacie godzinę przed meczem.', morale: 0.1 },
      { tone: 'pewny', text: 'Kto wyjdzie na boisko, będzie gotowy. Ufam każdemu.', morale: 0.3 },
      { tone: 'humor', text: 'Skład podam państwu w zaklejonej kopercie. Otwarcie po meczu.' },
    ],
  },
  {
    id: 'pre-derby', phase: 'pre', w: (c) => (c.derby ? 9 : 0), by: ['lokalne', 'tabloid', 'portal'],
    q: { neu: 'Derby. Co powie pan kibicom przed tym meczem?', agr: 'W mieście mówi się tylko o derbach. Czy drużyna wytrzyma tę atmosferę?' },
    a: () => [
      { tone: 'pewny', text: 'Miasto będzie nasze. Obiecuję to kibicom.', fans: 3, media: -1, morale: 0.3, promise: 'winNext', h: { neu: '{coach} przed derbami: miasto będzie nasze', agr: '{coach} podgrzewa atmosferę przed derbami' } },
      { tone: 'spokojny', text: 'To wyjątkowy mecz, ale trzeba zachować chłodną głowę.', board: 1, morale: 0.1 },
      { tone: 'konfrontacyjny', text: 'Oni bardziej potrzebują tego meczu niż my.', fans: 2, h: { agr: '{coach} prowokuje przed derbami' } },
    ],
  },
  {
    id: 'pre-job', phase: 'pre', w: (c) => ((c.boardTrust ?? 60) < 40 ? 7 : 0), by: ['tabloid', 'kanal', 'dziennik'],
    q: { neu: 'Mówi się, że to mecz o pana posadę. Czuje pan presję?', agr: 'Podobno zarząd ma już następcę. To pana ostatni mecz?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Presja to część tej pracy. Myślę tylko o meczu.', board: 1, morale: 0.2 },
      { tone: 'pewny', text: 'Wygramy i temat się skończy.', fans: 1, morale: 0.3, promise: 'winNext', h: { neu: '{coach} odpowiada na pytania o posadę: wygramy', agr: '{coach} gra o posadę i obiecuje zwycięstwo' } },
      { tone: 'konfrontacyjny', text: 'Nie będę komentował plotek. Następne pytanie.', h: { agr: '{coach} nerwowy przed meczem o posadę' } },
    ],
  },
  {
    id: 'pre-crisis', phase: 'pre', w: (c) => (c.lossStreak >= 2 ? 6 : 0), by: ['dziennik', 'tabloid', 'lokalne'],
    q: { neu: 'Seria porażek. Co zmieni się w tym meczu?', agr: 'Kolejna porażka i robi się kryzys. Co pan zmienił w tygodniu?' },
    a: () => [
      { tone: 'spokojny', text: 'Przepracowaliśmy dobry tydzień. Wierzę w przełamanie.', morale: 0.3, praise: 'process' },
      { tone: 'pewny', text: 'Ta seria skończy się jutro.', fans: 1, morale: 0.3, promise: 'winNext' },
      { tone: 'dyplomatyczny', text: 'Szukamy rozwiązań. Nie ma jednej przyczyny.' },
    ],
  },
  {
    // faworyt po serii: ryzyko luzu (briefings.js COMPLACENCY), pytanie częściej
    id: 'pre-streak', phase: 'pre', w: (c) => (c.winStreak >= 3 ? 4 + (c.complacency ? 2 : 0) : 0), by: ['portal', 'lokalne', 'klubowa'],
    q: { neu: 'Seria zwycięstw. Nie boi się pan zadyszki?', pos: 'Drużyna jest na fali. Co jest jej siłą?' },
    a: () => [
      { tone: 'spokojny', text: 'Każdy mecz zaczyna się od zera. Tak to tłumaczę zawodnikom.', morale: 0.2 },
      { tone: 'pewny', text: 'Ta drużyna jest głodna. Seria będzie trwać.', fans: 1, morale: 0.2, praise: 'process' },
      { tone: 'humor', text: 'Zadyszkę to mam ja, po każdej konferencji.' },
    ],
  },
  {
    id: 'pre-referee', phase: 'pre', w: (c) => (c.refName ? 2 : 0), by: ['kanal', 'portal', 'tabloid'],
    q: { neu: 'Sędzią meczu będzie {ref}. Ma pan jakieś obawy?', agr: 'Sędzia {ref} nie miał ostatnio dobrej prasy. Boi się pan jego decyzji?' },
    sensitive: true,
    a: () => [
      { tone: 'dyplomatyczny', text: 'Nie oceniam sędziów przed meczem.', board: 1 },
      { tone: 'konfrontacyjny', text: 'Mam nadzieję, że tym razem gwizdek nie zdecyduje o wyniku.', fans: 2, board: -1, ref: 1, h: { agr: '{coach} uderza w sędziów jeszcze przed meczem', neu: '{coach} ostrzega przed sędzią' } },
      { tone: 'humor', text: 'Życzę mu nudnego wieczoru. To będzie znaczyło, że wszystko poszło dobrze.' },
    ],
  },
  {
    id: 'pre-tip', phase: 'pre', w: () => 2, by: ['kanal', 'portal', 'lokalne'],
    q: { neu: 'Na koniec poproszę o typ na mecz.' },
    a: () => [
      { tone: 'pewny', text: 'Wygramy 2:0.', fans: 1, promise: 'winNext', h: { neu: '{coach} typuje: 2:0 dla nas' } },
      { tone: 'spokojny', text: 'Nie typuję. Zostawiam to bukmacherom.' },
      { tone: 'humor', text: 'Typuję, że ktoś strzeli gola. Albo i nie.' },
    ],
  },
  // ---- Dec 16, 2026: rozszerzenie banku (70 przedmeczowych)
  // ---------- dom, wyjazd, kibice
  {
    id: 'pre-away-trip', w: (c) => (!c.userHome && !c.neutral ? 1.5 : 0), by: ['lokalne', 'portal', 'kanal'],
    q: { neu: 'Jedziecie na mecz z drużyną {opp} na jej stadionie. Jak drużyna znosi wyjazdy?', agr: 'Czy poza własnym stadionem drużyna gra z takim samym przekonaniem?', pos: 'Na wyjazdach potraficie być groźni. Na czym polega ten sekret?' },
    a: () => [
      { tone: 'spokojny', text: 'Wyjazd zmienia otoczenie, ale nie plan. Przygotowujemy się tak samo jak przed meczem u siebie.', morale: 0.1 },
      { tone: 'pewny', text: 'Gdzie gramy, tam walczymy o swoje. Adres nie ma znaczenia.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Autokar mamy wygodny. Gorzej, że kierowca puszcza wyłącznie disco polo.' },
    ],
  },
  {
    id: 'pre-home-crowd', w: (c) => (c.userHome && !c.neutral ? 1.5 : 0), by: ['klubowa', 'lokalne', 'portal'],
    q: { neu: 'Gracie u siebie. Ile znaczy dla was własny stadion?', agr: 'Czy własny stadion nadal jest dla was atutem? Rywale przyjeżdżają tu bez kompleksów.', pos: 'Kibice robią u siebie świetną atmosferę. Liczy pan na nich jutro?' },
    a: () => [
      { tone: 'spokojny', text: 'Własny stadion pomaga, ale trzeba to jeszcze zamienić na wynik.', fans: 1 },
      { tone: 'pewny', text: 'Rywal przyjedzie do nas i zobaczy, jak wygląda prawdziwa atmosfera.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Doping to nasz dwunasty zawodnik. Chcemy mu się odwdzięczyć grą.', fans: 1 },
    ],
  },
  {
    id: 'pre-fans-expect', w: (c) => ((c.fansMood ?? 55) >= 65 ? 2 : 0), by: ['klubowa', 'lokalne', 'portal'],
    q: { neu: 'Kibice są w świetnych nastrojach. To dodatkowa odpowiedzialność?', agr: 'Trybuny uwierzyły w sukces. Nie boi się pan, że oczekiwania urosły za bardzo?', pos: 'Atmosfera wokół klubu jest znakomita. Jak zamierza ją pan utrzymać?' },
    a: () => [
      { tone: 'spokojny', text: 'Cieszy mnie to, ale każdy mecz zaczyna się od pracy, nie od nastrojów.', fans: 1, morale: 0.1 },
      { tone: 'pewny', text: 'Kibice dostaną od nas to, co lubią najbardziej: walkę i gole.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Takie wsparcie to wielka wartość. Nie chcemy go zmarnować.', fans: 1 },
    ],
  },
  {
    id: 'pre-fans-whistle', w: (c) => ((c.fansMood ?? 55) >= 32 && (c.fansMood ?? 55) < 45 ? 3 : 0), by: ['tabloid', 'lokalne', 'kanal'],
    q: { neu: 'Atmosfera wokół klubu jest napięta. Jak odbudować zaufanie kibiców?', agr: 'Ostatnio z trybun słychać było gwizdy. Spodziewa się pan ich także jutro?', pos: 'Trybuny są wymagające, ale wciąż przychodzą. Co chce pan im powiedzieć?' },
    a: () => [
      { tone: 'spokojny', text: 'Rozumiem emocje. Zaufanie odbudujemy grą, nie słowami.', fans: 1, morale: 0.1 },
      { tone: 'pewny', text: 'Wrócimy na właściwe tory i kibice znowu będą z nas dumni.', fans: 1, morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Kibic ma prawo gwizdać. My mamy prawo nie zwracać na to uwagi i grać swoje.', fans: -2, h: { agr: '{coach} o gwizdach kibiców: gramy swoje' } },
    ],
  },
  // ---------- kadra i zdrowie
  {
    id: 'pre-fit-squad', w: (c) => (c.absent ? 0 : 1), by: ['kanal', 'lokalne', 'dziennik'],
    q: { neu: 'Czy na jutrzejszy mecz ma pan do dyspozycji całą kadrę?', agr: 'Krążą słuchy o drobnych urazach na treningach. Czegoś pan nie ukrywa?', pos: 'Wygląda na to, że wszyscy są zdrowi. Ma pan klęskę urodzaju?' },
    a: () => [
      { tone: 'spokojny', text: 'Sztab medyczny robi swoje. Nikogo nie wystawię, jeśli nie będzie w pełni gotowy.', morale: 0.1 },
      { tone: 'pewny', text: 'Wszyscy są gotowi i walczą o miejsce w składzie. Lepiej być nie może.', morale: 0.2 },
      { tone: 'humor', text: 'Klęska urodzaju to najprzyjemniejszy ból głowy, jaki może mieć trener.' },
    ],
  },
  {
    id: 'pre-star-fitness', w: (c) => (c.rumour ? 1 : 0), by: ['kanal', 'portal', 'dziennik'],
    q: (c) => {
      const n = c.rumour?.name;
      return n ? { neu: `Czy ${n} jest w pełni sił przed tym meczem?`, agr: `${n} gra niemal wszystko. Nie przesadza pan z jego eksploatacją?` }
        : { neu: 'Czy najważniejsi zawodnicy są w pełni sił przed tym meczem?', agr: 'Liderzy drużyny grają niemal wszystko. Nie przesadza pan z ich eksploatacją?' };
    },
    a: () => [
      { tone: 'spokojny', text: 'Obciążenia każdego zawodnika mamy pod kontrolą. Dane z treningów nie budzą obaw.', morale: 0.1 },
      { tone: 'pewny', text: 'To profesjonalista. Gdy trzeba, da z siebie wszystko.', morale: 0.2, player: { who: 'rumour', d: 0.2 } },
      { tone: 'humor', text: 'On szybciej biegnie na trening niż ja na konferencję.' },
    ],
  },
  // ---------- rozgrywki
  {
    id: 'pre-playoff', w: (c) => (String(c.comp ?? '').startsWith('playoff') ? 8 : 0), by: ['dziennik', 'lokalne', 'tabloid'],
    q: { neu: 'Baraże. Jeden mecz może zdecydować o całym sezonie. Jak przygotować głowy zawodników?', agr: 'Cały sezon pracy i wszystko może przepaść w jeden wieczór. Drużyna udźwignie tę stawkę?', pos: 'Drużyna zasłużyła na grę o najwyższą stawkę. Czuje pan, że to jej moment?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Mówię zawodnikom, żeby nie myśleli o stawce, tylko o kolejnym zadaniu na boisku.', morale: 0.3 },
      { tone: 'pewny', text: 'Jesteśmy gotowi. Ten sezon skończy się dla nas dobrze.', fans: 2, morale: 0.3, promise: 'winNext', h: { neu: '{coach} przed barażem: sezon skończy się dobrze', agr: '{coach} obiecuje sukces w barażu' } },
      { tone: 'dyplomatyczny', text: 'W barażach decydują nerwy i detale. Szanujemy rywala i skupiamy się na sobie.' },
    ],
  },
  {
    id: 'pre-cup-tie', w: (c) => (c.comp === 'pp' ? 4 : 0), by: ['dziennik', 'portal', 'lokalne'],
    q: { neu: 'Puchar Polski. Jak ważny jest dla pana ten mecz?', agr: 'W pucharze faworyci regularnie się potykają. Nie boi się pan sensacji?', pos: 'Puchar to najkrótsza droga do trofeum. To cel na ten sezon?' },
    a: () => [
      { tone: 'spokojny', text: 'Puchar jest ważny, ale idziemy runda po rundzie.', board: 1 },
      { tone: 'pewny', text: 'Chcemy zajść jak najdalej. Nie traktujemy pucharu jak przerwy od ligi.', fans: 2, morale: 0.2 },
      { tone: 'humor', text: 'Puchar lubi zaskakiwać. Mam nadzieję, że tym razem zaskoczy rywala, nie nas.' },
    ],
  },
  {
    id: 'pre-cup-rotation', w: (c) => (c.comp === 'pp' ? 3 : 0), by: ['kanal', 'lokalne', 'tygodnik'],
    q: { neu: 'W pucharze zagrają rezerwowi czy najsilniejszy skład?', agr: 'Wystawi pan rezerwowych w pucharze? Kibice odbiorą to jako brak szacunku.' },
    a: () => [
      { tone: 'spokojny', text: 'Wystawię skład, który da nam największą szansę na awans.', morale: 0.1 },
      { tone: 'pewny', text: 'Szansę dostaną ci, którzy na nią zasłużyli. Rotacja nie osłabi drużyny.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Skład podyktują terminarz i zdrowie zawodników. Liga też jest ważna.' },
    ],
  },
  {
    id: 'pre-europe', w: (c) => (c.comp === 'uefa' ? 6 : 0), by: ['dziennik', 'tygodnik', 'klubowa'],
    q: (c) => ({ neu: 'Mecz w europejskich pucharach. Co oznacza dla klubu?', agr: 'Polskie kluby zwykle szybko żegnają się z Europą. Co zrobicie inaczej?', pos: c.userHome ? 'Europejski wieczór na własnym stadionie. To najważniejszy moment sezonu?' : 'Europejski wyjazd to wielka przygoda. Jak drużyna na nią czeka?' }),
    a: () => [
      { tone: 'spokojny', text: 'To duże wydarzenie, ale gramy swoją piłkę. Szanujemy rywala i rozgrywki.', board: 1, fans: 1 },
      { tone: 'pewny', text: 'Wychodzimy z szacunkiem, ale bez kompleksów. Stać nas na dobry wynik.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Europa to nauka i doświadczenie. Chcemy zbierać je krok po kroku.', board: 1 },
    ],
  },
  // ---------- tabela i zarząd
  {
    id: 'pre-relegation', w: (c) => (c.position && c.relegationFrom && c.position < c.relegationFrom && c.position >= c.relegationFrom - 3 && (c.roundsPlayed ?? 0) >= 6 ? 4 : 0), by: ['tabloid', 'lokalne', 'dziennik'],
    q: { neu: 'Jesteście na {pos}. miejscu, tuż nad strefą spadkową. Jak to wpływa na drużynę?', agr: 'Jeszcze jedna porażka i możecie spaść pod kreskę. To mecz o być albo nie być?', pos: 'Drużyna z każdym meczem pewniej walczy o utrzymanie. Co ją napędza?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Wiemy, w jakiej jesteśmy sytuacji. Mecz po meczu wyjdziemy z niej.', board: 1, morale: 0.2 },
      { tone: 'pewny', text: 'Nie ma mowy o spadku. Ta drużyna ma jakość, żeby się utrzymać.', fans: 1, morale: 0.3, praise: 'result' },
      { tone: 'konfrontacyjny', text: 'Nie skreślajcie nas przed czasem. Zostało jeszcze dużo meczów.', fans: 1, board: -1 },
    ],
  },
  {
    id: 'pre-chasing', w: (c) => (c.position >= 4 && c.position <= 6 && (c.roundsPlayed ?? 0) >= 8 ? 2 : 0), by: ['dziennik', 'tygodnik', 'portal'],
    q: { neu: 'Jesteście na {pos}. miejscu, tuż za podium. Ten mecz może was do niego przybliżyć?', agr: 'Ciągle tuż za czołówką. Ta drużyna potrafi zrobić ostatni krok?', pos: 'Drużyna coraz śmielej puka do czołówki. Czuje pan, że podium jest w zasięgu?' },
    a: () => [
      { tone: 'spokojny', text: 'Na tabelę spojrzymy na koniec sezonu. Teraz liczy się najbliższy mecz.', board: 1, morale: 0.1 },
      { tone: 'pewny', text: 'Chcemy być w czołówce i będziemy o to walczyć w każdym meczu.', fans: 2, morale: 0.2 },
      { tone: 'humor', text: 'Podium widać stąd bardzo dobrze. Teraz trzeba tylko wejść po schodach.' },
    ],
  },
  {
    id: 'pre-table-mid', w: (c) => (c.position && c.relegationFrom && c.position > 6 && c.position < c.relegationFrom - 3 && (c.roundsPlayed ?? 0) >= 8 ? 1.5 : 0), by: ['lokalne', 'portal', 'tygodnik'],
    q: { neu: 'Środek tabeli. To miejsce zadowala klub?', agr: 'Środek stawki to przeciętność. Kiedy zobaczymy większe ambicje?' },
    a: () => [
      { tone: 'spokojny', text: 'Chcemy iść w górę. Każdy punkt nas przybliża.', board: 1, morale: 0.1 },
      { tone: 'pewny', text: 'Tę drużynę stać na więcej i to udowodnimy.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Budujemy zespół, a wynik przyjdzie z czasem. Patrzę dalej niż na jedną kolejkę.', board: 1 },
    ],
  },
  {
    id: 'pre-board-goal', w: (c) => (c.goalText && c.goalTarget && c.position && (c.roundsPlayed ?? 0) >= 5 && c.position <= c.goalTarget ? 2 : 0), by: ['dziennik', 'lokalne', 'tygodnik'],
    q: { neu: 'Zarząd oczekuje: {goal}. Na razie jesteście na kursie. Co może was z niego zepchnąć?', agr: 'Cel zarządu, czyli {goal}, wygląda dziś realnie. Nie boi się pan, że drużyna osiądzie na laurach?' },
    a: () => [
      { tone: 'spokojny', text: 'Cel jest jasny i pracujemy nad nim systematycznie. Nic się jeszcze nie wydarzyło.', board: 1, morale: 0.1 },
      { tone: 'pewny', text: 'Zrealizujemy ten cel. Każdy mecz to krok w dobrą stronę.', fans: 1, board: 1, morale: 0.2, promise: 'goal' },
      { tone: 'dyplomatyczny', text: 'Z zarządem rozmawiam regularnie. Obie strony widzą to samo.', board: 2 },
    ],
  },
  {
    id: 'pre-board-pressure', w: (c) => ((c.boardTrust ?? 60) >= 40 && (c.boardTrust ?? 60) < 55 ? 2 : 0), by: ['tabloid', 'dziennik', 'kanal'],
    q: { neu: 'Zarząd ma wobec pana duże oczekiwania. Jak pan to znosi?', agr: 'Zarząd czeka na wyniki. Ile jeszcze ma wobec pana cierpliwości?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Zarząd i ja mamy ten sam cel. Pracujemy razem.', board: 1, morale: 0.1 },
      { tone: 'pewny', text: 'Wyniki będą moją odpowiedzią. Nie potrzebuję innych argumentów.', fans: 1, morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Takie pytania zostawiam plotkarzom. Ja prowadzę drużynę.', board: -1, h: { agr: '{coach} ucina pytania o zaufanie zarządu' } },
    ],
  },
  {
    id: 'pre-board-trust', w: (c) => ((c.boardTrust ?? 60) >= 75 ? 1.5 : 0), by: ['klubowa', 'dziennik', 'lokalne'],
    q: { neu: 'Zarząd mocno panu ufa. Co to zmienia w pracy?', pos: 'Wsparcie zarządu jest duże. Daje to większy komfort przed meczem?' },
    a: () => [
      { tone: 'spokojny', text: 'Zaufanie to zobowiązanie. Staram się je spłacać codzienną pracą.', board: 1 },
      { tone: 'pewny', text: 'Ten komfort pozwala mi myśleć o długim terminie, nie tylko o najbliższej kolejce.', board: 1, morale: 0.2 },
      { tone: 'humor', text: 'Gdy zarząd mi ufa, mogę spokojnie spać. Czasem nawet do szóstej rano.' },
    ],
  },
  // ---------- przygotowanie i rywal
  {
    id: 'pre-set-pieces', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'Stałe fragmenty mogą rozstrzygnąć ten mecz. Jak je przygotowaliście?', agr: 'Przy stałych fragmentach w waszym polu karnym bywa nerwowo. Poprawiliście to w tym tygodniu?', pos: 'Stałe fragmenty to wasza broń. Szykujecie coś nowego?' },
    a: () => [
      { tone: 'spokojny', text: 'Poświęciliśmy temu sporo czasu w tygodniu. Zobaczymy, jak zadziała.', morale: 0.1 },
      { tone: 'pewny', text: 'Mamy kilka wariantów, które rywal zobaczy po raz pierwszy.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Rzuty rożne ćwiczyliśmy tak długo, że zawodnikom śnią się po nocach.' },
    ],
  },
  {
    id: 'pre-self-review', w: () => 0.5, by: ['tygodnik', 'portal', 'kanal'],
    q: { neu: 'Ile czasu poświęciliście na analizę własnych błędów z ostatniego meczu?', agr: 'Czy wyciągnęliście wnioski z poprzedniego meczu, czy znowu zobaczymy te same błędy?' },
    a: () => [
      { tone: 'spokojny', text: 'Każdy mecz rozkładamy na części. Zawodnicy dostali klipy z sytuacjami do poprawy.', morale: 0.1 },
      { tone: 'pewny', text: 'Wnioski są wyciągnięte. Tych błędów jutro nie powtórzymy.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Najwięcej uczymy się z gorszych fragmentów gry. Nie wstydzimy się ich analizować.' },
    ],
  },
  {
    id: 'pre-coach-duel', w: () => 1, by: ['dziennik', 'tygodnik', 'portal'],
    q: { neu: 'Mecz z drużyną {opp} to także pojedynek trenerów. Spodziewa się pan szachów na ławkach?', agr: 'Mówi się, że trener drużyny {opp} ma patent na pana zespół. Co pan na to?', pos: 'Lubi pan taktyczne pojedynki z doświadczonymi szkoleniowcami?' },
    a: () => [
      { tone: 'dyplomatyczny', text: 'Mam szacunek dla jego pracy, ale jutro liczy się tylko boisko.', fans: -1, media: 1 },
      { tone: 'pewny', text: 'To sprawdzian dla nas obu. Wolę ten pojedynek wygrać, niż się w nim kłaniać.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Po meczu chętnie wypiję z nim kawę. Przed meczem nie podam mu nawet cukru.' },
    ],
  },
  {
    id: 'pre-opp-weakness', w: () => 1, by: ['tygodnik', 'portal', 'lokalne'],
    q: { neu: 'Gdzie widzi pan słabe punkty drużyny {opp}?', agr: 'Znalazł pan słabe punkty drużyny {opp} czy liczycie tylko na jej błędy?', pos: 'Podobno analiza rywala trwała cały tydzień. Znaleźliście lukę, którą chcecie wykorzystać?' },
    a: () => [
      { tone: 'spokojny', text: 'Każda drużyna ma słabsze strony. Swoje spostrzeżenia zostawię dla zawodników.' },
      { tone: 'pewny', text: 'Wiemy, gdzie uderzyć. Rywal przekona się o tym jutro.', morale: 0.2, media: -1 },
      { tone: 'dyplomatyczny', text: 'Wolę mówić o naszych mocnych stronach niż o słabościach rywala. To kwestia szacunku.' },
    ],
  },
  {
    id: 'pre-opp-weak', w: (c) => (c.favourite ? 3 : 0), by: ['tabloid', 'dziennik', 'lokalne'],
    q: { neu: 'Jesteście faworytem. Nie zlekceważycie rywala?', agr: 'Na papierze rywal jest słabszy. Nie wyjdziecie na boisko zbyt rozluźnieni?' },
    a: () => [
      { tone: 'spokojny', text: 'Rywal zasługuje na pełny szacunek. Wychodzimy skoncentrowani od pierwszej minuty.', morale: 0.1 },
      { tone: 'pewny', text: 'Jesteśmy mocniejsi, ale musimy to potwierdzić na boisku.', fans: 1, morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Rolę faworyta przypisali nam inni. Zagramy swoje i zobaczymy.', fans: 1, media: -1 },
    ],
  },
  {
    id: 'pre-underdog-hope', w: (c) => (c.underdog ? 3 : 0), by: ['lokalne', 'portal', 'tygodnik'],
    q: { neu: 'Jesteście outsiderem. Mniejsza presja to dla was atut?', agr: 'Rola outsidera to wygodna wymówka na wypadek porażki?', pos: 'Lubicie mecze, w których nikt na was nie stawia?' },
    a: () => [
      { tone: 'spokojny', text: 'Rola outsidera nam nie przeszkadza. Zagramy swoje.', morale: 0.2 },
      { tone: 'pewny', text: 'Już nie raz sprawialiśmy niespodzianki. Jutro będzie kolejna.', fans: 2, morale: 0.3, promise: 'winNext', h: { neu: '{coach} zapowiada niespodziankę', agr: '{coach} obiecuje sensację. Trzymamy za słowo' } },
      { tone: 'humor', text: 'Dobrze, że nikt od nas nic nie wymaga. W ciszy przygotowaliśmy coś ciekawego.' },
    ],
  },
  // ---------- szatnia, ludzie
  {
    id: 'pre-youth', w: () => 1, by: ['lokalne', 'klubowa', 'tygodnik'],
    q: { neu: 'Zobaczymy w składzie młodych zawodników z akademii?', agr: 'Młodzież dostaje za mało szans. Kiedy to się zmieni?', pos: 'Młodzi coraz śmielej wchodzą do składu. Jakie ma pan plany wobec talentów?' },
    a: () => [
      { tone: 'spokojny', text: 'Młodzi dostają minuty wtedy, gdy trening pokazuje, że są gotowi.', morale: 0.1 },
      { tone: 'pewny', text: 'Jeśli ktoś gra dobrze, jego wiek mnie nie interesuje.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Młodzież to przyszłość klubu, ale wprowadzam ją z głową.', board: 1 },
    ],
  },
  {
    id: 'pre-ritual', w: () => 0.5, by: ['klubowa', 'lokalne', 'portal'],
    q: { neu: 'Ma pan jakieś przedmeczowe rytuały?', agr: 'W tak ważnym okresie jest jeszcze miejsce na przesądy?', pos: 'Kibice pytają o pana przesądy. Zdradzi pan coś?' },
    a: () => [
      { tone: 'spokojny', text: 'Żadnych rytuałów. Tylko rutyna: analiza, trening i dobry sen.' },
      { tone: 'pewny', text: 'Moim rytuałem jest przygotowanie. Reszta to dodatki.', morale: 0.1 },
      { tone: 'humor', text: 'Do szatni zawsze wchodzę prawą nogą. Lewą wychodzę, gdy przegramy.', media: 1 },
    ],
  },
  {
    id: 'pre-team-talk', w: () => 1, by: ['klubowa', 'lokalne', 'dziennik'],
    q: { neu: 'Co powie pan zawodnikom w szatni tuż przed wyjściem na boisko?', agr: 'Czy po ostatnich tygodniach tę drużynę da się jeszcze poruszyć słowami?', pos: 'Drużyna jest w dobrym nastroju. Trzeba ją w ogóle motywować?' },
    a: () => [
      { tone: 'spokojny', text: 'Krótko: róbcie swoje i grajcie odważnie. Długie przemowy zostawiam filmom.', morale: 0.2 },
      { tone: 'pewny', text: 'Powiem im, że są lepsi, niż sami myślą.', morale: 0.3, praise: 'result' },
      { tone: 'dyplomatyczny', text: 'To zostanie między mną a zawodnikami. Szatnia ma swoje tajemnice.', media: -1, morale: 0.1 },
    ],
  },
  {
    id: 'pre-morale', w: () => 1, by: ['lokalne', 'dziennik', 'portal'],
    q: { neu: 'Jakie nastroje panują w drużynie przed tym meczem?', agr: 'Ponoć w ostatnich dniach nie brakowało w szatni nerwów. Zawodnicy są gotowi mentalnie?', pos: 'Na treningach widać uśmiechy. To zasługa trenera?' },
    a: () => [
      { tone: 'spokojny', text: 'Nastroje są robocze. Każdy wie, co ma zrobić, i to mi wystarcza.', morale: 0.2 },
      { tone: 'pewny', text: 'Ta drużyna jest głodna gry. Jutro to zobaczycie.', morale: 0.3 },
      { tone: 'konfrontacyjny', text: 'Na anonimowe doniesienia nie odpowiadam. Drużyna jest skupiona.', media: -1 },
    ],
  },
  {
    id: 'pre-training-week', w: () => 0.5, by: ['tygodnik', 'lokalne', 'klubowa'],
    q: { neu: 'Jak wyglądał mijający tydzień treningowy?', agr: 'Ponoć treningi w tym tygodniu nie wyglądały najlepiej. Drużyna jest gotowa?', pos: 'Podobno treningi stały na wysokim poziomie. Co udało się najbardziej?' },
    a: () => [
      { tone: 'spokojny', text: 'Tydzień był solidny. Wszyscy pracowali, nikt się nie oszczędzał.', morale: 0.2 },
      { tone: 'pewny', text: 'Najlepszy tydzień od dawna. Zawodnicy są głodni.', morale: 0.3 },
      { tone: 'humor', text: 'Treningi były tak intensywne, że fizjoterapeuta poprosił o urlop.' },
    ],
  },
  // ---------- taktyka
  {
    id: 'pre-formation', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'W jakim ustawieniu zagracie? Będzie coś nowego?', agr: 'Wasze ustawienie jest przewidywalne. Zmieni pan coś?', pos: 'Wasz styl jest ceniony. Utrzymacie go w tym meczu?' },
    a: () => [
      { tone: 'spokojny', text: 'Ustawienie dopasujemy do rywala i do tego, kto będzie zdrowy.' },
      { tone: 'pewny', text: 'Nie zmieniam tego, co działa. Gramy swoje i to my dyktujemy warunki.', morale: 0.2 },
      { tone: 'humor', text: 'Ustawienie narysowałem na serwetce. Jeśli jej nie zgubię, będzie dobrze.' },
    ],
  },
  {
    id: 'pre-style-attack', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'Zamierza pan postawić na ofensywny futbol?', agr: 'Wasza gra jest zbyt zachowawcza. Kibice chcą goli!', pos: 'Gracie ofensywnie i widowiskowo. To stały plan?' },
    a: () => [
      { tone: 'spokojny', text: 'Gramy tak, jak wymaga tego mecz. Czasem trzeba zaatakować, czasem przeczekać.', morale: 0.1 },
      { tone: 'pewny', text: 'Kibice zobaczą ofensywną piłkę. Obiecuję to.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Kluczem jest równowaga między atakiem a obroną. Szukam jej w każdym meczu.' },
    ],
  },
  {
    id: 'pre-style-defence', w: (c) => (c.underdog ? 2 : 0), by: ['kanal', 'tygodnik', 'tabloid'],
    q: { neu: 'Przeciwko mocniejszemu rywalowi postawi pan na defensywę?', agr: 'Autobus zaparkowany przed bramką? Tak chce pan zagrać z faworytem?', pos: 'Potraficie się bronić i groźnie kontrować. To przepis na faworyta?' },
    a: () => [
      { tone: 'spokojny', text: 'Solidna defensywa to fundament. Z niej wyrastają kontrataki.', morale: 0.1 },
      { tone: 'pewny', text: 'Żadnego autobusu. Zagramy mądrze i odważnie.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Autobus mamy w klubie, ale kierowca jeszcze nie wrócił z urlopu.' },
    ],
  },
  {
    id: 'pre-pressing', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'Zagracie wysokim pressingiem czy raczej poczekacie na rywala?', agr: 'Pressing w waszym wykonaniu bywa dziurawy. Zawodnicy mają siłę, żeby go utrzymać przez cały mecz?' },
    a: () => [
      { tone: 'spokojny', text: 'Wysokość pressingu dostosujemy do fazy meczu. To praca całej drużyny.', morale: 0.1 },
      { tone: 'pewny', text: 'Będziemy wysoko i agresywnie. Rywal nie złapie oddechu.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Pressing to tylko jedno z narzędzi. Mamy plany na różne fazy meczu.' },
    ],
  },
  {
    id: 'pre-counter', w: () => 0.5, by: ['tygodnik', 'portal', 'kanal'],
    q: { neu: 'Jak zabezpieczycie się przed kontratakami rywala?', agr: 'Przy ataku całą drużyną zostawiacie dużo miejsca z tyłu. Nie boi się pan kontr?' },
    a: () => [
      { tone: 'spokojny', text: 'Kontra zaczyna się od straty piłki. Pracowaliśmy nad ustawieniem w przejściu.', morale: 0.1 },
      { tone: 'pewny', text: 'Asekurację mamy dobrą. Rywal musiałby się bardzo postarać.', morale: 0.2 },
      { tone: 'humor', text: 'Dobry kontratak to sztuka. Wolę ją podziwiać w wykonaniu moich zawodników.' },
    ],
  },
  {
    id: 'pre-weather', w: (c) => (['11', '12', '01', '02', '03'].includes(monthOf(c)) ? 1 : 0), by: ['lokalne', 'portal', 'kanal'],
    q: { neu: 'O tej porze roku pogoda bywa kapryśna. Brał pan to pod uwagę w przygotowaniach?', agr: 'Zimno, ciężkie boisko i loteria. Nie boi się pan, że warunki zdecydują o wyniku?', pos: 'Drużyna dobrze znosi trudne warunki. To przewaga w tej części sezonu?' },
    a: () => [
      { tone: 'spokojny', text: 'Warunki są takie same dla obu drużyn. Dostosujemy się.' },
      { tone: 'pewny', text: 'Lubimy trudne warunki. Charakter da nam przewagę.', morale: 0.2, praise: 'process' },
      { tone: 'humor', text: 'Mamy rękawiczki, ciepłe kurtki i dobre humory. Czego więcej trzeba?' },
    ],
  },
  {
    id: 'pre-pitch', w: (c) => (!c.userHome && !c.neutral ? 0.5 : 0), by: ['kanal', 'lokalne', 'tabloid'],
    q: { neu: 'Zagracie na obcym boisku. Sprawdzaliście, jak wygląda murawa?', agr: 'Mówi się, że murawa na tym stadionie nie jest w najlepszym stanie. Jak to wpłynie na grę?' },
    a: () => [
      { tone: 'spokojny', text: 'Murawa jest, jaka jest. Musimy się do niej przystosować.' },
      { tone: 'pewny', text: 'Na każdej trawie da się grać w piłkę. Jakość i tak się obroni.', morale: 0.2 },
      { tone: 'konfrontacyjny', text: 'Jeśli o wyniku ma decydować stan boiska, to zła wiadomość dla futbolu.', fans: 1, media: -1 },
    ],
  },
  {
    id: 'pre-super', w: (c) => (c.comp === 'super' ? 7 : 0), by: ['dziennik', 'portal', 'klubowa'],
    q: { neu: 'Superpuchar otwiera sezon. Traktuje pan ten mecz jak walkę o trofeum czy jak sprawdzian?', agr: 'Superpuchar to dla wielu tylko mecz towarzyski z pucharem w tle. Pan też tak to widzi?', pos: 'Sezon może zacząć się od trofeum. Jak bardzo drużyna tego chce?' },
    a: () => [
      { tone: 'spokojny', text: 'To trofeum i tak do niego podchodzimy. Przy okazji zobaczę, gdzie jesteśmy po przygotowaniach.', board: 1 },
      { tone: 'pewny', text: 'Każde trofeum się liczy. Chcemy zacząć sezon od pucharu w gablocie.', fans: 2, morale: 0.2 },
      { tone: 'humor', text: 'W gablocie jest jeszcze miejsce. Sprawdzałem rano.' },
    ],
  },
  {
    id: 'pre-hostile-stadium', w: (c) => (!c.userHome && !c.neutral ? 1 : 0), by: ['tabloid', 'kanal', 'lokalne'],
    q: { neu: 'Kibice gospodarzy potrafią być głośni. Jak przygotowaliście na to zawodników?', agr: 'Wyjazd na ten stadion to dla wielu drużyn piekło. Wasi zawodnicy wytrzymają?' },
    a: () => [
      { tone: 'spokojny', text: 'Rozmawialiśmy o tym. Zawodnicy wiedzą, czego się spodziewać.', morale: 0.1 },
      { tone: 'pewny', text: 'Lubimy gwizdy. To dodatkowa motywacja.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Mamy zapas zatyczek do uszu. Kierownik drużyny kupił je hurtem.' },
    ],
  },
  {
    id: 'pre-season-opener', w: (c) => (isLeagueComp(c) && (c.roundsPlayed ?? 0) === 0 ? 6 : 0), by: ['dziennik', 'tygodnik', 'lokalne'],
    q: { neu: 'Pierwsza kolejka nowego sezonu. Z jakim nastawieniem wchodzicie w rozgrywki?', agr: 'Po okresie przygotowawczym kibice czekają na konkrety. Drużyna jest naprawdę gotowa?', pos: 'Okres przygotowawczy wypadł obiecująco. Na co stać tę drużynę w nowym sezonie?' },
    a: () => [
      { tone: 'spokojny', text: 'Przepracowaliśmy dobre lato. Teraz czas sprawdzić to w meczach o stawkę.', morale: 0.2 },
      { tone: 'pewny', text: 'Jesteśmy gotowi. Chcemy od pierwszej kolejki pokazać, gdzie jest nasze miejsce.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Pierwszy mecz niczego nie przesądzi. Sezon to maraton, nie sprint.', board: 1 },
    ],
  },
  // ---------- forma
  {
    id: 'pre-mood-after-draw', w: (c) => ((c.last5 ?? []).slice(-1)[0] === 'R' ? 2 : 0), by: ['dziennik', 'portal', 'lokalne'],
    q: { neu: 'Ostatni mecz zakończył się remisem. Czego zabrakło do zwycięstwa?', agr: 'Znowu remis. Ta drużyna potrafi jeszcze wygrywać?' },
    a: () => [
      { tone: 'spokojny', text: 'Remis to nie tragedia. Pracowaliśmy w tygodniu nad skutecznością.', morale: 0.1 },
      { tone: 'pewny', text: 'Teraz zrobimy ten krok, którego ostatnio zabrakło.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Z tamtego meczu wyciągnęliśmy wnioski. Nie wszystko było złe.' },
    ],
  },
  {
    id: 'pre-bounce-back', w: (c) => (c.lossStreak === 1 ? 3 : 0), by: ['kanal', 'dziennik', 'portal'],
    q: { neu: 'Po porażce ten mecz to test charakteru. Jak drużyna go zda?', agr: 'Ostatnia porażka nie wyglądała dobrze. Zespół się podniesie?' },
    a: () => [
      { tone: 'spokojny', text: 'Porażki się zdarzają. Liczy się reakcja i na nią czekam.', morale: 0.2 },
      { tone: 'pewny', text: 'Odpowiemy w najlepszy możliwy sposób, czyli zwycięstwem.', fans: 1, morale: 0.3, promise: 'winNext' },
      { tone: 'dyplomatyczny', text: 'Przeanalizowaliśmy błędy i skupiamy się na rozwiązaniach.' },
    ],
  },
  {
    id: 'pre-winning-habit', w: (c) => ((c.last5 ?? []).filter((r) => r === 'W').length >= 3 && (c.winStreak ?? 0) < 3 ? 2 : 0), by: ['klubowa', 'portal', 'tygodnik'],
    q: { neu: 'Ostatnie tygodnie przyniosły sporo zwycięstw. Co się zmieniło w drużynie?', pos: 'Drużyna wygrywa regularnie. Jaka jest recepta?' },
    a: () => [
      { tone: 'spokojny', text: 'Powtarzalność na treningach i dyscyplina na boisku. Nic więcej.', morale: 0.2 },
      { tone: 'pewny', text: 'Wiara w siebie to nasz największy kapitał.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Niczego nie ruszam. Nawet skarpetek, w których siedziałem na ławce.' },
    ],
  },
  {
    id: 'pre-h2h', w: () => 0.5, by: ['tygodnik', 'dziennik', 'lokalne'],
    q: { neu: 'Wraca pan pamięcią do poprzednich meczów z drużyną {opp}? Coś z nich wynika na jutro?', agr: 'Czy wyciągnęliście wnioski z poprzednich spotkań z drużyną {opp}, czy znowu zaczniecie od zera?' },
    a: () => [
      { tone: 'spokojny', text: 'Historia nie gra. Każdy mecz zaczyna się od 0:0.' },
      { tone: 'pewny', text: 'Mamy swoje wnioski z tamtych meczów i wiemy, co poprawić.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Pamiętam wszystko, ale nie powiem, co. To też jest taktyka.' },
    ],
  },
  {
    id: 'pre-neutral', w: (c) => (c.neutral ? 4 : 0), by: ['dziennik', 'portal', 'lokalne'],
    q: { neu: 'Zagracie na neutralnym stadionie. Czy to zmienia przygotowania?', agr: 'Na neutralnym terenie nie ma już wymówek. Kto przegra, ten nie będzie miał alibi?', pos: 'Duży stadion i wyjątkowa oprawa. Jak drużyna czeka na taki wieczór?' },
    a: () => [
      { tone: 'spokojny', text: 'Obejrzeliśmy stadion i boisko. Reszta to zwykłe przygotowanie do meczu.', morale: 0.1 },
      { tone: 'pewny', text: 'Takie mecze się pamięta przez lata. Moi zawodnicy na nie zasłużyli.', fans: 1, morale: 0.3 },
      { tone: 'dyplomatyczny', text: 'Neutralny teren to równe szanse dla obu stron. Zdecyduje boisko.' },
    ],
  },
  // ---------- derby, media, wizerunek
  {
    id: 'pre-derby-rival-talk', w: (c) => (c.derby ? 4 : 0), by: ['tabloid', 'lokalne', 'kanal'],
    q: { neu: 'W obozie rywala mówią, że to dla nich najważniejszy mecz sezonu. Jak pan to skomentuje?', agr: 'Trener drużyny {opp} już zapowiada zwycięstwo w derbach. Pana odpowiedź?' },
    a: () => [
      { tone: 'spokojny', text: 'Niech mówią, co chcą. My odpowiemy na boisku.', morale: 0.1 },
      { tone: 'pewny', text: 'Takie słowa tylko nas nakręcają. Zobaczymy jutro, kto miał rację.', fans: 2, morale: 0.3 },
      { tone: 'humor', text: 'Dobrze, że ktoś jeszcze tak przeżywa piłkę. Szkoda tylko, że zawczasu.' },
    ],
  },
  {
    id: 'pre-derby-security', w: (c) => (c.derby ? 2 : 0), by: ['lokalne', 'dziennik', 'portal'],
    q: { neu: 'Derby budzą emocje, także te trudniejsze. Jak pan patrzy na kwestię bezpieczeństwa na trybunach?', agr: 'Przy derbach zawsze jest ryzyko burd. Boi się pan, że emocje wymkną się spod kontroli?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Apeluję o rozsądek. Derby to święto, nie pole bitwy.', board: 1, fans: 1 },
      { tone: 'dyplomatyczny', text: 'Bezpieczeństwo to sprawa klubu i służb. Ja skupiam się na boisku.', board: 1 },
      { tone: 'pewny', text: 'Nasi kibice będą dopingować, a nie rozrabiać. Znam ich.', fans: 1 },
    ],
  },
  {
    id: 'pre-young-coach', w: (c) => ((c.coachMedia ?? 50) < 40 ? 2 : 0), by: ['tabloid', 'kanal', 'dziennik'],
    q: { neu: 'Niektórzy twierdzą, że brakuje panu doświadczenia na tym poziomie. Co pan na to?', agr: 'Krytycy mówią, że to nie jest trener na tę ligę. Odpowie pan im?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Doświadczenie zdobywa się codziennie. Z każdym meczem jestem lepszym trenerem.', media: 1 },
      { tone: 'pewny', text: 'Oceniajcie mnie po wynikach. Resztę zostawiam.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Każdy kiedyś zaczynał. Nawet ci, którzy dziś mnie pouczają.' },
    ],
  },
  {
    id: 'pre-prestige-big', w: (c) => ((c.prestige ?? 5) >= 8 ? 1.5 : 0), by: ['dziennik', 'tygodnik', 'tabloid'],
    q: { neu: 'Klub o takiej renomie musi grać o najwyższe cele. Czuje pan tę odpowiedzialność?', agr: 'Wielki klub, a gra pozostawia wiele do życzenia. Ten ciężar pana nie przerasta?' },
    a: () => [
      { tone: 'spokojny', text: 'Praca w klubie z tradycją to przywilej i obowiązek. Jedno idzie w parze z drugim.', board: 1 },
      { tone: 'pewny', text: 'Wielkie kluby wygrywają. Tego chcemy i tego będziemy pilnować.', fans: 2, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Oczekiwania są wysokie i tak ma być. Pracuję nad tym każdego dnia.', board: 1 },
    ],
  },
  {
    id: 'pre-small-club', w: (c) => ((c.prestige ?? 5) <= ({ 1: 5, 2: 4, 3: 3 }[c.tier] ?? 2) ? 1.5 : 0), by: ['lokalne', 'portal', 'tygodnik'],
    q: { neu: 'Macie mniejszy budżet niż większość rywali. Jak to nadrabiacie?', agr: 'Brak pieniędzy to wygodna wymówka? Rywale też mają swoje problemy.', pos: 'Klub bez wielkich pieniędzy, a drużyna potrafi wygrywać. Jaka jest tajemnica?' },
    a: () => [
      { tone: 'spokojny', text: 'Budżet to ograniczenie, ale organizacja i charakter zmniejszają różnice.', morale: 0.1 },
      { tone: 'pewny', text: 'Pieniądze nie biegają po boisku. Gramy sercem i głową.', fans: 2, morale: 0.2, praise: 'process' },
      { tone: 'humor', text: 'Budżet mamy skromny, za to apetyty spore. Na razie to wystarcza.' },
    ],
  },
  {
    id: 'pre-media-attention', w: (c) => (c.derby || c.comp === 'uefa' || c.neutral ? 1.5 : 0.5), by: ['tabloid', 'portal', 'kanal'],
    q: { neu: 'Wokół meczu jest duże zainteresowanie mediów. Nie przeszkadza to drużynie?', agr: 'Media rozdmuchują ten mecz do rangi finału. Pan też tak to widzi?' },
    a: () => [
      { tone: 'spokojny', text: 'Zainteresowanie mediów jest naturalne. Trzymamy się swojej rutyny.' },
      { tone: 'pewny', text: 'Skoro ludzie chcą oglądać, to dobrze. Dostaną widowisko.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Gdybym dostawał złotówkę za każdą taką konferencję, kupiłbym napastnika.' },
    ],
  },
  {
    id: 'pre-star-dependence', w: (c) => (c.rumour ? 1 : 0), by: ['tygodnik', 'kanal', 'portal'],
    q: (c) => {
      const n = c.rumour?.name;
      return n ? { neu: `Czy drużyna nie jest za bardzo zależna od tego, jak zagra ${n}?`, agr: `Gdy ${n} ma słabszy dzień, cała drużyna gra słabiej. Jak to zmienić?`, pos: `${n} ciągnie grę, ale inni też dorastają do swoich ról. Widzi pan, że ciężar się rozkłada?` }
        : { neu: 'Czy drużyna nie jest za bardzo zależna od jednego zawodnika?', agr: 'Gdy lider ma słabszy dzień, cała drużyna gra słabiej. Jak to zmienić?' };
    },
    a: () => [
      { tone: 'spokojny', text: 'Na boisku jest jedenastu zawodników. Każdy wie, za co odpowiada.', morale: 0.1 },
      { tone: 'pewny', text: 'Mamy kilku piłkarzy, którzy potrafią przejąć mecz. Rywal się o tym przekona.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Cieszę się, że mamy takiego zawodnika, ale budujemy drużynę, nie teatr jednego aktora.', player: { who: 'rumour', d: -0.2 } },
    ],
  },
  {
    id: 'pre-new-signing', w: (c) => (['07', '08', '09', '02', '03'].includes(monthOf(c)) ? 1 : 0), by: ['klubowa', 'lokalne', 'portal'],
    q: { neu: 'Zawodnicy, którzy dołączyli w okienku, są już gotowi do gry od pierwszej minuty?', agr: 'Wzmocnienia miały podnieść poziom, a efektów na razie nie widać. Gdzie jest problem?', pos: 'Nowi zawodnicy szybko wkomponowali się w drużynę. Jak pan to ocenia?' },
    a: () => [
      { tone: 'spokojny', text: 'Adaptacja wymaga czasu. Idzie to w dobrym kierunku.', morale: 0.1 },
      { tone: 'pewny', text: 'To dobrzy piłkarze. Już teraz podnoszą poziom treningów i konkurencji.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Każdemu daję czas. Nie będę wystawiał ocen po kilku tygodniach.' },
    ],
  },
  // ---------- formacje i zawodnicy
  {
    id: 'pre-bench-depth', w: () => 0.5, by: ['lokalne', 'kanal', 'tygodnik'],
    q: { neu: 'Jak ocenia pan jakość waszej ławki rezerwowych?', agr: 'Ławka jest za krótka. Kadra wytrzyma cały sezon?' },
    a: () => [
      { tone: 'spokojny', text: 'Ławka jest szersza, niż się wydaje. Wielu zawodników czeka na swoją szansę.', morale: 0.1 },
      { tone: 'pewny', text: 'Rezerwowi często decydują o wyniku. Mamy takich zawodników.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Każdy trener chciałby mieć więcej jakości. Pracuję z tym, co mam.' },
    ],
  },
  {
    id: 'pre-goalkeeper', w: () => 0.5, by: ['tygodnik', 'portal', 'kanal'],
    q: { neu: 'Jak ocenia pan formę bramkarzy przed tym meczem?', agr: 'Pozycja bramkarza budzi ostatnio dyskusje. Rozważa pan zmianę w bramce?', pos: 'Bramkarz robi świetne wrażenie. To najpewniejszy punkt drużyny?' },
    a: () => [
      { tone: 'spokojny', text: 'Mam zaufanie do swoich bramkarzy. Konkurencja między nimi jest zdrowa.', morale: 0.2 },
      { tone: 'pewny', text: 'Ten, kto stanie w bramce, zasłużył na to. Obaj są w dobrej formie.', morale: 0.3 },
      { tone: 'humor', text: 'Bramkarzom nie mówi się przed meczem, że mają mało pracy. To przynosi pecha.' },
    ],
  },
  {
    id: 'pre-striker-drought', w: (c) => (winlessRun(c) >= 3 ? 1.5 : 0), by: ['tabloid', 'kanal', 'portal'],
    q: { neu: 'Napastnicy mają ostatnio problem ze skutecznością. Pracowaliście nad tym?', agr: 'Brak goli to wasz największy kłopot. Co pan z tym zrobił w tym tygodniu?' },
    a: () => [
      { tone: 'spokojny', text: 'Sytuacje tworzymy, trzeba je wykorzystać. W tygodniu dużo ćwiczyliśmy wykończenie.', morale: 0.1 },
      { tone: 'pewny', text: 'Gole przyjdą. Napastnik, który raz złapie rytm, robi różnicę.', morale: 0.3 },
      { tone: 'humor', text: 'Moi napastnicy celują tak długo, że w końcu muszą trafić.' },
    ],
  },
  {
    id: 'pre-defence', w: () => 0.5, by: ['tygodnik', 'portal', 'kanal'],
    q: { neu: 'Jak wygląda sytuacja w linii obrony przed tym meczem?', agr: 'Obrona gubi się w kluczowych momentach. Naprawiliście to?' },
    a: () => [
      { tone: 'spokojny', text: 'Bronią wszyscy zawodnicy, nie tylko obrońcy. Poprawiamy detale.', morale: 0.1 },
      { tone: 'pewny', text: 'Mamy solidnych obrońców. Rywal nie będzie miał łatwo.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Błędy zdarzają się każdemu. Ważne, że wyciągamy z nich wnioski.' },
    ],
  },
  {
    id: 'pre-midfield', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'Środek pola często rozstrzyga mecze. Jak chcecie go wygrać?', agr: 'Środek pomocy to wasza słabość. Rywal przejmie kontrolę?' },
    a: () => [
      { tone: 'spokojny', text: 'Kontrola środka to klucz. Mamy sposób, żeby ją zdobyć.', morale: 0.1 },
      { tone: 'pewny', text: 'Nasi pomocnicy są szybcy i przebojowi. Rywal poczuje to na własnej skórze.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Środek pola to serce drużyny, a serce mamy duże.' },
    ],
  },
  {
    id: 'pre-wings', w: () => 0.5, by: ['tygodnik', 'kanal', 'lokalne'],
    q: { neu: 'Gra skrzydłami będzie waszym atutem w tym meczu?', agr: 'Wasze skrzydła są nieskuteczne. Nie warto zmienić sposobu ataku?' },
    a: () => [
      { tone: 'spokojny', text: 'Gra skrzydłami to część naszego planu, ale nie jedyna.', morale: 0.1 },
      { tone: 'pewny', text: 'Mamy szybkich zawodników na bokach. Narobią sporo zamieszania.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Jeśli rywal zamknie środek, to świetnie. Skrzydła będą wolne.' },
    ],
  },
  {
    id: 'pre-fitness-level', w: () => 0.5, by: ['tygodnik', 'lokalne', 'dziennik'],
    q: { neu: 'Jak ocenia pan przygotowanie fizyczne drużyny przed tym meczem?', agr: 'W końcówkach meczów drużynie brakuje tlenu. Wytrzyma pełne dziewięćdziesiąt minut?' },
    a: () => [
      { tone: 'spokojny', text: 'Obciążenia dobieramy na bieżąco. Zawodnicy są świeży.', morale: 0.1 },
      { tone: 'pewny', text: 'Fizycznie jesteśmy mocni. Wytrzymamy tempo do ostatniego gwizdka.', morale: 0.2 },
      { tone: 'humor', text: 'Nasz trener przygotowania fizycznego nie potrzebuje gwizdka. Wystarczy mu jedno spojrzenie.' },
    ],
  },
  {
    id: 'pre-referee-style', w: (c) => (c.refName ? 1 : 0), by: ['kanal', 'tygodnik', 'lokalne'],
    q: { neu: 'Rozmawia pan z zawodnikami o tym, jak sędzia {ref} prowadzi mecze?', agr: 'Sędzia {ref} uchodzi za arbitra, który łatwo sięga po kartki. Przestrzegł pan zawodników?' },
    sensitive: true,
    a: () => [
      { tone: 'spokojny', text: 'Zawodnicy wiedzą, że każdy sędzia ma swój styl. Dostosujemy się.' },
      { tone: 'dyplomatyczny', text: 'Szanuję pracę arbitrów. Skupiamy się na grze, nie na ich decyzjach.', board: 1 },
      { tone: 'humor', text: 'Prosiłem zawodników tylko o jedno: żeby z sędzią rozmawiali grzecznie i krótko.' },
    ],
  },
  // ---------- etap sezonu
  {
    id: 'pre-decisive-match', w: (c) => ((c.roundsPlayed ?? 0) >= 24 && c.position && c.position <= 4 ? 3 : 0), by: ['dziennik', 'tygodnik', 'tabloid'],
    q: { neu: 'Decydująca faza sezonu. Ten mecz może przesądzić o wiele?', agr: 'Teraz każdy punkt jest na wagę złota. Utrzyma pan nerwy na wodzy?' },
    a: () => [
      { tone: 'spokojny', text: 'Najważniejsza jest rutyna. Robimy swoje i zobaczymy, co z tego wyjdzie.', morale: 0.1 },
      { tone: 'pewny', text: 'Takie mecze się lubi. Jesteśmy gotowi na wielkie emocje.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'To kolejny mecz. Nie podgrzewam atmosfery, bo to nikomu nie pomaga.' },
    ],
  },
  {
    id: 'pre-early-season', w: (c) => (isLeagueComp(c) && (c.roundsPlayed ?? 0) >= 1 && (c.roundsPlayed ?? 0) <= 5 ? 2 : 0), by: ['tygodnik', 'dziennik', 'lokalne'],
    q: { neu: 'To początek sezonu. Drużyna złapała już właściwy rytm?', agr: 'Pierwsze kolejki obnażyły słabości drużyny. Zdąży je pan naprawić?', pos: 'Udany start sezonu. Co w okresie przygotowawczym zrobiło różnicę?' },
    a: () => [
      { tone: 'spokojny', text: 'Mamy jeszcze dużo pracy, ale kierunek jest dobry.', morale: 0.1 },
      { tone: 'pewny', text: 'Przygotowania dały efekt. Drużyna jest w dobrej dyspozycji.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Wnioski wyciągniemy po kilku kolejnych meczach. Teraz za wcześnie na oceny.' },
    ],
  },
  {
    id: 'pre-winter-break', w: (c) => (isLeagueComp(c) && String(c.date ?? '').slice(5) >= '11-15' ? 2 : 0), by: ['tygodnik', 'lokalne', 'dziennik'],
    q: { neu: 'Przerwa zimowa jest blisko. Co chce pan jeszcze osiągnąć przed nią?', agr: 'Runda jesienna dobiega końca. Uda się jeszcze coś uratować przed zimą?' },
    a: () => [
      { tone: 'spokojny', text: 'Chcemy zebrać jak najwięcej punktów, a potem spokojnie przeanalizować rundę.', board: 1 },
      { tone: 'pewny', text: 'Zakończymy rundę dobrym akcentem i wejdziemy w zimę w dobrych nastrojach.', fans: 1, morale: 0.2 },
      { tone: 'humor', text: 'Przed przerwą marzę tylko o jednym: żeby w szatni wreszcie naprawili ogrzewanie.' },
    ],
  },
  {
    id: 'pre-end-season', w: (c) => ((c.roundsPlayed ?? 0) >= 27 && !(c.position && c.position <= 4) ? 2 : 0), by: ['dziennik', 'tygodnik', 'lokalne'],
    q: { neu: 'Sezon wchodzi w ostatnią fazę. Drużyna ma jeszcze siły?', agr: 'Końcówka sezonu często obnaża braki w kadrze. Was też to czeka?' },
    a: () => [
      { tone: 'spokojny', text: 'Dbamy o regenerację i świeżość. Końcówkę chcemy zagrać na wysokim poziomie.', morale: 0.1 },
      { tone: 'pewny', text: 'Nikt tu nie myśli o urlopie. Walczymy do ostatniej kolejki.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'O sile decydują nogi i głowa. Jedno i drugie kontrolujemy na bieżąco.' },
    ],
  },
  // ---------- cele, zagrożenia, plan
  {
    id: 'pre-minimal-goal', w: () => 0.5, by: ['dziennik', 'portal', 'lokalne'],
    q: { neu: 'Co będzie dla pana sukcesem w tym meczu?', agr: 'Remis w tym meczu pana zadowoli?' },
    a: () => [
      { tone: 'spokojny', text: 'Dobra gra, dużo walki i wynik, który da nam spokój.', morale: 0.1 },
      { tone: 'pewny', text: 'Tylko zwycięstwo. Innych scenariuszy nie biorę pod uwagę.', fans: 1, morale: 0.2, promise: 'winNext' },
      { tone: 'dyplomatyczny', text: 'Wynik zależy od wielu rzeczy. Zrobimy wszystko, żeby był dobry.' },
    ],
  },
  {
    id: 'pre-no-fear', w: () => 0.5, by: ['tabloid', 'portal', 'kanal'],
    q: { neu: 'Co w grze własnej drużyny niepokoi pana przed tym meczem?', agr: 'Gdzie widzi pan największą słabość swojej drużyny?' },
    a: () => [
      { tone: 'spokojny', text: 'Koncentracja w końcówkach. Pracowaliśmy nad tym przez cały tydzień.' },
      { tone: 'pewny', text: 'Jedynym zagrożeniem jesteśmy my sami. Jeśli zagramy swoje, damy radę.', morale: 0.2 },
      { tone: 'humor', text: 'Niepokoi mnie tylko, że kierownik drużyny znowu zapomni kluczy do szatni.' },
    ],
  },
  {
    id: 'pre-key-battle', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'Gdzie rozstrzygnie się ten mecz? Które pojedynki będą kluczowe?', agr: 'Rywal wygląda mocniej w kilku strefach boiska. Gdzie upatruje pan szansy?' },
    a: () => [
      { tone: 'spokojny', text: 'W takich meczach liczą się detale. Mamy plan na kluczowe pojedynki.' },
      { tone: 'pewny', text: 'Chcemy wygrać każdy pojedynek. Jesteśmy na to gotowi.', morale: 0.2 },
      { tone: 'humor', text: 'Rozstrzygnie się tam, gdzie będzie piłka. Tego jestem pewien.' },
    ],
  },
  {
    id: 'pre-uefa-balance', w: (c) => (c.comp === 'uefa' ? 3 : 0), by: ['tygodnik', 'dziennik', 'lokalne'],
    q: { neu: 'Za kilka dni gracie w lidze. Myśli pan już o rotacji po tym meczu?', agr: 'Polskie kluby często płacą za Europę punktami w lidze. Nie boi się pan tego?', pos: 'Szeroka kadra pozwala grać na dwóch frontach. Jak rozplanował pan najbliższe dni?' },
    a: () => [
      { tone: 'spokojny', text: 'Najpierw ten mecz, potem regeneracja. Skład na ligę ustalimy po badaniach.', morale: 0.1 },
      { tone: 'pewny', text: 'Ta drużyna udźwignie grę co trzy dni. Po to budowaliśmy szeroką kadrę.', fans: 1, morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Liga i puchary są tak samo ważne. Będę szukał równowagi, choć łatwo nie będzie.', board: 1 },
    ],
  },
  {
    id: 'pre-formation-change', w: (c) => ((c.lossStreak ?? 0) >= 1 ? 1.5 : 0), by: ['tygodnik', 'kanal', 'dziennik'],
    q: { neu: 'Rozważa pan zmianę ustawienia po ostatnim wyniku?', agr: 'Obecna taktyka nie działa. Zmieni ją pan czy będzie trwał przy swoim?' },
    a: () => [
      { tone: 'spokojny', text: 'Analizuję wszystko, także ustawienie. Decyzja zapadnie po ostatnim treningu.', morale: 0.1 },
      { tone: 'pewny', text: 'Wierzę w swoją koncepcję. Zmiany będą, ale ewolucyjne.', morale: 0.2 },
      { tone: 'dyplomatyczny', text: 'Nie ma złotej zasady. Dostosowuję się do tego, czego wymaga sytuacja.' },
    ],
  },
  {
    id: 'pre-tactical-surprise', w: () => 0.5, by: ['tygodnik', 'kanal', 'portal'],
    q: { neu: 'Przygotował pan jakąś taktyczną niespodziankę?', agr: 'Rywal zna was na pamięć. Zdołacie go jeszcze czymś zaskoczyć?' },
    a: () => [
      { tone: 'spokojny', text: 'Kilka drobnych zmian będzie. Jakich, tego dziś nie powiem.' },
      { tone: 'pewny', text: 'Rywal może się zdziwić. Mamy przygotowany plan B i plan C.', morale: 0.2 },
      { tone: 'humor', text: 'Największą niespodzianką będzie to, że zagramy dobrze.' },
    ],
  },
  {
    id: 'pre-record', w: (c) => ((c.winStreak ?? 0) >= 5 ? 3 : 0) + (c.complacency && (c.winStreak ?? 0) >= 3 ? 2 : 0), by: ['portal', 'klubowa', 'tygodnik'],
    q: { neu: 'Po {winStreak} wygranych z rzędu kibice zaczynają marzyć. Jak pan studzi nastroje?', pos: 'Seria robi wrażenie w całej lidze. Pozwala pan zawodnikom cieszyć się tą chwilą?' },
    a: () => [
      { tone: 'spokojny', text: 'Patrzymy na najbliższy mecz, nie na licznik zwycięstw.', morale: 0.1 },
      { tone: 'pewny', text: 'Nie zamierzam niczego studzić. Ta drużyna zasłużyła na marzenia.', fans: 2, morale: 0.2 },
      { tone: 'humor', text: 'Nastroje studzę zimnym prysznicem po treningu. Działa na wszystkich.' },
    ],
  },
  {
    id: 'pre-winless', w: (c) => (winlessRun(c) >= 3 && (c.lossStreak ?? 0) < 2 ? 3 : 0), by: ['tabloid', 'kanal', 'dziennik'],
    q: { neu: 'Od kilku meczów czekacie na zwycięstwo. Co musi się zmienić?', agr: 'Kolejne mecze bez wygranej. Drużyna zapomniała, jak się wygrywa?', pos: 'Drużyna nie przegrywa seryjnie, ale brakuje wygranej. Czuć, że przełamanie jest blisko?' },
    a: () => [
      { tone: 'spokojny', text: 'Gramy przyzwoicie, brakuje kropki nad i. Ona przyjdzie.', morale: 0.2 },
      { tone: 'pewny', text: 'Przełamanie przyjdzie jutro.', fans: 1, morale: 0.3, promise: 'winNext', h: { neu: '{coach}: „Przełamanie przyjdzie jutro”', agr: '{coach} zapowiada koniec serii bez wygranej' } },
      { tone: 'dyplomatyczny', text: 'Wiemy, że to za mało jak na nasze możliwości. Nie szukamy wymówek.' },
    ],
  },
];
// Pytania z banku pomeczowego, które pasują też przed meczem
const BOTH = new Set(['form', 'skipped', 'promise-season', 'board-goal', 'fans', 'rumour', 'table-top', 'table-bottom']);
const BY_ID = new Map([OPENING, ...BANK, ...PRE_BANK].map((q) => [q.id, q]));
/** Id wszystkich pytań (testy banku). */
export function questionIds() { return [...BY_ID.keys()]; }
/** Surowe odpowiedzi pytania w kontekście c (z polami skutków, np. praise; testy). */
export function answerDefs(id, c) { return BY_ID.get(id)?.a(c) ?? []; }

function seasonPromiseBroken(c) {
  const p = c.promises?.find((x) => x.kind === 'season' || x.kind === 'goal');
  if (!p || !c.position || (c.roundsPlayed ?? 0) < 10) return false;
  return c.position > (p.target ?? 1) + (p.kind === 'season' ? 3 : 2);
}

// ================================================================ Konferencja

function fill(text, c, extra = {}) {
  const promise = c.promises?.find((x) => x.kind === 'season' || x.kind === 'goal');
  const vars = {
    star: c.star?.name, worst: c.worst?.name, red: c.redUser?.name, inj: c.injured?.name, rumour: c.rumour?.name,
    opp: c.oppName, ref: c.refName ?? '', lossStreak: c.lossStreak, winStreak: c.winStreak, pos: c.position, goal: c.goalText,
    ambition: ambition(c).text, promise: promise?.text, coach: c.coach ?? 'Trener', oppStar: c.oppStar ?? '', absent: c.absent ?? '', ...extra,
  };
  return String(text).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}

function questionText(def, c) {
  const v = typeof def.q === 'function' ? def.q(c) : def.q;
  const key = c.climate === 'agresywna' ? 'agr' : c.climate === 'pozytywna' ? 'pos' : 'neu';
  return fill(v[key] ?? v.neu, c);
}

function answersOf(def, c) {
  const list = def.a(c).map((a) => ({ ...a, text: fill(a.text, c) }));
  if (def.sensitive && !list.some((a) => a.tone === 'bezkomentarza')) list.push({ ...NO_COMMENT });
  return list.map((a, i) => ({ i, tone: a.tone, toneLabel: TONES[a.tone].label, text: a.text }));
}

function makeQuestion(def, c, j) {
  return { id: def.id, by: j, text: questionText(def, c), answers: answersOf(def, c), follow: !!def.follow };
}

/**
 * Otwiera konferencję. ctx: kontekst meczu (pressCtx w matchday.js), state: game.press, climateRes: pickClimate(...).
 * Zwraca obiekt sesji (JSON): klimat, rzecznik, sala, kolejka pytań, odpowiedzi.
 */
export function openConference(ctx, state = {}, climateRes = null, seed = 'konferencja', phase = 'post') {
  const cr = climateRes ?? pickClimate(ctx, state, seed);
  const climate = cr.climate;
  const rng = new Rng(`${seed}|sala`);
  const c = { ...ctx, climate, promises: state.promises ?? [], lastMode: state.last?.mode ?? null, rumourRoll: rng.chance(0.3), overpraise: overpraiseOf(state) };
  const room = roomPreview(climate, ctx);
  const officer = pressOfficer(ctx);
  const pre = phase === 'pre';
  const n = climate === 'agresywna' ? 4 : 3; // [SZAC]
  // Wybór pytań: ważony, bez powtórzeń; klimat wzmacnia tematy trudne albo przyjazne
  const harsh = new Set(['job', 'board-goal', 'fans', 'rumour', 'red', 'promise-broken', 'promise-season', 'skipped', 'streak-loss', 'loss-heavy', 'win-lucky', 'referee']);
  harsh.add('pre-job'); harsh.add('pre-crisis'); harsh.add('pre-referee');
  const recent = new Set((state.asked ?? []).slice(-12));
  const soft = new Set(['star', 'win-big', 'win-key', 'streak-win', 'promise-kept', 'fans-thanks', 'table-top', 'injury', 'pre-streak', 'pre-tip']);
  const SCORELINE = new Set(['win-key', 'win-big', 'win-lucky', 'draw', 'loss-why', 'loss-heavy', 'loss-unlucky']);
  // Pytania o to, co naprawdę zdarzyło się w tym klubie (decyzja eksperta, Dec 16, 2026): ×1,5, żeby 140 nowych pytań ogólnych nie zdominowało ich.
  // Bez pytań o tabelę i ranking UEFA: mówią o punktach, a w meczu pucharowym punktów nie ma (test press.test.mjs, pucharowy); ranking ma już wagę 3
  const CONTEXT = new Set(['streak-loss', 'streak-win', 'referee', 'red', 'star', 'rumour', 'injury', 'job', 'board-goal', 'fans', 'promise-kept', 'promise-season', 'fans-thanks', 'post-low-block', 'post-shots', 'post-counter', 'post-keeper', 'post-striker', 'pre-job', 'pre-crisis', 'pre-referee', 'pre-streak']);
  const ko = !pre && koCtx(c);
  const weight = (d) => {
    if (ko && SCORELINE.has(d.id)) return 0;
    let w = d.w(c);
    if (!w) return 0;
    if (climate === 'agresywna' && harsh.has(d.id)) w *= 1.5;
    if (climate === 'pozytywna' && soft.has(d.id)) w *= 1.5;
    if (CONTEXT.has(d.id)) w *= 1.5; // [SZAC] pytania z kontekstu meczu i klubu
    if (recent.has(d.id)) w *= 0.15; // pytanie z ostatnich konferencji rzadziej (różnorodność, src/match/press.js nextPressState)
    return w;
  };
  const bank = pre ? [...PRE_BANK, ...BANK.filter((d) => BOTH.has(d.id))] : BANK;
  let pool = bank.filter((d) => !d.follow && weight(d) > 0);
  const picked = [];
  while (picked.length < n && pool.length) {
    const d = rng.weighted(pool, weight);
    picked.push(d);
    pool = pool.filter((x) => x !== d);
  }
  // Pytanie o wynik pada zawsze i jako pierwsze (tak jest w prawdziwej sali), reszta wg wagi
  const RESULT = pre ? new Set(['pre-expect', 'pre-derby']) : new Set(['win-key', 'win-big', 'win-lucky', 'draw', 'loss-why', 'loss-heavy', 'loss-unlucky', 'derby',
    'ko-trophy', 'ko-final-lost', 'ko-shootout', 'ko-adv', 'ko-out', 'ko-promoted', 'ko-leg1']);
  if (!picked.some((d) => RESULT.has(d.id))) {
    const best = bank.filter((d) => RESULT.has(d.id) && weight(d) > 0).sort((a, b) => weight(b) - weight(a))[0];
    if (best) picked.splice(Math.max(0, picked.length - 1), 1, best);
  }
  picked.sort((a, b) => (RESULT.has(b.id) - RESULT.has(a.id)) || weight(b) - weight(a));
  const used = new Set();
  const queue = picked.map((d) => {
    const j = room.find((r) => d.by.includes(r.id) && !used.has(r.id)) ?? room.find((r) => !used.has(r.id)) ?? room[0];
    used.add(j.id);
    return makeQuestion(d, c, j);
  });
  const opening = pre ? [] : [{ ...makeQuestion(OPENING, c, null), officer: true }];
  const intro = pre ? `Dzień dobry, zapraszamy na konferencję przed meczem z drużyną ${ctx.oppName ?? 'rywala'}.`
    : ctx.neutral ? 'Dzień dobry, zaczynamy. Zapraszam, panie trenerze.'
      : ctx.userHome ? 'Trener gości już za nami. Teraz trener gospodarzy, zapraszam.'
        : 'Dzień dobry. Zgodnie ze zwyczajem zaczynamy od trenera gości.';
  return {
    v: 1, phase, climate, climateRes: { climate, probs: cr.probs, reasons: cr.reasons },
    officer, room, intro: `${intro} Mamy czas na ${queue.length} ${plural(queue.length, 'pytanie', 'pytania', 'pytań')}.`,
    ctx: c, queue: [...opening, ...queue], idx: 0, answers: [], followUps: 0, maxJournalist: 5, done: false, walkedOut: false,
  };
}

/** Bieżące pytanie (albo null po zakończeniu). */
export function currentQuestion(conf) {
  return conf && !conf.done ? conf.queue[conf.idx] ?? null : null;
}

/** Liczba pytań dziennikarzy (bez słowa wstępnego) i numer bieżącego. */
export function progress(conf) {
  const total = conf.queue.filter((q) => !q.officer).length;
  const asked = conf.queue.slice(0, conf.idx + 1).filter((q) => !q.officer).length;
  return { total, current: Math.min(asked, total), last: conf.idx === conf.queue.length - 1 };
}

/**
 * Odpowiedź na bieżące pytanie (indeks odpowiedzi). Zwraca NOWĄ sesję. Mocna odpowiedź może wywołać dopytanie
 * tego samego dziennikarza (najwyżej 2 dopytania i 5 pytań od dziennikarzy łącznie).
 */
export function answerQuestion(conf, answerIdx) {
  const q = currentQuestion(conf);
  if (!q) return conf;
  const def = BY_ID.get(q.id);
  const all = def.a(conf.ctx);
  const raw = all[answerIdx] ?? (def.sensitive && answerIdx === all.length ? NO_COMMENT : all[0]);
  const rec = { q: q.id, by: q.by?.id ?? null, i: answerIdx, tone: raw.tone, text: fill(raw.text, conf.ctx), question: q.text };
  const queue = [...conf.queue];
  let followUps = conf.followUps;
  const journalistQs = queue.filter((x) => !x.officer).length;
  if (raw.follow && followUps < 2 && journalistQs < conf.maxJournalist && BY_ID.has(raw.follow)) {
    const fq = BY_ID.get(raw.follow);
    const nextQ = makeQuestion(fq, conf.ctx, q.by);
    if (nextQ.answers.length >= 2) { queue.splice(conf.idx + 1, 0, nextQ); followUps++; }
  }
  const idx = conf.idx + 1;
  return { ...conf, queue, idx, followUps, answers: [...conf.answers, rec], done: idx >= queue.length };
}

/** Trener wychodzi z sali przed końcem. */
export function walkOut(conf) {
  if (!conf || conf.done) return conf;
  return { ...conf, done: true, walkedOut: true };
}

/** Morale jednego zawodnika z presji prasy: mnożnik osobowości. [SZAC] */
export function pressMoraleDelta(teamDelta, persona, morale = null) {
  const neg = { Wrażliwy: 1.5, Narwaniec: 1.2, Ambitny: 1, Lider: 0.6, Spokojny: 0.6 };
  const pos = { Wrażliwy: 1.2 };
  const mul = teamDelta < 0 ? (neg[persona] ?? 1) : (pos[persona] ?? 1);
  // Dobra prasa podbudowuje, ale nie bez końca: im wyższe morale, tym mniej daje (docs/bierna-gra.md) [SZAC]
  const head = teamDelta > 0 && morale != null && PASSIVE.enabled ? clamp((PRESS_HEADROOM.top - morale) / PRESS_HEADROOM.span, 0, 1) : 1;
  return r2(teamDelta * mul * head);
}

/** Nasycenie dodatniego wpływu prasy na morale: pełny do morale 12, zero przy 19. */
export const PRESS_HEADROOM = { top: 19, span: 7 };

function playerRef(c, who) {
  return { worst: c.worst, star: c.star, redUser: c.redUser, rumour: c.rumour, injured: c.injured }[who] ?? null;
}

function headlineFor(text, c) { return fill(text, c); }

/**
 * Skutki konferencji (po zakończeniu albo wyjściu z sali).
 * Zwraca: { mode, climate, fans, board, media, teamMorale, players:[{id,name,d}], fine, promisesAdd, promisesDrop,
 *           headline:{ text, outlet }, quotes }. Wartości obcięte do PRESS_LIMITS.
 */
export function conferenceEffects(conf) {
  const c = conf.ctx;
  const climate = conf.climate;
  const eff = { fans: 0, board: 0, media: 0, morale: 0 };
  const players = new Map();
  let ref = 0;
  const pre = conf.phase === 'pre';
  const promisesAdd = []; const promisesDrop = [];
  let loud = null;
  let op = 0; // zawyżone pochwały w tej konferencji (PRESS_PRAISE)
  const heavyLoss = c.res === 'P' && c.margin <= -2;
  for (const rec of conf.answers) {
    const def = BY_ID.get(rec.q);
    const all = def.a(c);
    const a = all[rec.i] ?? (rec.tone === 'bezkomentarza' ? NO_COMMENT : all[0]);
    const t = TONES[a.tone];
    let fans = t.base.fans + (a.fans ?? 0);
    let board = t.base.board + (a.board ?? 0);
    let media = t.base.media + (a.media ?? 0);
    let morale = t.base.morale + (a.morale ?? 0);
    const over = isOverpraise(a, c, pre);
    if (over) {
      // Kolejna zawyżona pochwała w 3 ostatnich konferencjach działa mocniej; przed meczem x0,6 [SZAC]
      const k = PRESS_PRAISE.rep[Math.min(PRESS_PRAISE.rep.length - 1, (c.overpraise ?? 0) + op)] * (pre ? PRESS_PRAISE.pre : 1);
      media += PRESS_PRAISE.media * k;
      board += PRESS_PRAISE.board * k;
      if ((c.lossStreak ?? 0) >= 2) fans += PRESS_PRAISE.fans * k;
      morale = 0; // szatnia wie, jak było: pochwała nie podbudowuje
      op++;
    }
    if (a.tone === 'humor' && heavyLoss) { fans -= 2; board -= 1; } // żart po blamażu drażni
    if (a.tone === 'konfrontacyjny' && climate === 'agresywna') { media -= 1; fans += 1; } // kibice lubią, gdy trener się stawia
    if (a.tone === 'bezkomentarza' && climate === 'agresywna') media -= 1;
    eff.fans += fans; eff.board += board; eff.media += media; eff.morale += morale;
    ref += a.ref ?? 0;
    if (a.promise) {
      const amb = ambition(c);
      promisesAdd.push(a.promise === 'winNext' ? { kind: 'winNext', text: pre ? `zwycięstwo z drużyną ${c.oppName ?? 'rywala'}` : 'zwycięstwo w kolejnym meczu', date: c.date, pre }
        : a.promise === 'season' ? { kind: 'season', text: amb.text, target: amb.target, season: c.season, date: c.date }
          : { kind: 'goal', text: c.goalText ?? 'cel zarządu', target: c.goalTarget ?? 12, season: c.season, date: c.date });
    }
    if (a.drop) promisesDrop.push(a.drop);
    if (a.player) {
      const p = playerRef(c, a.player.who);
      if (p) players.set(p.id, { id: p.id, name: p.name, d: r2((players.get(p.id)?.d ?? 0) + a.player.d) });
    }
    const score = t.loud + (a.player && a.player.d < 0 ? 2 : 0) + (a.promise ? 1.5 : 0) + (a.h ? 1 : 0) + (over ? 3 : 0);
    if (!loud || score > loud.score) loud = { score, a, rec, over };
  }
  const key = climate === 'agresywna' ? 'agr' : climate === 'pozytywna' ? 'pos' : 'neu';
  let headline;
  if (conf.walkedOut) {
    eff.media -= 5; eff.board -= 1; // [SZAC]
    headline = { text: headlineFor(pre ? '{coach} przerwał konferencję przed meczem' : climate === 'agresywna' ? '{coach} wyszedł z konferencji. Pytania bez odpowiedzi' : '{coach} przerwał konferencję prasową', c), outlet: OUTLETS[climate === 'agresywna' ? 'tabloid' : 'portal'].name };
  } else if (loud?.over) {
    headline = { text: headlineFor(OP_HEADLINE[pre ? 'pre' : 'post'], c), outlet: OUTLETS.tabloid.name };
  } else if (loud) {
    const h = loud.a.h?.[key] ?? loud.a.h?.neu;
    const quote = loud.a.text.split(/(?<=[.!?])\s/)[0].replace(/\.$/, '');
    const outletId = climate === 'agresywna' && loud.score >= 3 ? 'tabloid' : loud.rec.by ?? 'dziennik';
    const outlet = conf.room.find((r) => r.id === outletId)?.outlet ?? OUTLETS[outletId]?.name ?? OUTLETS.dziennik.name;
    headline = { text: h ? headlineFor(h, c) : `${c.coach ?? 'Trener'}: „${quote}”`, outlet };
  }
  // Presja klimatu plus osłona albo dociążenie z odpowiedzi; wyjście z sali: osłona tylko do tej pory
  // Przed meczem presja jest o połowę mniejsza (zapowiedzi, nie recenzje), limity węższe [SZAC]
  const L = pre ? PRESS_LIMITS_PRE : PRESS_LIMITS;
  let base = conf.walkedOut && climate === 'pozytywna' ? CLIMATES.pozytywna.base / 2 : CLIMATES[climate].base; // po wyjściu dobra prasa działa słabiej
  if (pre) base /= 2;
  const teamMorale = r2(clamp(base + (pre ? eff.morale * 0.6 : eff.morale), ...L.teamMorale));
  const refSeverity = r1(Math.max(0, ref));
  return {
    phase: pre ? 'pre' : 'post', mode: conf.walkedOut ? 'walkout' : 'answered', climate,
    fans: Math.round(clamp(eff.fans, ...L.fans)),
    board: Math.round(clamp(eff.board, ...L.board)),
    media: r1(clamp(eff.media, ...L.media)),
    teamMorale,
    players: [...players.values()].map((p) => ({ ...p, d: r2(clamp(p.d, ...PRESS_LIMITS.player)) })),
    ref: refSeverity, fine: refSeverity >= 1, promisesAdd, promisesDrop, headline, overpraise: op,
    quotes: conf.answers.map((r) => ({ by: r.by, text: r.text })),
    asked: conf.queue.slice(0, conf.idx).filter((q) => !q.officer).map((q) => q.id),
  };
}

/**
 * Skutki pominięcia konferencji (przycisk Dalej). Presja działa, ale bez osłony trenera. [SZAC]
 * opts.assistant: false, gdy w sztabie nie ma asystenta (nagłówek nie pisze, że przyszedł asystent; skutki te same).
 */
export function skipEffects(ctx, climate = 'neutralna', state = {}, phase = 'post', { assistant = true } = {}) {
  const c = ctx;
  const coachPre = c.coach ?? 'Trener';
  if (phase === 'pre') {
    const pre = {
      agresywna: { media: -2, morale: r2(CLIMATES.agresywna.base / 2), h: `${coachPre} odwołał konferencję przed meczem. Co ukrywa?`, outlet: OUTLETS.tabloid.name },
      neutralna: { media: -1, morale: 0, h: 'Przed meczem bez konferencji trenera', outlet: OUTLETS.dziennik.name },
      pozytywna: { media: -0.5, morale: r2(CLIMATES.pozytywna.base / 4), h: 'Trener w ciszy szykuje drużynę do meczu', outlet: OUTLETS.dziennik.name },
    }[climate];
    return {
      phase: 'pre', mode: 'skipped', climate, fans: 0, board: 0, media: pre.media, teamMorale: pre.morale, players: [], ref: 0, fine: false,
      promisesAdd: [], promisesDrop: [], headline: { text: pre.h, outlet: pre.outlet }, quotes: [],
    };
  }
  const broken = (state.promises ?? []).some((p) => p.kind === 'winNext') && c.res !== 'W';
  const coach = c.coach ?? 'Trener';
  const by = {
    agresywna: { media: -4, fans: -1, board: 0, morale: CLIMATES.agresywna.base, h: `${coach} unika mediów. Gdzie był trener?`, outlet: OUTLETS.tabloid.name },
    neutralna: { media: -2, fans: 0, board: 0, morale: 0, h: assistant ? 'Na konferencję zamiast trenera przyszedł asystent' : 'Konferencja bez trenera. Pytania zostały bez odpowiedzi', outlet: OUTLETS.dziennik.name },
    pozytywna: { media: -1, fans: 0, board: 0, morale: r2(CLIMATES.pozytywna.base / 2), h: assistant ? 'Asystent zastąpił trenera na konferencji. Nastroje dobre' : 'Trener nie przyszedł na konferencję. Nastroje i tak dobre', outlet: OUTLETS.dziennik.name },
  }[climate];
  return {
    phase: 'post', mode: 'skipped', climate,
    fans: by.fans + (broken ? -1 : 0), board: by.board, media: by.media + (broken ? -1 : 0),
    teamMorale: r2(clamp(by.morale, ...PRESS_LIMITS.teamMorale)), players: [], ref: 0, fine: false,
    promisesAdd: [], promisesDrop: [], headline: { text: broken ? `${coach} obiecał zwycięstwo, a potem nie przyszedł na konferencję` : by.h, outlet: by.outlet }, quotes: [],
  };
}

/**
 * Nowy stan prasy po meczu: narracja (klimat trwa 2-4 mecze), relacje z mediami (zbliżają się do 50 o 10%
 * na mecz), obietnice (zwycięstwo w kolejnym meczu wygasa po tym meczu, cele sezonu z końcem sezonu).
 */
export function nextPressState(state, eff, { climate, date, season, matchId, seed = 'prasa' } = {}) {
  const s = state ?? {};
  const same = s.climate === climate;
  const left = same ? Math.max(0, (s.left ?? 0) - 1) : new Rng(`${seed}|narracja`).int(2, 4);
  let relation = clamp((s.relation ?? 50) + (eff.media ?? 0), 0, 100);
  relation = r1(relation + (50 - relation) * 0.1);
  let promises = (s.promises ?? []).filter((p) => p.kind !== 'winNext' && (!p.season || p.season === season));
  if (eff.promisesDrop?.includes('season')) promises = promises.filter((p) => p.kind !== 'season' && p.kind !== 'goal');
  for (const p of eff.promisesAdd ?? []) promises = [...promises.filter((x) => x.kind !== p.kind), p];
  return {
    ...s, v: 1, climate, left, asked: [...(s.asked ?? []), ...(eff.asked ?? [])].slice(-24), streak: same ? (s.streak ?? 0) + 1 : 1, relation, promises: promises.slice(-4),
    ...opNext(s, eff),
    last: { mode: eff.mode, date, matchId },
    log: [...(s.log ?? []), { date, matchId, climate, mode: eff.mode, headline: eff.headline?.text ?? null, fans: eff.fans ?? 0, media: eff.media ?? 0, ...(eff.overpraise ? { op: eff.overpraise } : {}) }].slice(-6), // fans i media: popularność trenera (src/career/coachCareer.js)
  };
}

/** Pamięć zawyżonych pochwał: 3 ostatnie konferencje z trenerem w sali (pominięcie się nie liczy). */
function opNext(s, eff) {
  const prev = Array.isArray(s.opRecent) ? s.opRecent : [];
  const opRecent = eff.mode === 'skipped' ? prev.slice(-3) : [...prev, eff.overpraise ? 1 : 0].slice(-3);
  return { opRecent, overpraise: opRecent.reduce((a, x) => a + x, 0) };
}

/**
 * Stan prasy po konferencji PRZEDMECZOWEJ: relacje i obietnice. Narracji (klimatu) nie zmienia, a obietnica
 * zwycięstwa zostaje do rozliczenia na konferencji po tym meczu.
 */
export function nextPressStatePre(state, eff, { date, matchId } = {}) {
  const s = state ?? {};
  let relation = clamp((s.relation ?? 50) + (eff.media ?? 0), 0, 100);
  relation = r1(relation);
  let promises = [...(s.promises ?? [])];
  for (const p of eff.promisesAdd ?? []) promises = [...promises.filter((x) => x.kind !== p.kind), p];
  return {
    ...s, relation, promises: promises.slice(-4), pre: { mode: eff.mode, date, matchId }, ...opNext(s, eff),
    preLog: [...(s.preLog ?? []), { date, matchId, climate: eff.climate, mode: eff.mode, headline: eff.headline?.text ?? null, fans: eff.fans ?? 0, media: eff.media ?? 0, ...(eff.overpraise ? { op: eff.overpraise } : {}) }].slice(-6),
  };
}

/** Opis zawyżonej pochwały (okno konferencji, poczta, ocena zarządu). */
export const OP_WORDS = { media: 'Słowa trenera nie pasują do obrazu meczu.', board: 'Zarząd oczekuje, że trener widzi problemy.' };

/** Skutki słowami (UI nie pokazuje liczb). dir: 1 w górę, -1 w dół, 0 bez zmian. */
export function effectWords(eff) {
  const out = [];
  const m = eff.teamMorale;
  out.push({ k: 'Szatnia', dir: Math.sign(m >= 0.25 ? 1 : m <= -0.25 ? -1 : 0),
    t: m <= -1 ? 'Zawodnicy czują nagonkę mediów. Morale wyraźnie w dół.' : m <= -0.25 ? 'Zawodnicy czytają krytykę. Morale lekko w dół.'
      : m < 0.25 ? 'Prasa nie robi wrażenia na szatni.' : m < 0.7 ? 'Drużyna czuje wsparcie. Morale lekko w górę.' : 'Szatnia jest podbudowana tym, co pisze się o drużynie.' });
  for (const p of eff.players ?? []) {
    if (Math.abs(p.d) < 0.2) continue;
    out.push({ k: p.name, dir: Math.sign(p.d), t: p.d <= -1 ? 'Publiczna krytyka zabolała. Morale w dół.' : p.d < 0 ? 'Słowa trenera trochę go ubodły.' : p.d >= 0.8 ? 'Publiczna pochwała go podbudowała.' : 'Docenia wsparcie trenera.' });
  }
  const b = eff.board;
  out.push({ k: 'Zarząd', dir: Math.sign(b), t: b >= 2 ? 'Zarząd docenił twoją postawę.' : b > 0 ? 'Zarząd przyjął twoje słowa dobrze.' : b === 0 ? 'Zarząd bez reakcji.' : b > -3 ? 'Zarządowi nie spodobały się niektóre słowa.' : 'Zarząd jest niezadowolony z twoich wypowiedzi.' });
  const f = eff.fans;
  out.push({ k: 'Kibice', dir: Math.sign(f), t: f >= 3 ? 'Kibice kupili twoje słowa.' : f > 0 ? 'Kibicom spodobały się twoje słowa.' : f === 0 ? 'Kibice bez większych emocji.' : f > -3 ? 'Część kibiców jest rozczarowana.' : 'Kibice są wściekli na twoje słowa.' });
  const md = eff.media;
  out.push({ k: 'Media', dir: Math.sign(md >= 1 ? 1 : md <= -1 ? -1 : 0), t: md >= 3 ? 'Dziennikarze cię polubili. Następnym razem będzie łagodniej.' : md >= 1 ? 'Relacje z mediami lekko się poprawiły.' : md > -1 ? 'Relacje z mediami bez zmian.' : md > -4 ? 'Dziennikarze zapamiętają ten dzień.' : 'Media mają z tobą na pieńku. Następna sala będzie gorąca.' });
  if (eff.fine) out.push({ k: 'Liga', dir: -1, t: eff.ref >= 2 ? 'Rzecznik dyscyplinarny kieruje wniosek o ukaranie za słowa o sędziach. Decyzja za kilka dni, grozi kara finansowa.' : 'Rzecznik dyscyplinarny przyjrzy się twoim słowom o sędziach. Decyzja za kilka dni.' });
  for (const p of eff.promisesAdd ?? []) out.push({ k: 'Obietnica', dir: 0, t: `Media zapamiętały: ${p.text}. Wrócą do tego.` });
  if (eff.overpraise) { // zawyżona pochwała (PRESS_PRAISE): powód na początku opisu mediów i zarządu
    for (const o of out) {
      if (o.k === 'Media') { o.dir = -1; o.t = `${OP_WORDS.media} ${o.t}`; }
      if (o.k === 'Zarząd' && (eff.board ?? 0) <= 0) { o.dir = -1; o.t = `${OP_WORDS.board} ${o.t}`; }
    }
  }
  return out;
}

/** Rzecznik klubu (stały dla klubu w danej grze). */
export function pressOfficer(ctx) {
  const p = personFrom(new Rng(`rzecznik:${ctx.gameSeed}:${ctx.clubId}`));
  return { name: p.name, role: p.female ? 'Rzeczniczka prasowa' : 'Rzecznik prasowy', female: p.female };
}

/** Sala: dziennikarze redakcji obecnych przy danym klimacie, bez powtórzonych nazwisk (także z rzecznikiem). */
export function roomPreview(climate, ctx) {
  const opts = { gameSeed: ctx.gameSeed, clubId: ctx.clubId, region: ctx.region };
  const used = new Set([pressOfficer(ctx).name.split(' ').pop(), ctx.coach].filter(Boolean)); // bez nazwiska rzecznika i trenera
  return (ROOMS[climate] ?? ROOMS.neutralna).map((id) => {
    let j = journalist(id, opts);
    for (let salt = 1; used.has(j.name.split(' ').pop()) && salt < 8; salt++) j = journalist(id, opts, salt);
    used.add(j.name.split(' ').pop());
    return j;
  });
}

// ================================================================ Dyscyplina: słowa o sędziach
// Ekstraklasa: Komisja Ligi Ekstraklasy; 1 i 2 Liga oraz Puchar Polski: Komisja Dyscyplinarna PZPN.
// Punkt odniesienia: 50 tys. zł dla trenera Legii za wulgarne słowa wobec sędziego technicznego (Komisja Ligi),
// 100 tys. zł i dyskwalifikacja za niedozwolony kontakt z sędzią (sprawa poważniejsza niż wypowiedź).
// Zwykła krytyka sędziów kończy się zwykle upomnieniem, naganą albo karą kilku do kilkunastu tysięcy złotych.
// Kwoty dla 1 i 2 Ligi skalowane do budżetów tych lig. Wszystko [SZAC], źródła: docs/konferencja-prasowa.md, rozdz. 5.

export const DISCIPLINE = {
  body: { 1: 'Komisja Ligi Ekstraklasy', 2: 'Komisja Dyscyplinarna PZPN', 3: 'Komisja Dyscyplinarna PZPN' },
  fine: { 1: [5000, 20000], 2: [2000, 8000], 3: [1000, 4000] }, // zł, pierwsze przewinienie, zwykła krytyka [SZAC]
  cap: { 1: 50000, 2: 20000, 3: 10000 }, // [SZAC] górna granica (Ekstraklasa: poziom kary za wulgaryzmy)
  repeatMul: 1.5, // za każde przewinienie w ostatnich 365 dniach, najwyżej 3 [SZAC]
  days: [3, 6], // decyzja po kilku dniach (posiedzenie komisji) [SZAC]
  trust: { umorzenie: 0, upomnienie: -1, kara: -2, karaRecydywa: -3 }, // zaufanie zarządu [SZAC]
};

const COMP_TIER = { ekstraklasa: 1, liga1: 2, liga2: 3, l1: 1, l2: 2, l3: 3 };

/** Poziom rozgrywek dla dyscypliny (null: puchary UEFA i sparingi bez sprawy krajowej). */
export function disciplineTier(comp, clubTier = 1) {
  if (!comp || comp === 'friendly' || comp === 'uefa') return null;
  if (COMP_TIER[comp]) return COMP_TIER[comp];
  if (String(comp).startsWith('liga3-')) return 3; // III liga: kary jak w 2 Lidze [SZAC]
  if (comp === 'pp' || comp === 'super') return Math.min(3, clubTier ?? 1);
  return Math.min(3, clubTier ?? 1);
}

/** Sprawa po konferencji (albo null). ctx: kontekst konferencji, eff: skutki z ref >= 1. */
export function openCase(eff, ctx, seed = 'sprawa') {
  if (!eff?.fine) return null;
  const tier = disciplineTier(ctx.comp, ctx.tier);
  if (!tier) return null;
  const days = new Rng(`${seed}|termin`).int(...DISCIPLINE.days);
  const quote = (eff.quotes ?? []).find((q) => /sędzi|gwizd|powtórk|decyzje/i.test(q.text))?.text ?? null;
  return { id: `${ctx.matchId}:${eff.phase ?? 'post'}`, matchId: ctx.matchId, date: ctx.date, days, severity: eff.ref, tier, body: DISCIPLINE.body[tier], quote, phase: eff.phase ?? 'post', opp: ctx.oppName ?? null };
}

/** Data decyzji (YYYY-MM-DD). */
export function caseDue(c) {
  const [y, m, d] = c.date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + c.days)).toISOString().slice(0, 10);
}

/** Liczba upomnień i kar w ostatnich 365 dniach przed datą. */
export function priorOffences(history, date) {
  const t = Date.parse(`${date}T00:00:00Z`);
  return (history ?? []).filter((h) => h.outcome !== 'umorzenie' && t - Date.parse(`${h.date}T00:00:00Z`) <= 365 * 864e5).length;
}

/** Decyzja komisji (deterministycznie z ziarna). Zwraca { outcome, amount, trust, priors }. [SZAC] */
export function decideCase(c, history = [], date = c.date, seed = 'komisja') {
  const rng = new Rng(`${seed}|${c.id}`);
  const priors = priorOffences(history, date);
  const sev = c.severity ?? 1;
  let p;
  if (sev >= 2) p = priors ? { umorzenie: 0.03, upomnienie: 0, kara: 0.97 } : { umorzenie: 0.05, upomnienie: 0.2, kara: 0.75 };
  else p = priors >= 2 ? { umorzenie: 0.05, upomnienie: 0.05, kara: 0.9 } : priors === 1 ? { umorzenie: 0.1, upomnienie: 0.25, kara: 0.65 } : { umorzenie: 0.25, upomnienie: 0.45, kara: 0.3 };
  const outcome = rng.weighted(['umorzenie', 'upomnienie', 'kara'], (k) => p[k]);
  let amount = 0;
  if (outcome === 'kara') {
    const [lo, hi] = DISCIPLINE.fine[c.tier] ?? DISCIPLINE.fine[3];
    const raw = (lo + rng.next() * (hi - lo)) * (1 + 0.5 * (Math.min(3, sev) - 1)) * DISCIPLINE.repeatMul ** Math.min(3, priors);
    amount = Math.min(DISCIPLINE.cap[c.tier] ?? DISCIPLINE.cap[3], Math.round(raw / 500) * 500);
  }
  const trust = outcome === 'kara' ? (priors ? DISCIPLINE.trust.karaRecydywa : DISCIPLINE.trust.kara) : DISCIPLINE.trust[outcome];
  return { outcome, amount, trust, priors };
}

// ================================================================ Prasa w ocenie zarządu

/**
 * Składnik miesięcznej oceny zarządu z klimatu prasy (ostatnie 31 dni) i relacji z mediami.
 * Zwraca { delta, notes }. Limit od -2,5 do +1,5 punktu zaufania [SZAC].
 */
/** Składnik oceny zarządu za pomijanie konferencji: najwyżej -1,2 w miesiącu (docs/bierna-gra.md). */
export const PRESS_BOARD = { skipMax: 1.2 };

export function pressBoardTerm(state, date) {
  if (!state || !date) return { delta: 0, notes: [] };
  const t = Date.parse(`${date}T00:00:00Z`);
  const recent = (list) => (list ?? []).filter((e) => e.date && t - Date.parse(`${e.date}T00:00:00Z`) <= 31 * 864e5 && t >= Date.parse(`${e.date}T00:00:00Z`));
  const post = recent(state.log); const pre = recent(state.preLog);
  if (!post.length && !pre.length) return { delta: 0, notes: [] };
  let v = 0;
  for (const e of post) v += e.climate === 'agresywna' ? -0.8 : e.climate === 'pozytywna' ? 0.6 : 0;
  const skips = [...post, ...pre].filter((e) => e.mode === 'skipped' || e.mode === 'walkout').length;
  v -= PASSIVE.enabled ? Math.min(PRESS_BOARD.skipMax, 0.3 * skips) : 0.3 * skips; // unikanie mediów: odczuwalne, ale nie zwalnia trenera grającego na miarę celu
  v += ((state.relation ?? 50) - 50) * 0.02;
  const delta = r1(clamp(v, -2.5, 1.5));
  const notes = [];
  const agr = post.filter((e) => e.climate === 'agresywna').length; const pos = post.filter((e) => e.climate === 'pozytywna').length;
  if (delta <= -1) notes.push(agr >= 2 ? 'Media nie zostawiają na nas suchej nitki. Zarząd nie lubi czytać takich nagłówków.' : 'Prasa jest krytyczna wobec klubu.');
  else if (delta <= -0.4) notes.push('Wizerunek klubu w mediach słabnie.');
  else if (delta >= 0.8) notes.push(pos >= 2 ? 'Dobra prasa wokół klubu. Zarząd to docenia.' : 'Media piszą o klubie przychylnie.');
  else if (delta >= 0.3) notes.push('Media piszą o klubie przychylnie.');
  if (skips >= 2) notes.push('Zarząd zauważył, że trener unika konferencji prasowych.');
  if ([...post, ...pre].some((e) => e.op)) notes.push(OP_WORDS.board); // zawyżona pochwała (PRESS_PRAISE); skutek liczbowy już po konferencji
  return { delta, notes };
}
