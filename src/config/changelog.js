// Lista zmian pokazywana w oknie „Co nowego” (menu startowe raz po aktualizacji, potem Opcje i menu).
// Tekst zatwierdza właściciel gry. Najnowsza wersja na górze.
export const CHANGELOG = [
  {
    ver: 'v1.28.9 Beta',
    sections: [
      { title: 'Dodano', items: [
        'Sponsorzy: umowy zawierasz sam albo oddajesz wybór dyrektorowi. Wybierasz rodzaj umowy (stała, z premiami, długa) i jej długość.',
        'Gwarancja frekwencji: jeśli ją podpiszesz, po sezonie z dobrą frekwencją dostajesz premię 4% kwoty umowy. Przy słabej frekwencji premii nie ma, a firma przy przedłużeniu proponuje o 10% mniej.',
        'Przedłużenie umowy: firma sama proponuje nowe warunki, gdy jest zadowolona z sezonu. Możesz negocjować w maksymalnie trzech turach. Firma może się zgodzić, odmówić albo odejść.',
        'Dwa słabe sezony z rzędu: firma robi przerwę na rok i miejsce na koszulce lub bandach jest wolne.',
        'Koszulka klubu w zakładce Sponsorzy: trzy komplety i bramkarze, strefy sponsorów i logo firm. Kliknij strefę, a zobaczysz jej umowę.',
        'Stadion: w Infrastrukturze kupisz dach, oświetlenie, tablicę wyników i murawę. Profesjonalny stadion zaczyna się od poziomu 6.',
        'Przycisk „Zobacz stadion” pokazuje podgląd 3D stadionu Twojego klubu.',
        'Banery przy boisku pokazują logo firm sponsorskich. Gdy klub nie ma umów, pokazują firmy z puli.',
        'Firmy sponsorskie są różnej wielkości: od lokalnych po duże krajowe, z różnymi ofertami.',
      ] },
    ],
  },
  {
    ver: 'v1.28.6 Beta',
    sections: [
      { title: 'Zmieniono', items: [
        'Mecze w tle: kontuzje i bezpośrednie czerwone kartki są rzadsze, o około 25%.',
      ] },
    ],
  },
  {
    ver: 'v1.28.5 Beta',
    sections: [
      { title: 'Zmieniono', items: [
        'Wywiad z gazetą: przyciski pokazują zdanie, które powiesz, zamiast nazwy stylu (Spokojnie, Skromnie itd.).',
      ] },
    ],
  },
  {
    ver: 'v1.28.4 Beta',
    sections: [
      { title: 'Dodano', items: [
        'Po obraźliwej wypowiedzi zawodnika możesz posadzić go na ławkę: nie zagra w najbliższym oficjalnym meczu klubu, także w pucharach.',
        'Raport pomeczowy: po straconym golu pokazuje, czy kapitan uspokoił drużynę, czy nie dał jej oparcia.',
      ] },
      { title: 'Zmieniono', items: [
        'Kartki w pucharach UEFA liczą się według faz: w fazie ligowej pauza po 4. żółtej, w eliminacjach po 3. Żółte kartki wygasają po barażach i ćwierćfinale.',
        'Pauza za gwałtowne zachowanie wynosi od 3 do 5 meczów (wcześniej zawsze 3).',
      ] },
    ],
  },
  {
    ver: 'v1.28.3 Beta',
    sections: [
      { title: 'Dodano', items: [
        'Wywiady zawodników: od czasu do czasu gazeta pyta zawodnika z kadry o klub, a jego odpowiedź trafia do Poczty. Możesz go pochwalić w cztery oczy albo upomnieć, ogłosić karę, albo nie reagować.',
        'Obraźliwa wypowiedź zawodnika o klubie może obniżyć nastrój kibiców i zaufanie zarządu. Kibice mogą wtedy zaprotestować, a przy dużym klubie także domagać się odejścia zawodnika.',
      ] },
    ],
  },
  {
    ver: 'v1.28.2 Beta',
    sections: [
      { title: 'Dodano', items: [
        'Po zapisie klubu w edytorze pojawia się okienko „Zapisano zmiany” na środku ekranu.',
      ] },
      { title: 'Zmieniono', items: [
        'W edytorze klubu jeden przycisk „Zapisz zmiany” (na górze, w środku i na dole) zapisuje naraz klub, trenera, sztab, właściciela i rywali. Osobne przyciski sekcji zniknęły.',
        'Sztab w edytorze: karty mają kolor grupy (boisko, analiza, zdrowie, zarząd), a pola wieku i atrybutów są węższe.',
      ] },
    ],
  },
  {
    ver: 'v1.28.1 Beta',
    sections: [
      { title: 'Dodano', items: [
        'Przesunięcie pieniędzy do budżetu sztabu: w Klub, Finanse możesz suwakiem przesunąć kwotę z budżetu transferowego do budżetu sztabu i cofnąć ją z powrotem. 1 mln zł to około 41 700 zł miesięcznie w budżecie sztabu przez 2 lata.',
        'Edytor: dodasz członka sztabu do dowolnego klubu. Limity ról w danej lidze i limit całego sztabu są pilnowane, więc nie dodasz drugiego kierownika ani sztabu ponad limit. Trenera i dyrektora sportowego zmienisz w ich sekcjach.',
      ] },
      { title: 'Zmieniono', items: [
        'Sekcja sztabu w edytorze ma inne tło, a każdy członek sztabu jest pokazany jako osobna karta.',
      ] },
    ],
  },
  {
    ver: 'v1.28 Beta',
    sections: [
      { title: 'Dodano', items: [
        'Wywiady od gazet: od czasu do czasu w Poczcie pojawia się prośba o rozmowę. Pytania są pochwalne, krytyczne, złośliwe albo podnoszące na duchu. Odpowiedź jest dobrowolna. Zaproszenia przychodzą rzadko, a przed ważnymi meczami zdarzają się częściej.',
        'Edytor: kluby IV ligi mają nazwę, skrót i herb z pliku, tak jak kluby 1-3 ligi.',
        'Konferencje prasowe częściej pytają o to, co naprawdę zdarzyło się w Twoim klubie: wynik serii, kontuzje, gwiazdę, sędziego i tabelę.',
        'Datapack: nazwy i herby klubów IV ligi zapisują się w pliku. Stare pliki wczytują się jak dotąd, a poprzednia wersja gry wczyta nowe pliki bez błędu.',
      ] },
      { title: 'Zmieniono', items: [
        'Edycja klubów IV ligi działa tylko w karierze w IV lidze.',
      ] },
    ],
  },
  {
    ver: 'v1.27 Beta',
    sections: [
      { title: 'Dodano', items: [
        'Konferencje prasowe: 140 nowych pytań, 70 po meczu i 70 przed meczem, z kilkoma wersjami każdego pytania i nowymi odpowiedziami.',
        'Konferencja pamięta ostatnie pytania i rzadziej pyta o to samo.',
      ] },
      { title: 'Zmieniono', items: [
        'Mecz ligowy po pucharach europejskich we wtorek, środę albo czwartek przenosi się na niedzielę albo poniedziałek. Wcześniej często wypadał w sobotę.',
        'Pytanie o złamaną obietnicę i pytanie po wyjściu z konferencji wracają częściej.',
      ] },
      { title: 'Poprawiono', items: [
        'Wiek zawodnika rośnie w dniu jego urodzin. Zawodnik po 21. roku nie ma już programu treningowego dla młodych.',
        'Wychowanek do 21 lat, który wraca z wypożyczenia, zachowuje status wychowanka i nie liczy się do limitu kadry.',
        'Dwa pytania przedmeczowe pokazywały puste miejsce zamiast nazwiska rywala albo zawodnika nieobecnego.',
      ] },
    ],
  },
  {
    ver: 'v1.26 Beta',
    sections: [
      { title: 'Grywalna IV liga', items: [
        'Nową karierę możesz zacząć w IV lidze: wybierasz grupę wojewódzką i klub.',
        'Twoja grupa ma pełne kadry, finanse, sztab i kibiców. Pozostałe grupy grają w tle.',
        'Twój klub zawsze gra w Pucharze Polski.',
        'Awans do III ligi kończy grę w IV lidze, a spadek oznacza zwolnienie.',
        'Kluby IV ligi mogą rzadko trafić hojnego sponsora.',
        'Nowa odznaka: Mistrz IV ligi.',
      ] },
      { title: 'Własny klub', items: [
        'Na starcie kariery możesz stworzyć własny klub: nazwa, skrót, barwy, miasto, stadion, pojemność, herb i poziom finansów.',
        'Twój klub zajmuje miejsce wybranego klubu w grupie IV ligi, a zawodnicy i sztab są losowani od nowa.',
      ] },
      { title: 'Silnik meczu', items: [
        'Kalibracja silnika meczowego.',
      ] },
      { title: 'Poprawki', items: [
        'Studio i Tabela pokazują te same miejsca w tabeli.',
        'Czytelniejsza data w Terminarzu, liczby z przecinkiem.',
        'Na telefonie mniej uciętych napisów i większe przyciski.',
      ] },
    ],
  },
];
