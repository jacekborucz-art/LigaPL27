# Wywiady zawodników z gazetami

Od v1.28.3 Beta. Kod: `src/career/playerInterview.js`, skutki dla kibiców i zarządu: `playerStatementFans` w `src/career/fans.js`.
Wartości liczbowe są szacunkami [SZAC] i wymagają kalibracji. Projekt uzgodniony z ekspertem od futbolu, psychologiem i programistą
(Dec 17, 2026). Wywiad trenera z konferencji opisuje `wywiady-gazet.md`.

## Kiedy gazeta pyta zawodnika

- Losowy odstęp 14 do 35 dni między zaproszeniami. Pierwszy wywiad po 14 do 35 dniach od start (pierwszy dzień systemu).
- Najwyżej jeden otwarty wywiad naraz. Dopóki nie ma reakcji, nowego nie będzie.
- Kolizja z wywiadem trenera tego samego dnia: zawodnik przechodzi na następny dzień.
- Derby: niezagrany mecz w ciągu 3 dni z rywalem o rywalizacji 2 lub wyżej ustawia temat „derby”.

## Kto odpowiada

- Losowanie równe spośród kadry klubu (bez wag).
- Wykluczeni: wypożyczeni, nieletni (poniżej 18 lat), kontuzja powyżej 21 dni, zawodnicy tymczasowo grający w rezerwach.
- Brak uprawnionych zawodników: wywiadu nie ma, system próbuje ponownie za 3 dni.

## Treść i ton odpowiedzi

- Jedno pytanie na wywiad, sześć tematów: forma drużyny, trener i taktyka, zarząd, kibice, gra w składzie, derby.
- Każdy temat ma warianty odpowiedzi w czterech tonach: dobra, neutralna, krytyczna, obraźliwa. Po dwa warianty na ton.
- Ton losuje się z wagami zależnymi od cech zawodnika: temperament i ego podnoszą krytykę i obrazę, profesjonalizm i lojalność
  obniżają je, morale poniżej 8 podnosi krytykę. Obraza bazowo 2 procent (cel 1 do 3 procent, rozdział wagi niżej).
- Waga odpowiedzi: 0 dobra, 1 neutralna, 2 krytyka trenera lub zarządu, 3 obraza kibiców, herbu, miasta albo kolegi,
  4 obraza po derbach (gdy derby są blisko).

## Reakcja gracza

Wiadomość w Poczcie pokazuje cytat i daje wybór. Zestaw zależy od tonu:

| Ton | Działania |
| --- | --- |
| dobra | Pochwal w cztery oczy, Pochwal publicznie, Nie reaguj |
| neutralna | Pochwal w cztery oczy, Nie reaguj |
| krytyczna i obraźliwa | Upomnij w cztery oczy, Ogłoś karę, Ławka na mecz, Nie reaguj |

Skutki (morale zawodnika, zaufanie zawodnika do klubu), [SZAC]:

| Działanie | Morale | Zaufanie |
| --- | --- | --- |
| Pochwal w cztery oczy | +1 | +0,5 |
| Pochwal publicznie | +1,2 | +0,3 |
| Upomnij w cztery oczy | -0,5 | -0,5 |
| Ogłoś karę | -1,5 | -1 |
| Ławka na mecz | -2 | -1 |
| Nie reaguj | 0 | 0 |

- Po 4 dniach bez reakcji wiadomość wygasa jako „Nie reaguj”.
- Każda wiadomość liczy się tylko raz: powtórne kliknięcie nic nie zmienia (`playerInv.done`).

## Skutki wypowiedzi wobec klubu

Działają w dniu publikacji wywiadu (`playerStatementFans`):

- Waga 2 o zarządzie: zarząd -1 (zaufanie zarządu). Waga 2 o trenerze: bez skutku dla kibiców i zarządu.
- Waga 3: zarząd -1, nastrój kibiców -2, ciepło kibiców +4 razy wrażliwość klubu.
- Waga 4: zarząd -2, nastrój kibiców -4, ciepło +8 razy wrażliwość klubu.
- Zignorowana obraza (waga 3 i 4): ciepło +3, nastrój kibiców -1. Przy wadze 4 także zarząd -1.

## Protest i żądanie odejścia

Protest po obrazie wagi 3 lub 4 (`protestAfterInsult`):

- Szansa na protest wg pasma ciepła kibiców (poniżej 22, 22 do 53, 54 i więcej):
  waga 3: 15, 30, 45 procent; waga 4: 35, 55, 75 procent.
- Mnożniki: ultras 1 do 2 razy 0,5; ultras 4 do 5 razy 1,3; wychowanek (klub.academy) razy 0,6;
  krócej niż pół roku w klubie razy 1,3.
- Skutki protestu: morale zawodnika -3, stan protestu na 45 dni (`playerInv.protest`).
- Żądanie odejścia, tylko gdy profil kibiców ma `maxLevel` 4 lub wyżej: 25, 40, 60 procent (wg pasma ciepła) razy mnożnik ultras.
  Skutek: prośba o odejście przez `openWish` (ta sama ścieżka co u pozostałych zawodników, z listem do gracza).

## Stan zapisu

- `game.playerInv` tworzony leniwie (`??=`): `done` (wykonane reakcje), `next` (następny termin), `last`, `protest`.
- Nowe pola w starych zapisach nie wymagają migracji (`SAVE_VERSION` bez zmian).
- Dzienny system: kolejność 93, po wywiadzie trenera (92).

## Dalej (plan, jeszcze nie w grze)

- Poza kadrą meczową: osobna kara (nie w menu, dopóki nie jest egzekwowana).
- Ławka: zasada działa od v1.28.4 przez `squadFor` (`season/season.js`): zawodnik z `p.punish` ma status zawieszenia na jeden oficjalny mecz klubu, także w pucharach; znacznik zdejmowany jest po meczu, w którym został pominięty. Nie ma symulacji siedzenia na ławce (wejście na boisko). AI nie ma jeszcze wywiadów, więc kluby AI nie dostają tej kary.
- Grzywna 10 albo 25 procent miesięcznej pensji, pieniądze dla fundacji lub funduszu klubu. Trzeba sprawdzić, czy `contract.wage` jest miesięczny.
- Publiczna pochwała z ryzykiem presji (20 procent bazowo, zależnie od cech): ocena w meczu -0,2 przez 2 mecze oficjalne.
- Przerwanie protestu: przeprosiny łagodzą (połowa skutku), każdy gol u siebie kończy go z szansą 25 procent. Wymaga haków w meczu.
- Wpływ protestu na ocenę zawodnika w domowych meczach (-0,3).
- Reakcja zawodnika na karę (przyjmuje, dąsa się, przeprasza, eskaluje). Eskalacja to prośba o odejście.
- Wyjątek „zaległości” zarządu (waga 2 o zarządzie zmienia się w wagę 1 i kibice stają po stronie zawodnika).
- Legenda klubu (mnożnik 0,5): w danych nie ma pola legendy.
- Mnożnik „przerwa” (0,5) w protestach: nie ma jednoznacznego pola.

## Testy

- `tests/playerInterview.test.mjs`: kwalifikacja, losowanie, tony, wiadomość, reakcje, dzienny system.
- `tests/playerInterviewFans.test.mjs`: skutki dla kibiców i zarządu.
- `tests/playerInterviewProtest.test.mjs`: tabele protestu i żądania odejścia.
- `tests/bitGolden.test.mjs`: skróty przeliczone (Dec 17, 2026).
