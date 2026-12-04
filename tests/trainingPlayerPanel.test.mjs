// Trening, Zawodnicy: atrybuty akcentu w czterech sekcjach z kółkami wartości, przycisk „Raport asystenta”
// (nieaktywny bez asystenta) i okno raportu (reportWindowHtml).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { ensureTraining } from '../src/training/index.js';
import { ensureStaff, NO_ASSISTANT } from '../src/career/staffMarket.js';
import { renderTraining } from '../src/ui/trainingView.js';
import { reportWindowHtml } from '../src/ui/assistantReportView.js';
import { ATTRS } from '../src/data/attributes.js';
import '../src/season/dailySystems.js';

function newGame() {
  const g = { seed: 31, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(31);
  g.season = createSeason(31, { playerClub: 'widzew' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 9 });
  ensureTraining(g); ensureCareer(g); ensureStaff(g);
  processDay(g);
  return g;
}
const view = (g, pid) => renderTraining(g, { trTab: 'zawodnicy', trPlayer: pid });
const section = (html, g) => html.match(new RegExp(`<section class="tr-ag"[^>]*aria-labelledby="tr-ag-${g}"[\\s\\S]*?</section>`))?.[0] ?? '';

test('Akcent: zawodnik z pola ma trzy sekcje, bramkarz cztery, pełne nazwy i progi kolorów 10 i 15', () => {
  const g = newGame();
  const sq = squadOf(g.world, g.clubId);
  const fp = sq.find((p) => p.pos !== 'BR'), gk = sq.find((p) => p.pos === 'BR');
  const h = view(g, fp.id);
  assert.equal((h.match(/class="tr-ag"/g) ?? []).length, 3);
  assert.equal(section(h, 'gk'), '');
  assert.equal((view(g, gk.id).match(/class="tr-ag"/g) ?? []).length, 4);
  const [a] = Object.keys(ATTRS);
  fp.attr[a] = 9; assert.match(view(g, fp.id), new RegExp(`data-tier="low"[^>]*>9</span><span class="tr-av__n">${ATTRS[a].name}`));
  fp.attr[a] = 10; assert.match(view(g, fp.id), new RegExp(`data-tier="mid"[^>]*>10</span><span class="tr-av__n">${ATTRS[a].name}`));
  fp.attr[a] = 14; assert.match(view(g, fp.id), new RegExp(`data-tier="mid"[^>]*>14</span>`));
  fp.attr[a] = 15; assert.match(view(g, fp.id), new RegExp(`data-tier="high"[^>]*>15</span>`));
  assert.match(view(g, fp.id), /aria-label="[^"]*, 15, wartość wysoka/);
  assert.match(view(g, fp.id), /niska, poniżej 10/);
});

test('Akcent: wybrana grupa i atrybut są zaznaczone, atrybuty grupy mają data-boost', () => {
  const g = newGame();
  const fp = squadOf(g.world, g.clubId).find((p) => p.pos !== 'BR');
  fp.training.focus = 'tech';
  const h = view(g, fp.id);
  assert.match(section(h, 'tech'), /data-sel/);
  assert.match(section(h, 'tech'), /akcent na całą grupę/);
  assert.match(section(h, 'tech'), /data-boost/);
  assert.doesNotMatch(section(h, 'mental'), /data-sel|data-boost/);
  const attr = Object.keys(ATTRS).find((a) => ATTRS[a].group === 'mental');
  fp.training.focus = attr;
  assert.match(view(g, fp.id), new RegExp(`data-v="${attr}" aria-pressed="true"`));
});

test('Przycisk Raport asystenta: aktywny z asystentem, nieaktywny z powodem bez asystenta', () => {
  const g = newGame();
  const fp = squadOf(g.world, g.clubId)[3];
  assert.match(view(g, fp.id), /data-act="tr-prep" data-id="[^"]+" aria-haspopup="dialog" aria-expanded="false"><svg[^>]*>.*<\/svg><span>Raport asystenta<\/span>/);
  assert.match(renderTraining(g, { trTab: 'zawodnicy', trPlayer: fp.id, trRep: fp.id }), /tr-rep-btn" data-act="tr-prep"[^>]*aria-expanded="true"/);
  assert.match(view(g, fp.id), /class="tr-pcol tr-pcard"/);
  const S = g.staff;
  S.clubs[g.clubId] = S.clubs[g.clubId].filter((id) => S.people[id]?.role !== 'asystent');
  const h = view(g, fp.id);
  assert.match(h, /tr-rep-btn" data-act="tr-prep"[^>]*aria-disabled="true" aria-describedby="tr-rep-why"/);
  assert.ok(h.includes(`id="tr-rep-why">${NO_ASSISTANT}`));
});

test('Okno raportu: PC z paskiem i uchwytem, telefon z arkuszem, bez przycisku Wróć', () => {
  const g = newGame();
  const fp = squadOf(g.world, g.clubId)[3];
  const w = reportWindowHtml(g, fp.id, { wide: true });
  assert.match(w, /<dialog class="tdet tr-rep tcard tcard--arep" open data-card="2"/);
  assert.match(w, /data-tcard-grip/);
  assert.match(w, /Raport asystenta, /);
  assert.match(w, /data-act="tr-prepx"/);
  assert.doesNotMatch(w, /arepback/);
  const n = reportWindowHtml(g, fp.id, { wide: false });
  assert.match(n, /tdet--arep/);
  assert.doesNotMatch(n, /tcard__bar|arepback/);
});
