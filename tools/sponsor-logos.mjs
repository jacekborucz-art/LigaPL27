// Generator fikcyjnych logo sponsorów: node tools/sponsor-logos.mjs (Playwright i Chromium).
// Jeden plik na firmę z FIRMS (src/career/sponsors.js): assets/sponsors/<slug>.webp, 480 x 192, przezroczyste tło,
// jeden kolor (ciemny, co najmniej 4,5:1 z bielą), żeby koszulka mogła przemalować znak albo położyć go na płytce.
import { createRequire } from 'module';
import fs from 'fs';
import { LOGO_NAMES, logoSlug } from '../src/ui/sponsorLogos.js';

const root = new URL('..', import.meta.url).pathname;
const pw = createRequire('/opt/node22/lib/node_modules/')('playwright');
const font = (f) => `data:font/woff2;base64,${fs.readFileSync(`${root}assets/fonts/${f}`).toString('base64')}`;
const faces = ['500', '700'].flatMap((w) => ['latin', 'latin-ext'].map((s) => `@font-face{font-family:'B${s === 'latin' ? '' : 'x'}';font-weight:${w};src:url(${font(`barlow-condensed-${s}-${w}-normal.woff2`)})}`)).join('');

// [kolor, linia mała, linia duża, znak w polu 100 x 100 (ścieżka SVG, wypełnienie evenodd)]
const L = [
  ['#14467A', 'Bank Regionalny', 'Północ', 'M50 2L62 38L98 50L62 62L50 98L38 62L2 50L38 38Z M50 38L38 50L50 62L62 50Z'],
  ['#7A1F2B', 'Bank Kupiecki', 'Warta', 'M2 22Q26 2 50 22T98 22V40Q74 60 50 40T2 40Z M2 62Q26 42 50 62T98 62V80Q74 100 50 80T2 80Z'],
  ['#1D4E5F', 'Bank Inwestycyjny', 'Horyzont', 'M14 56A36 36 0 0 1 86 56Z M2 66H98V76H2Z M22 84H78V92H22Z'],
  ['#2D5A27', 'Bank Rodzinny', 'Dolina', 'M2 12L50 68L98 12V42L50 98L2 42Z M50 8A16 16 0 1 1 49.9 8Z'],
  ['#0E3A66', 'Bank Pomorski', 'Kotwica', 'M50 2A13 13 0 1 1 49.9 2Z M43 26H57V40H76V52H57V82Q76 78 80 62L70 62L88 44L98 68L91 66Q84 96 50 98Q16 96 9 66L2 68L12 44L30 62L20 62Q24 78 43 82V52H24V40H43Z'],
  ['#1F3A7A', 'Towarzystwo Ubezpieczeń', 'Tarcza', 'M50 2L94 16V52Q92 82 50 98Q8 82 6 52V16Z M50 18L22 27V52Q24 72 50 82Q76 72 78 52V27Z M50 34L66 50L50 68L34 50Z'],
  ['#245E66', 'Ubezpieczenia', 'Spokojna Głowa', 'M50 4A46 46 0 1 1 49.9 4Z M24 56Q50 84 76 56L66 50Q50 66 34 50Z M32 28H42V40H32Z M58 28H68V40H58Z'],
  ['#4A4238', 'Grupa Ubezpieczeniowa', 'Opoka', 'M22 30H78L98 92H2Z M38 8H62L72 24H28Z'],
  ['#9A3B00', 'Grupa Energetyczna', 'Iskra', 'M58 2L18 56H44L36 98L84 38H56L72 2Z'],
  ['#1F6B32', 'Zielona Moc', 'Energia', 'M90 8Q96 62 66 80Q44 92 26 80L10 96L4 88L20 72Q8 48 30 30Q50 14 90 8Z M70 28Q42 44 26 72L32 76Q50 48 70 28Z'],
  ['#5B2A86', 'Elektrownie', 'Wschodnie', 'M4 4L48 50L4 96V70L24 50L4 30Z M48 4L96 50L48 96V70L68 50L48 30Z'],
  ['#A12A12', 'Ciepłownie Miejskie', 'Żar', 'M52 2Q58 26 76 42Q92 58 82 78Q72 98 48 98Q22 96 16 74Q12 54 32 36Q32 50 42 54Q36 28 52 2Z M50 58Q34 72 38 82Q42 90 50 90Q62 88 62 78Q62 70 50 58Z'],
  ['#0B5563', 'Paliwa', 'Bałtyckie', 'M50 2Q86 46 86 66A36 34 0 0 1 14 66Q14 46 50 2Z M24 62Q37 52 50 62T76 62V72Q63 82 50 72T24 72Z'],
  ['#8A1C1C', 'Stacje Paliw', 'Szlak', 'M30 98L42 2H58L70 98H56L52 74H48L44 98Z M48 24L47 38H53L52 24Z M47 48L46 62H54L53 48Z'],
  ['#33415C', 'Rafineria', 'Nadodrzańska', 'M50 2L92 26V74L50 98L8 74V26Z M50 22Q70 48 70 60A20 20 0 0 1 30 60Q30 48 50 22Z'],
  ['#006D77', 'Telekom', 'Fala', 'M2 60Q14 16 34 16Q50 16 56 46Q60 68 70 68Q80 68 86 40H98Q90 86 68 86Q50 86 44 56Q40 34 32 34Q22 34 16 60Z'],
  ['#4B2E83', 'Sieć Komórkowa', 'Zasięg', 'M4 70H22V96H4Z M30 50H48V96H30Z M56 28H74V96H56Z M82 4H98V96H82Z'],
  ['#0A4D9C', 'Światłowody', 'Puls', 'M2 46H26L36 12L54 70L64 34L72 46H98V60H64L60 54L50 94L34 40L32 60H2Z'],
  ['#5C3A1E', 'Grupa Budowlana', 'Fundament', 'M2 72H98V96H2Z M12 44H48V66H12Z M54 44H88V66H54Z M32 16H68V38H32Z'],
  ['#3B4252', 'Mosty i Drogi', 'Granit', 'M2 36H98V52H90V92H76Q76 64 50 64Q24 64 24 92H10V52H2Z M10 14H24V30H10Z M76 14H90V30H76Z'],
  ['#8A4B08', 'Deweloper', 'Osiedla Słoneczne', 'M50 2A20 20 0 1 1 49.9 2Z M2 74L28 48L54 74V98H36V80H22V98H2Z M56 72L77 52L98 72V98H56Z'],
  ['#1B5E20', 'Zakłady', 'Trafny Typ', 'M50 2A48 48 0 1 1 49.9 2Z M50 16A34 34 0 1 0 50.1 16Z M28 50L40 40L48 50L68 30L80 40L48 74Z'],
  ['#7A4F00', 'Bukmacher', 'Złoty Strzał', 'M2 60L56 36L48 22L98 26L78 72L70 56L16 82Z'],
  ['#3A2A6B', 'Zakłady', 'Kursownik', 'M4 96V70L34 44L52 58L74 30L62 22L98 4L96 44L86 38L54 80L36 66Z'],
  ['#123C69', 'Systemy IT', 'Kodex', 'M34 14L44 24L18 50L44 76L34 86L2 50Z M66 14L98 50L66 86L56 76L82 50L56 24Z'],
  ['#2B5C8A', 'Chmura Danych', 'Nimbus', 'M24 82Q2 80 2 60Q4 42 24 42Q28 16 54 16Q76 18 80 40Q98 42 98 62Q96 82 76 82Z M32 56H68V66H32Z'],
  ['#4A235A', 'Programiści', 'Północy', 'M8 8H92V92H8Z M22 26L42 46L22 66L32 76L62 46L32 16Z M52 70H80V80H52Z'],
  ['#7B3F00', 'Spedycja', 'Karawana', 'M2 66Q14 30 28 30Q38 30 42 52Q48 16 62 16Q78 16 82 46L98 34V66Z M12 80A10 10 0 1 1 11.9 80Z M46 80A10 10 0 1 1 45.9 80Z M82 80A10 10 0 1 1 81.9 80Z'],
  ['#263238', 'Logistyka', 'Szeroki Tor', 'M20 2H36L18 98H2Z M64 2H80L98 98H82Z M36 18H64V28H36Z M32 46H68V58H32Z M27 76H73V92H27Z'],
  ['#9B1B30', 'Transport', 'Szybka Paczka', 'M40 18H98V82H40Z M63 18V46H75V18Z M2 28H32V38H2Z M10 46H32V56H10Z M2 64H32V74H2Z'],
  ['#1E5631', 'Sieć Sklepów', 'Koszyk', 'M2 38H26L44 6L54 12L40 38H60L46 12L56 6L74 38H98V52H92L82 96H18L8 52H2Z M30 58V82H40V58Z M60 58V82H70V58Z'],
  ['#8B1E3F', 'Markety', 'Swojskie', 'M50 4L98 44H86V96H58V66H42V96H14V44H2Z'],
  ['#6B4226', 'Hurtownia', 'Spiżarnia', 'M22 2H78V16H22Z M16 22H84Q94 30 94 42V88Q92 98 82 98H18Q8 98 6 88V42Q6 30 16 22Z M22 48V74H78V48Z'],
  ['#1A1F71', 'Salony Aut', 'Rondo', 'M50 2A48 48 0 1 1 49.9 2Z M50 22A28 28 0 1 0 50.1 22Z M44 38H76L62 50L76 62H44Z'],
  ['#212121', 'Opony', 'Przyczepność', 'M50 2A48 48 0 1 1 49.9 2Z M50 24A26 26 0 1 0 50.1 24Z M50 36A14 14 0 1 1 49.9 36Z'],
  ['#B23A00', 'Warsztaty', 'Tłok', 'M14 6H86V52H14Z M14 18V24H86V18Z M14 32V38H86V32Z M42 52H58V72A14 14 0 1 1 42 72Z'],
  ['#1565A0', 'Mleczarnia', 'Biała Łąka', 'M50 4Q82 46 82 64A32 32 0 0 1 18 64Q18 46 50 4Z M28 68Q50 54 72 68Q66 88 50 88Q34 88 28 68Z'],
  ['#8A5A00', 'Piekarnie', 'Złoty Kłos', 'M46 98V30H54V98Z M50 2Q64 14 50 30Q36 14 50 2Z M42 34Q20 34 18 14Q42 14 42 34Z M58 34Q58 14 82 14Q80 34 58 34Z M42 58Q20 58 18 38Q42 38 42 58Z M58 58Q58 38 82 38Q80 58 58 58Z M42 82Q20 82 18 62Q42 62 42 82Z M58 82Q58 62 82 62Q80 82 58 82Z'],
  ['#00605A', 'Wody Źródlane', 'Kaskada', 'M2 6H38V34H66V62H98V96H74V74H46V46H18V18H2Z M2 42Q18 60 2 76Z M2 80H62V96H2Z'],
];
if (L.length !== LOGO_NAMES.length) throw new Error(`Liczba znaków ${L.length} != liczba firm ${LOGO_NAMES.length}`);

