// Własny klub w IV lidze (etap 3, docs/iv-liga.md rozdz. „Etap 3: własny klub”).
// Wyłącznik OWN.on: false = menu nowej kariery bez przycisku „Własny klub”. Kariera, która ma game.customClub,
// gra dalej z własną tożsamością klubu. Cofnięcie: docs/iv-liga.md. Moduł bez importów. Liczby [SZAC].

export const OWN = {
  on: true,
  // Pojemność stadionu w IV lidze (kluby z danych: 300-5000 miejsc)
  cap: { min: 300, max: 5000, def: 1000 },
  name: { min: 3, max: 40 },
  city: { min: 2, max: 40 },
  stadium: { min: 2, max: 60 },
  // Poziom finansów (F1) i siła kadry (F2): waga klubu 1-5 jak w danych klubów IV ligi (L = 6,15 + 0,25 (waga - 1)),
  // z niej finanse (L5.fin), siła kadry (L) i renoma. Zamożny nie sięga wagi 5, żeby własny klub nie był z góry faworytem.
  levels: [
    { key: 'skromny', label: 'Skromny', weight: 2, prestige: 2, text: 'słabsza kadra, najmniejszy budżet' },
    { key: 'sredni', label: 'Średni', weight: 3, prestige: 3, text: 'kadra ze środka grupy' },
    { key: 'zamozny', label: 'Zamożny', weight: 4, prestige: 3, text: 'mocniejsza kadra, największy budżet' },
  ],
};
