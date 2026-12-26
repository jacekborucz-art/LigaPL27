// Dane dema strojów (poza grą): przykładowe kluby, kroje i marki. Komplety, kolory i strefy: src/career/kits.js, wspólne z grą.
// Kluby: fikcyjne nazwy i barwy z src/data/clubNames.js oraz src/data/clubs_pl.js.
// Sponsorzy: fikcyjne firmy z src/career/sponsors.js (FIRMS, KIT).
export * from '../../src/career/kits.js';

export const CLUBS = [
  { id: 'lech', name: 'Żelazny Poznań', short: 'ŻEL', colors: ['#0055A5', '#FFFFFF'] },
  { id: 'legia', name: 'Legat Warszawa', short: 'LGT', colors: ['#FFFFFF', '#00843D'] },
  { id: 'jagiellonia', name: 'Dynastia Białystok', short: 'DYN', colors: ['#FFD100', '#D50032'] },
  // wzór z danych klubu (opcjonalne pole datapacku): klub o przydomku "Pasy" gra w pasach
  { id: 'cracovia', name: 'Szachownica Kraków', short: 'SZA', colors: ['#E30613', '#FFFFFF'], homePattern: 'vstripes' },
  { id: 'pogon-szczecin', name: 'Flota Szczecin', short: 'FLO', colors: ['#0C2340', '#8A1538'] },
  { id: 'widzew', name: 'Robotniczy Łódź', short: 'ROB', colors: ['#C8102E', '#FFFFFF'] },
  { id: 'wieczysta', name: 'Wieczność Kraków', short: 'WIE', colors: ['#FFD100', '#111111'] },
  { id: 'zaglebie-lubin', name: 'Miedzianka Lubin', short: 'MIE', colors: ['#F47920', '#00703C'] },
  { id: 'slask', name: 'Silesia Wrocław', short: 'SIL', colors: ['#007A33', '#FFFFFF'] },
];

export const COLLARS = [
  { id: 'crew', label: 'okrągły' },
  { id: 'v', label: 'w serek' },
  { id: 'polo', label: 'polo' },
];
export const SLEEVES = [
  { id: 'short', label: 'krótkie' },
  { id: 'long', label: 'długie' },
];

export const CONTRACT_NAMES = { main: 'sponsor główny', sleeve: 'rękaw i plecy', partners: 'pakiet partnerów' };

// Fikcyjne marki do podglądu (gra podstawi sponsorów z umów).
export const BRANDS = {
  chest: { word: 'ISKRA', sub: 'energia', mark: 'spark', font: 'c700', track: 0.12 },
  sleeveL: { word: 'kodex', mark: 'brackets', font: 'b600', track: 0.02 },
  back: { word: 'kodex', mark: 'brackets', font: 'b600', track: 0.02 },
  nape: { word: 'NIMBUS', mark: 'none', font: 'c700', track: 0.18 },
  shorts: { word: 'Kaskada', mark: 'drops', font: 'b600', track: 0 },
  shortsBack: { word: 'Kaskada', mark: 'drops', font: 'b600', track: 0 },
  socks: { word: 'GRANIT', mark: 'none', font: 'c700', track: 0.14 },
};
export const MAKERS = ['Velkor Sport', 'Astrava', 'Brennix', 'Morvane Sport', 'Kordex Sport', 'Tarvo'];