const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const p = await b.newPage();
await p.setContent(`<style>${faces}</style><canvas width="480" height="192"></canvas>`);
await p.evaluate(() => Promise.all([...document.fonts].map((f) => f.load())));
for (let i = 0; i < L.length; i++) {
  const name = LOGO_NAMES[i];
  const [color, small, big, path] = L[i];
  const url = await p.evaluate(([color, small, big, path]) => {
    const c = document.querySelector('canvas'); const g = c.getContext('2d');
    g.clearRect(0, 0, 480, 192); g.fillStyle = color; g.textBaseline = 'alphabetic';
    g.save(); g.translate(8, 34); g.scale(1.24, 1.24); g.fill(new Path2D(path), 'evenodd'); g.restore();
    const x = 148, w = 324;
    const fit = (text, weight, max) => { let s = max; do { g.font = `${weight} ${s}px B, Bx`; s -= 1; } while (g.measureText(text).width > w && s > 12); return s + 1; };
    // długa nazwa w dwóch liniach, żeby litery zostały duże
    const words = big.split(' '); const two = words.length > 1 && fit(big, 700, 92) < 70;
    if (two) { const s = Math.min(68, fit(words[0], 700, 68), fit(words[1], 700, 68)); g.font = `500 ${fit(small, 500, 34)}px B, Bx`; g.fillText(small, x, 44); g.font = `700 ${s}px B, Bx`; g.fillText(words[0], x, 108); g.fillText(words[1], x, 170); }
    else { g.font = `500 ${fit(small, 500, 42)}px B, Bx`; g.fillText(small, x, 66); const s = fit(big, 700, 96); g.font = `700 ${s}px B, Bx`; g.fillText(big, x, 76 + s * 0.82); }
    return c.toDataURL('image/webp', 0.92);
  }, [color, small, big, path]);
  fs.writeFileSync(`${root}assets/sponsors/${logoSlug(name)}.webp`, Buffer.from(url.split(',')[1], 'base64'));
}
await b.close();
console.log(`Zapisano ${L.length} logo`);
