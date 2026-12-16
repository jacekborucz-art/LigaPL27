// Gra w powietrzu w meczu 2D (krok 2 planu, decyzje znawcy Dec 16, 2026, liczby [SZAC] w ACT.match2d.gl): pojedynek
// główkowy (kto wygrywa piłkę w powietrzu: skok, gra głową, siła, ustawienie, wyczucie chwili) i decyzja bramkarza przy
// dośrodkowaniu (wychodzi i łapie albo piąstkuje, albo zostaje i ustawia się na środku kąta). Funkcje bez stanu meczu
// (wołane z match.js i z testów). Losują tylko z podanego generatora. Bez atrybutu wzrostu: zasięg głowy z SKO.
// FM2005 (docs/fm2005-raport-pelny.md F4, F6, K2) tylko jako pomysł: spór o piłkę z punktacji, zasięg skoku, wyjście
// bramkarza z czasu dobiegu; u nas jawny sigmoid z różnicy ocen i decyzja bramkarza z rywalami i tłokiem.

import { ACT } from '../actions/config.js';
import { duelAttr } from '../actions/duel.js';

const sig = (v) => 1 / (1 + Math.exp(-v));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const hyp = (x, y) => Math.sqrt(x * x + y * y);

/** Najwyższy punkt piłki (m), który zawodnik z pola sięga głową w skoku: reach[0] + reach[1] x (SKO - 10). */
export function headReach(p, GL = ACT.match2d.gl) {
  return GL.reach[0] + GL.reach[1] * (duelAttr(p, 'SKO') - 10);
}

/**
 * Ocena zawodnika w pojedynku główkowym (skala atrybutów 1-20 plus premie). role: 'att' (atakuje bramkę, w której polu
 * karnym jest piłka) albo 'def' (broni jej). s = { lead (s przewagi czasu nad rywalem, 0 dla spóźnionego), pos (obrońca
 * między piłką a bramką, przodem do piłki), run (atakujący wbiega w piłkę szybciej niż runV m/s) }. Bramkarz zamiast
 * GLO i UST ma WYJ i DEC oraz premię gkB za grę rękami.
 */
export function aerialScore(p, role, s, GL = ACT.match2d.gl) {
  const W = GL.w;
  const g = p.gk ? duelAttr(p, 'WYJ') : duelAttr(p, 'GLO');
  const m = p.gk ? duelAttr(p, 'DEC') : duelAttr(p, role === 'def' ? 'UST' : 'RUC');
  let S = (W[0] * g + W[1] * duelAttr(p, 'SKO') + W[2] * duelAttr(p, 'SIL') + W[3] * m) / (W[0] + W[1] + W[2] + W[3]);
  S += Math.min(GL.tMax, GL.kT * Math.max(0, s.lead || 0));
  if (role === 'def' && s.pos) S += GL.posB;
  if (role === 'att' && s.run) S += GL.runB;
  if (p.gk) S += GL.gkB;
  return S;
}

/** Szansa, że zawodnik z oceną sa wygra pojedynek z rywalem z oceną sb: sig(slope x (sa - sb)). */
export const aerialWinP = (sa, sb, GL = ACT.match2d.gl) => sig(GL.slope * (sa - sb));

/**
 * Pojedynek główkowy: a, b zawodnicy z rolami ra, rb i sytuacjami sa, sb (jak w aerialScore). Jedno losowanie z rng.
 * Zwraca { win (a albo b), pA (szansa a), Sa, Sb }.
 */
export function aerialDuel(rng, a, ra, sa, b, rb, sb, GL = ACT.match2d.gl) {
  const Sa = aerialScore(a, ra, sa, GL); const Sb = aerialScore(b, rb, sb, GL);
  const pA = aerialWinP(Sa, Sb, GL);
  return { win: rng.next() < pA ? a : b, pA, Sa, Sb };
}

/** Czy obrońca q stoi między punktem piłki (x, y) a środkiem własnej bramki own i jest zwrócony do piłki. */
export function goalSide(q, x, y, own) {
  const dq = hyp(own.x - q.st.x, own.yc - q.st.y); const db = hyp(own.x - x, own.yc - y);
  if (dq >= db) return false;
  const a = Math.atan2(y - q.st.y, x - q.st.x);
  return Math.cos(a - q.st.face) > 0;
}

/**
 * Decyzja bramkarza przy dośrodkowaniu (jedna przy kopnięciu, jedna poprawka po redo s). k: najwcześniejszy punkt toru,
 * do którego bramkarz dojdzie z rękami ({ t, x, y, z }, t = Infinity, gdy nie zdąży); aT: najwcześniejsza chwila rywala;
 * crowd: liczba zawodników do crowdR m od punktu k; S: umiejętność oceny (0-1, z WYJ i DEC); err: błąd oceny czasu (s,
 * już wylosowany); goal: bramka bramkarza (goal.js). Wychodzi, gdy punkt jest do gkLine m od linii bramkowej, w szerokości
 * pola bramkowego plus gkW m, nie wyżej niż gkZ m i dojdzie co najmniej margin s (w tłoku crowdN+ marginCrowd s) przed
 * rywalem.
 */
export function gkCrossGo(k, aT, crowd, err, goal, GL = ACT.match2d.gl) {
  if (!Number.isFinite(k.t) || k.z > GL.gkZ) return false;
  if (Math.abs(goal.x - k.x) > GL.gkLine || Math.abs(k.y - goal.yc) > GL.gaHalf + GL.gkW) return false;
  const m = crowd >= GL.crowdN ? GL.marginCrowd : GL.margin;
  return k.t + err < aT - m;
}

/** Błąd oceny czasu bramkarza (odchylenie s): od err[0] (przeciętny) do err[1] (WYJ i DEC 20); u: trzy liczby 0-1. */
export function gkCrossErr(K, u, GL = ACT.match2d.gl) {
  const S = clamp((duelAttr(K, 'WYJ') + duelAttr(K, 'DEC')) / 2 - 10, 0, 10) / 10;
  return (u[0] + u[1] + u[2] - 1.5) * 2 * (GL.err[0] - (GL.err[0] - GL.err[1]) * S);
}

/** Szansa złapania dośrodkowania: catch[0] + catch[1] x (CHW - 10) - catch[2] x rywale do catchR m, w catch[3]-catch[4]. */
export function gkCatchP(K, rivals, GL = ACT.match2d.gl) {
  const c = GL.catch;
  return clamp(c[0] + c[1] * (duelAttr(K, 'CHW') - 10) - c[2] * rivals, c[3], c[4]);
}

/**
 * Miejsce bramkarza, który zostaje: na dwusiecznej kąta, pod jakim z punktu główki (hx, hy) widać słupki, d m od linii
 * bramkowej (w świetle bramki). Zwraca { x, y }.
 */
export function gkStaySpot(goal, hx, hy, d) {
  const d0 = hyp(goal.x - hx, goal.y0 - hy); const d1 = hyp(goal.x - hx, goal.y1 - hy);
  // Dwusieczna przecina linię bramkową w punkcie dzielącym bramkę w stosunku odległości do słupków.
  const py = goal.y0 + (goal.y1 - goal.y0) * d0 / (d0 + d1 || 1);
  const k = Math.min(1, d / Math.max(Math.abs(hx - goal.x), 0.1));
  const x = goal.x + (hx - goal.x) * k; const y = py + (hy - py) * k;
  return { x, y: clamp(y, goal.y0 + 0.3, goal.y1 - 0.3) };
}
