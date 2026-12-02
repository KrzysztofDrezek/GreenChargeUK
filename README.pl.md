# GreenChargeUK

[English](README.md) | **Polski**

### Ładuj inteligentniej. Podróżuj ekologiczniej.

GreenChargeUK to aplikacja full-stack do planowania podróży samochodem elektrycznym i ładowania pojazdów, przygotowana w ramach technicznego zadania rekrutacyjnego Codibly IT Academy 2026. Łączy brytyjskie prognozy produkcji energii, rzeczywistą infrastrukturę ładowania, planowanie podróży oraz symulowane rezerwacje w responsywnym, wielojęzycznym interfejsie zaprojektowanym z uwzględnieniem dostępności.

## Działająca aplikacja

- **Frontend:** [green-charge-uk.vercel.app](https://green-charge-uk.vercel.app/)
- **Backend:** [REST API](https://greenchargeuk-backend.onrender.com/api)
- **Stan API:** [Health check](https://greenchargeuk-backend.onrender.com/api/health)
- **Kod źródłowy:** [GitHub](https://github.com/KrzysztofDrezek/GreenChargeUK)

Aplikacja nie wymaga rejestracji. Po okresie bezczynności pierwsze żądanie do backendu może trwać dłużej ze względu na mechanizm cold start hostingu. Rezerwacje mają charakter demonstracyjny i nie są przekazywane operatorom fizycznych ładowarek.

## Spis treści

- [Wymagania podstawowe](#wymagania-podstawowe)
- [Funkcjonalności aplikacji](#funkcjonalności-aplikacji)
- [Technologie i architektura](#technologie-i-architektura)
- [Źródła danych](#źródła-danych)
- [Uruchomienie lokalne](#uruchomienie-lokalne)
- [Zmienne środowiskowe](#zmienne-środowiskowe)
- [Baza danych i rezerwacje](#baza-danych-i-rezerwacje)
- [Dokumentacja API](#dokumentacja-api)
- [Planowanie podróży](#planowanie-podróży)
- [Energia i emisje](#energia-i-emisje)
- [Wielojęzyczność i dostępność](#wielojęzyczność-i-dostępność)
- [Bezpieczeństwo i wydajność](#bezpieczeństwo-i-wydajność)
- [Testowanie i wdrożenie](#testowanie-i-wdrożenie)
- [Decyzje projektowe](#decyzje-projektowe)
- [Ograniczenia i dalszy rozwój](#ograniczenia-i-dalszy-rozwój)
- [Proces tworzenia i autor](#proces-tworzenia-i-autor)

## Wymagania podstawowe

| Wymaganie | Realizacja |
|---|---|
| Frontend TypeScript i oddzielny backend | React/Vite oraz Node.js/Express |
| Relacyjna baza danych w chmurze | Supabase PostgreSQL |
| Trzydniowa prognoza produkcji energii i średnie dobowe | UK Carbon Intensity API |
| Procentowy udział czystej energii | Obliczany na podstawie miksu energetycznego |
| Najlepszy ciągły przedział ładowania | Wyszukiwanie w dwóch kolejnych dniach, 1–6 pełnych godzin |
| Minimum trzy stacje zapisane w bazie | 2 399 zaimportowanych stacji |
| Lista ładowarek udostępniana przez API | Zrealizowano |
| Tworzenie, przeglądanie i anulowanie własnych rezerwacji | Zrealizowano |
| Blokowanie terminów w przeszłości i nakładających się rezerwacji tej samej stacji | Walidacja serwerowa i ograniczenie w bazie |
| Dopuszczenie równoczesnych rezerwacji różnych stacji | Zrealizowano |
| Kalendarz rezerwacji i czytelna obsługa błędów | Zrealizowano |
| Obsługa niepełnych prognoz | Jawne wskaźniki kompletności i statusu |
| Testy automatyczne i publiczne wdrożenie | Testy FE/BE; Vercel i Render |

## Funkcjonalności aplikacji

| Obszar | Funkcjonalności |
|---|---|
| Dashboard | Trzydniowa prognoza, udział czystej energii, zalecany przedział ładowania, przegląd infrastruktury i szacowana emisyjność |
| Find Chargers | Mapa Leaflet i lista, wyszukiwanie lokalizacji i kodów pocztowych, geolokalizacja, filtry operatorów/dostępu/złączy/mocy, preferowani operatorzy, szczegóły stacji, atrybucja, odległość i czas jazdy po drogach, ceny ze źródła, jeśli dostępne |
| Journey Planner | Początek, cel i punkty pośrednie, konfiguracja pojazdu, postoje na ładowanie, wykres baterii, oś czasu, trasa drogowa, preferencje energetyczne i operatorów, lokalny zapis podróży |
| Smart Charging | Czas ładowania wybierany przez użytkownika i rekomendacje bardziej ekologicznych przedziałów |
| Reservations | Kalendarz, tworzenie/lista/anulowanie, własność rezerwacji, potwierdzenie uprawnień dostępu i ochrona przed konfliktami |
| Energy & Emissions | Wykresy i tabele miksu dobowego, kalkulator zapotrzebowania na energię oraz szacowanych emisji |
| Settings | Pięć języków interfejsu, motywy, wykrywanie motywu systemowego, jednostki odległości, opcje dostępności, preferencje pojazdu i domyślny czas ładowania |

## Technologie i architektura

| Warstwa | Technologie |
|---|---|
| Frontend | React, TypeScript, Vite, React Router, Tailwind CSS, własny system stylów CSS, Leaflet/React Leaflet, Lucide React, i18next/react-i18next |
| Backend | Node.js 22, Express, TypeScript, node-postgres, Zod, Helmet, CORS, Luxon |
| Testowanie | Vitest, React Testing Library |
| Infrastruktura | GitHub, Vercel, Render, Supabase PostgreSQL, npm workspaces |

```mermaid
flowchart TD
    U[Przeglądarka] --> FE[React / Vercel]
    FE --> BE[Express REST API / Render]
    FE --> LS[Pamięć lokalna przeglądarki]
    FE --> MAP[Mapy OpenStreetMap]
    BE --> DB[(Supabase PostgreSQL)]
    BE --> CI[UK Carbon Intensity API]
    BE --> OSRM[OSRM]
    BE --> PC[Postcodes.io]
    BE --> GEO[Nominatim]
    OCM[Open Charge Map] --> IMP[Skrypty importu]
    IMP --> DB
```

Backend odpowiada za operacje bazodanowe, walidację, rezerwacje, obliczenia energetyczne, integrację trasowania i komunikację z usługami zewnętrznymi. Frontend odpowiada za interakcję, wizualizację, lokalne preferencje oraz dostępność. Dane dostępowe do bazy nie są potrzebne frontendowi.

### Struktura repozytorium (uproszczona)

```text
GreenChargeUK/
├── apps/
│   ├── backend/
│   │   ├── src/          # konfiguracja, baza, routing, repozytoria, serwisy
│   │   ├── .env.example
│   │   └── package.json
│   └── frontend/
│       ├── src/          # komponenty, strony, hooki, serwisy, i18n, locales
│       ├── .env.example
│       ├── vite.config.ts
│       ├── vercel.json
│       └── package.json
├── scripts/              # przygotowanie i integracja tłumaczeń
├── package.json
├── package-lock.json
├── README.md
└── README.pl.md
```

## Źródła danych

- [UK Carbon Intensity API](https://carbonintensity.org.uk/): krajowe prognozy produkcji energii i przedziały półgodzinne. Brakujące przedziały nie są zastępowane fikcyjnymi danymi.
- [Open Charge Map](https://openchargemap.org/): 2 399 stacji i 4 809 złączy, zaimportowanych podczas developmentu z 24 obszarów Wielkiej Brytanii. Jest to wybrany zbiór danych, a nie kompletny krajowy rejestr ani źródło bieżącej dostępności. Zachowano dostępną atrybucję i informacje licencyjne.
- [OpenStreetMap](https://www.openstreetmap.org/): wizualizacja map.
- [OSRM](https://project-osrm.org/): trasy drogowe, geometria, szacowana odległość i czas jazdy, bez danych o bieżącym ruchu.
- [Postcodes.io](https://postcodes.io/) oraz [Nominatim](https://nominatim.org/): wyszukiwanie kodów pocztowych i lokalizacji.

## Uruchomienie lokalne

Wymagania: Node.js 22, npm, Git, PostgreSQL oraz połączenie internetowe do obsługi usług zewnętrznych.

```bash
git clone https://github.com/KrzysztofDrezek/GreenChargeUK.git
cd GreenChargeUK
npm ci
```

Utwórz lokalne pliki środowiskowe (PowerShell):

```powershell
Copy-Item apps/backend/.env.example apps/backend/.env
Copy-Item apps/frontend/.env.example apps/frontend/.env
```

W Linux/macOS:

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
```

Utwórz bazę PostgreSQL, przejrzyj i wykonaj dostarczone migracje SQL w kolejności numerycznej z odpowiednio uprzywilejowanego konta, a następnie skonfiguruj konto backendu z ograniczonymi uprawnieniami. Zaimportuj infrastrukturę ładowania za pomocą dołączonych skryptów Open Charge Map w backendzie; może być wymagany klucz API OCM. Przed wykonaniem sprawdź skrypty i wymagania migracji. Nigdy nie commituj rzeczywistych danych dostępowych.

Skonfiguruj środowisko lokalne i uruchom backend oraz frontend w oddzielnych terminalach w głównym katalogu repozytorium:

```bash
npm run dev:backend
```

```bash
npm run dev:frontend
```

Frontend: `http://localhost:5173`. Stan backendu: `http://localhost:3001/api/health`. Produkcyjny backend dopuszcza adres produkcyjnego frontendu, dlatego przy pracy lokalnej używaj lokalnego API.

## Zmienne środowiskowe

### Frontend

| Zmienna | Przykład lokalny |
|---|---|
| VITE_API_URL | http://localhost:3001/api |
| VITE_DEFAULT_COUNTRY | GB |
| VITE_DEFAULT_LANGUAGE | en |
| VITE_DEFAULT_TIMEZONE | Europe/London |
| VITE_API_TIMEOUT_MS | 90000 |

Produkcyjny `VITE_API_URL`: `https://greenchargeuk-backend.onrender.com/api`. Zmienne z prefiksem VITE są publiczną konfiguracją czasu budowania, nie miejscem na sekrety.

### Backend

| Zmienna | Przykład |
|---|---|
| NODE_ENV | development |
| PORT | 3001 |
| FRONTEND_URL | http://localhost:5173 |
| DATABASE_URL | Własny connection string PostgreSQL |
| CARBON_INTENSITY_API_URL | https://api.carbonintensity.org.uk |
| OPEN_CHARGE_MAP_API_URL | https://api.openchargemap.io/v3 |
| OPEN_CHARGE_MAP_API_KEY | Własny klucz API do importu |
| API_REQUEST_TIMEOUT_MS | 10000 |
| APP_TIMEZONE | Europe/London |

Sekrety produkcyjne są konfigurowane na Renderze, a nie w Git ani w środowisku frontendu Vercel. Aktualną konfigurację repozytorium należy sprawdzić w dostarczonych plikach przykładowych.

## Baza danych i rezerwacje

PostgreSQL przechowuje stacje ładowania, powiązane złącza i rezerwacje. Ograniczenie wykluczające w bazie zapobiega nakładaniu się aktywnych rezerwacji tej samej stacji, także podczas równoczesnych żądań. Możliwe są równoległe rezerwacje różnych stacji oraz rezerwacje bezpośrednio po sobie. Anulowanie zwalnia przedział czasowy.

Rezerwacja musi rozpoczynać się w przyszłości i trwać od jednej do sześciu pełnych godzin. Uwzględniane są ograniczenia dostępu, wraz z potwierdzeniem, gdy jest wymagane. Przyszłe rezerwacje spełniające warunki anulowania można anulować.

Aplikacja wykorzystuje kryptograficznie losowy 256-bitowy token właściciela przechowywany w przeglądarce i wysyłany jako bearer token do chronionych endpointów. Backend przechowuje skrót tokenu. Oddzielne urządzenia i profile przeglądarki zazwyczaj mają niezależną tożsamość. Usunięcie pamięci przeglądarki może trwale pozbawić dostępu do wcześniejszych rezerwacji. W tej wersji nie ma rejestracji, odzyskiwania konta ani synchronizacji tożsamości między urządzeniami.

Rezerwacje są współdzielonymi, trwałymi symulacjami wewnątrz GreenChargeUK. Nie rezerwują fizycznych ładowarek i nie są przekazywane operatorom.

## Dokumentacja API

Host produkcyjny: `https://greenchargeuk-backend.onrender.com`. Poniższe ścieżki zawierają prefiks `/api`.

| Metoda | Ścieżka | Przeznaczenie |
|---|---|---|
| GET | `/api` | Informacje o API |
| GET | `/api/health` | Kontrola stanu |
| GET | `/api/energy/mix` | Prognoza produkcji energii |
| GET | `/api/energy/best-window?duration=3` | Optymalny przedział ładowania |
| GET | `/api/chargers` | Wyszukiwanie/lista stacji |
| GET | `/api/chargers/filters` | Opcje filtrowania |
| GET | `/api/chargers/nearby` | Stacje w pobliżu |
| GET | `/api/chargers/recommended` | Rekomendowane stacje |
| GET | `/api/chargers/:id` | Szczegóły stacji |
| GET | `/api/chargers/:id/route` | Trasa drogowa |
| GET | `/api/geocoding/search` | Wyszukiwanie lokalizacji/kodu pocztowego |
| POST | `/api/journey/plan` | Planowanie podróży z ładowaniem |
| GET | `/api/reservations` | Lista własnych rezerwacji |
| POST | `/api/reservations` | Tworzenie rezerwacji |
| GET | `/api/reservations/:id` | Szczegóły własnej rezerwacji |
| PATCH | `/api/reservations/:id/cancel` | Anulowanie rezerwacji |
| GET | `/api/reservations/availability/:chargerId` | Zarezerwowane przedziały |

Endpointy chronione mechanizmem własności wymagają `Authorization: Bearer <owner-token>`. Odpowiedzi mają postać `{ "success": true, "data": ... }` lub `{ "success": false, "error": { "code": "...", "message": "..." } }`.

## Planowanie podróży

Planer łączy trasowanie drogowe, infrastrukturę ładowania, pojemność baterii, początkowy poziom naładowania, zużycie energii, moc i sprawność ładowania, minimalną rezerwę oraz preferowanych operatorów. Ocenia stacje wzdłuż trasy i szacuje postoje, czas jazdy oraz zmiany poziomu baterii. Model uwzględnia uproszczone ograniczanie mocy przy wyższym poziomie naładowania.

Rekomendacje są szacunkami, a nie gwarantowanymi instrukcjami nawigacyjnymi. Pogoda, styl jazdy, temperatura baterii, charakterystyka ładowania pojazdu, ruch drogowy i fizyczna dostępność ładowarek mogą wpływać na rzeczywisty rezultat.

## Energia i emisje

Aplikacja oblicza średnie dobowe udziały źródeł w miksie energetycznym na podstawie krajowych prognoz półgodzinnych. W tym zadaniu do czystej energii zalicza się biomasę, energię jądrową, wodną, słoneczną i wiatrową. Jest to klasyfikacja przyjęta na potrzeby projektu, a nie uniwersalna definicja środowiskowa.

Algorytm wyszukuje w dwóch kolejnych dniach ciągłe przedziały ładowania od jednej do sześciu pełnych godzin, oceniając średni udział czystej energii. Brakujące przedziały prognozy są jawnie obsługiwane.

Kalkulator emisji szacuje zapotrzebowanie na energię z sieci na podstawie pojemności baterii, wybranych poziomów naładowania i sprawności ładowania. Demonstracyjny model emisyjności korzysta z następujących stałych założeń:

| Źródło | Założone gCO₂/kWh |
|---|---:|
| Biomasa | 120 |
| Węgiel | 937 |
| Import | 300 |
| Gaz | 394 |
| Energia jądrowa | 0 |
| Pozostałe | 300 |
| Energia wodna | 0 |
| Energia słoneczna | 0 |
| Energia wiatrowa | 0 |

Są to przykładowe współczynniki modelu, nie zweryfikowane uniwersalne współczynniki emisji całego cyklu życia. Krajowe szacunki dobowe nie mierzą rzeczywistej energii zużytej na konkretnej ładowarce ani w konkretnej sesji. Nie gwarantują rzeczywistej redukcji emisji.

## Wielojęzyczność i dostępność

Interfejs obsługuje angielski, polski, niemiecki, francuski i hiszpański. Angielski jest językiem źródłowym; cztery dodatkowe słowniki zawierają po 1 279 pozycji (łącznie 5 116). Implementacja obejmuje reaktywne przełączanie języka, zapis preferencji, angielski fallback, interpolację parametrów, skrypty ekstrakcji TypeScript AST, maszynowe generowanie słowników, ręczną korektę wybranej terminologii i ładowanie słowników na żądanie.

Część etykiet technicznych i komunikatów backendu pozostaje po angielsku. Projekt nie deklaruje pełnej profesjonalnej lokalizacji.

Funkcje dostępności obejmują semantyczne kontrolki, obsługę klawiaturą, widoczny fokus, pomijanie nawigacji, etykiety dostępności, wysoki kontrast, motyw jasny/ciemny, regulowaną wielkość tekstu, zwiększone odstępy, ograniczenie animacji, uproszczony interfejs, ustawienia widzenia barw (protanopia, deuteranopia, tritanopia, monochromatyczność), alternatywne wykresy/tabele i responsywny układ. Przy projektowaniu uwzględniono zasady WCAG 2.2 AA, ale nie potwierdzono formalnej zgodności.

## Bezpieczeństwo i wydajność

Zastosowane mechanizmy obejmują Helmet, ograniczony CORS, wyłączenie nagłówka ujawniającego Express, limit JSON 100 kB, walidację środowiska Zod, ustrukturyzowane błędy, ograniczone uprawnienia bazy, skróty tokenów właścicieli rezerwacji, ochronę przed konfliktami na poziomie bazy oraz koordynację żądań do usług trasowania. Globalny rate limiting API nie został zaimplementowany.

Audyt zależności produkcyjnych z 2 grudnia 2026 (`npm audit --omit=dev`) wykazał **0 znanych podatności**. Nie jest to test penetracyjny ani gwarancja bezpieczeństwa.

Optymalizacje obejmują dzielenie kodu według tras, ładowanie stron/map/słowników na żądanie, paginację stacji, odroczone pobieranie danych i minifikację. Słowniki są pobierane w razie potrzeby i pozostają w pamięci podczas sesji.

| Główny zminifikowany chunk JavaScript | Rozmiar |
|---|---:|
| Przed optymalizacją słowników | 870,23 kB |
| Po optymalizacji | ok. 407 kB |
| Redukcja | ok. 53,2% |

Główny chunk zmniejszono poniżej skonfigurowanego progu ostrzegawczego Vite 500 kB, bez jego podnoszenia. Są to rozmiary pojedynczego chunka, nie całkowitego transferu aplikacji.

## Testowanie i wdrożenie

Testy frontendu obejmują integrację API, konfigurację podróży, rezerwacje, pamięć lokalną, inteligentne ładowanie, emisje, preferencje pojazdu i mechanizmy tłumaczeń. Testy backendu obejmują routing API, walidację, obliczenia energetyczne, przedziały ładowania, zapytania o stacje, trasowanie, własność i konflikty rezerwacji oraz planowanie podróży.

Polecenia wykonywane z głównego katalogu repozytorium:

```bash
npm run typecheck
npm run lint
npm run test
npm run test --workspace=apps/frontend
npm run test --workspace=apps/backend
npm run build
npm audit --omit=dev
```

Końcowa weryfikacja obejmowała kontrolę typów, linting, testy automatyczne, buildy produkcyjne, audyt zależności, ręczne sprawdzenie interfejsu, wdrożenie i połączenie FE/BE. 2 grudnia 2026 produkcyjny endpoint health odpowiedział poprawnie, endpoint ładowarek zwrócił 2 399 stacji, a endpoint energetyczny pobrał prognozy i jawnie oznaczył niepełne pokrycie jako częściowe (25 z 48 przedziałów trzeciego dnia).

| Wdrożenie | Konfiguracja |
|---|---|
| Frontend Vercel | `apps/frontend`, Vite, `npm run build`, `dist`, przekierowania SPA przez `vercel.json` |
| Backend Render | Niezależne wdrożenie Express, produkcyjny CORS ograniczony do adresu frontendu Vercel |
| Supabase | Baza PostgreSQL, dane dostępowe skonfigurowane w środowisku backendu |

## Decyzje projektowe

- **Monorepo:** wspólne zarządzanie zależnościami przy niezależnych aplikacjach i wdrożeniach.
- **PostgreSQL:** współdzielone trwałe rezerwacje i ochrona przed konfliktami w bazie zamiast wyłącznie pamięci przeglądarki.
- **Rzeczywiste dane:** Open Charge Map i krajowe prognozy pozwalają na użyteczne wyszukiwanie i obliczenia.
- **Symulowane rezerwacje:** brak deklarowania nieistniejącej integracji z fizycznymi operatorami.
- **Anonimowa tożsamość:** ograniczenie konieczności rejestracji i zbierania danych osobowych kosztem możliwości odzyskiwania dostępu.
- **Trasowanie drogowe:** szacowane odległości i czasy jazdy po drogach są przydatniejsze w podróży niż odległość w linii prostej.
- **Słowniki ładowane na żądanie:** mniejszy początkowy pakiet bez rezygnacji z języków.
- **Przejrzystość:** rozróżnienie danych źródłowych, braków prognozy, szacowanych emisji i symulowanych rezerwacji.

## Ograniczenia i dalszy rozwój

| Obecne ograniczenie | Planowane usprawnienie |
|---|---|
| Brak instalacji PWA i trybu offline | Service worker, instalowalna aplikacja, wybrane dane offline i kontrolowana synchronizacja |
| Zbiór danych ograniczony do Wielkiej Brytanii | Ekspansja na Francję, Niemcy, Holandię i Polskę z lokalnymi jednostkami i danymi energetycznymi |
| Anonimowa tożsamość przypisana do przeglądarki | Opcjonalne konta, synchronizacja między urządzeniami i odzyskiwanie dostępu |
| Symulowane rezerwacje, importowane rekordy stacji, ograniczone dane cenowe | Bieżąca dostępność, API operatorów, członkostwo, dynamiczne ceny i płatności |
| Brak bieżącego ruchu, uproszczone krzywe ładowania i baterii | Pogoda, ruch, charakterystyka konkretnego pojazdu i zaawansowana optymalizacja tras |
| Ilustracyjny model emisji i niepełne prognozy zewnętrzne | Dokładniejsze modelowanie i lepsze pokrycie danych |
| Częściowa lokalizacja | Profesjonalna korekta, odmiana liczebników i tłumaczenie błędów backendu |
| Brak globalnego rate limitingu i niezależnego testu penetracyjnego | Rozproszone limity, testy bezpieczeństwa, monitoring i alerty |
| Brak formalnego audytu dostępności | Audyt WCAG 2.2 AA oraz testy z technologiami wspomagającymi i użytkownikami |
| Cold start hostingu | Poprawa niezawodności, rozszerzone testy end-to-end i automatyzacja wdrożeń |

## Proces tworzenia i autor

Aplikacja powstawała etapami, obejmując analizę wymagań, decyzje architektoniczne, projekt bazy, integrację API, implementację, testy automatyczne, weryfikację ręczną, optymalizację i wdrożenie.

Narzędzia wspierane przez AI pomagały w implementacji, refaktoryzacji, tłumaczeniach i generowaniu testów. Logika aplikacji, architektura, wybór funkcji, integracja i weryfikacja były nadzorowane podczas procesu tworzenia. Wygenerowane implementacje sprawdzano przez TypeScript, ESLint, testy automatyczne oraz testowanie ręczne.

**Podziękowania:** UK Carbon Intensity API, Open Charge Map i jego współtwórcy, OpenStreetMap i jego współtwórcy, OSRM, Postcodes.io, Nominatim oraz otwarte ekosystemy React, Node.js i TypeScript. Zewnętrzne dane i usługi podlegają odpowiednim warunkom i licencjom.

**Autor:** Krzysztof Drezek — student BSc (Hons) Computing; Software Engineering / Frontend / Full-Stack Development. [Profil GitHub](https://github.com/KrzysztofDrezek).

Projekt przygotowany na potrzeby technicznego zadania rekrutacyjnego Codibly IT Academy 2026, grudzień 2026.

**GreenChargeUK — Ładuj inteligentniej. Podróżuj ekologiczniej.**
