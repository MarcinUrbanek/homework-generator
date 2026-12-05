# Workflow pracy ze skillami

Stan przeglądu: **2026-11-16**. Repozytorium zawiera **33 lokalne skille** w [`.github/skills/`](../../.github/skills/): 30 z rodziny `10x-*` i 3 pomocnicze. Ten przewodnik opisuje ich zastosowanie, kolejność i rezultaty. Nie obejmuje skilli globalnych ani pluginów edytora.

**Dla tego projektu domyślna ścieżka to: sprawdź status → wybierz lub wznów zmianę → plan → review → wykonanie → weryfikacja → review implementacji → archiwizacja. Nie uruchamiaj wszystkich skilli przy każdym zadaniu.**

## 1. Co mamy w `.github`

| Element                                                                                                 | Rola w workflow                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [skills](../../.github/skills/)                                                                         | Definicje skilli; ich pliki `SKILL.md` są źródłem zasad i warunków użycia. Podkatalogi `references/` zawierają schematy, checklisty i wzorce.                                                                 |
| [prompts](../../.github/prompts/)                                                                       | 6 pomocniczych promptów, nie skilli: 4 do dopracowania i zapisania planu, 1 do testów ad hoc i 1 do wyjaśniania mechaniki skilla.                                                                             |
| [copilot-instructions.md](../../.github/copilot-instructions.md)                                        | Reguły E2E: najpierw setup, potem testowanie ryzyk; dostępne nazwy/role elementów, czekanie na stan, niezależność i cleanup.                                                                                  |
| [hooks/quality.json](../../.github/hooks/quality.json) i [quality.mjs](../../.github/hooks/quality.mjs) | Hooki agenta na `PostToolUse` i `Stop`. Sprawdzają m.in. edytowane/zmienione pliki, formatowanie, testy i typy zgodnie z obsługą danego zdarzenia. Sama obecność konfiguracji nie dowodzi, że host ją ładuje. |
| [workflows/ci.yml](../../.github/workflows/ci.yml)                                                      | CI na push/PR do `master`: testy Vitest, lint, Astro check, build oraz osobny smoke test na produkcyjnym preview z lokalnym Supabase.                                                                         |
| [.10x-cli-manifest.json](../../.github/.10x-cli-manifest.json)                                          | Metadane instalacji toolkitu dla Copilota. Faktyczny katalog skilli jest ważniejszy od listy w manifeście, bo zawiera też lokalne dodatki.                                                                    |

### Jak uruchamiać

- Komendy `/10x-plan ...` wpisuj w **Copilot Chat**, nie w terminalu.
- Komendy `npm ...`, `npx ...` i `playwright-cli ...` uruchamiaj w **terminalu**.
- `<change-id>` oznacza jeden identyfikator kebab-case, np. `exercise-filter`. Dla pozycji roadmapy zachowaj jej dokładny Change ID.
- Każdy skill uruchamiaj z opisem celu lub odpowiednim kontekstem. Samo „napraw” nie określa oczekiwanego zachowania.
- Przechodź dalej po zakończeniu poprzedniego kroku i wymaganych decyzjach. Przykłady poniżej nie są skryptami do wykonania bez nadzoru.
- [project-status](../../.github/skills/project-status/SKILL.md) i [manual-verification-guideline](../../.github/skills/manual-verification-guideline/SKILL.md) mają `disable-model-invocation: true`: wywołuj je jawnie.

## 2. Start sesji w tym repozytorium

```text
/project-status
/10x-status <change-id>
```

1. `project-status` wybiera pracę na podstawie roadmapy i postępu: najpierw aktywna zmiana, potem zadanie z ukończonymi zależnościami.
2. `10x-status` pokazuje szczegóły wybranej zmiany i jej artefakty.
3. Wznów **pierwszy niewykonany krok**, zamiast ponownie tworzyć zmianę albo plan.
4. Jeżeli nie ma aktywnej zmiany, rozpocznij nową przez `10x-new`.

Projekt ma już [PRD](./prd.md), [roadmapę](./roadmap.md), [stack](./tech-stack.md), [strategię testów](./test-plan.md) i [opis E2E](./test-stack.md). Istnieją też [konfiguracja Playwright](../../playwright.config.ts), [setup logowania](../../tests/e2e/auth.setup.ts) oraz [seed test](../../tests/e2e/seed.spec.ts). **Nie trzeba ponownie scaffoldować aplikacji ani instalować E2E dla każdej funkcji.**

Uwaga na aktualny stan: w dniu przeglądu wszystkie 10 pozycji tabeli roadmapy ma `done`, ale milestone nadal ma `open`. To sygnał do użycia `10x-roadmap` w celu zamknięcia milestone'u i ustalenia kolejnego, nie do ponownej implementacji zakończonych pozycji. Ten dokument nie zmienia roadmapy.

## 3. Codzienny workflow: jedna zmiana od początku do końca

```mermaid
flowchart TD
    Status["/project-status"] --> Resume{"Jest aktywna zmiana?"}
    Resume -->|Tak| Detail["/10x-status: wznów właściwy etap"]
    Resume -->|Nie| New["/10x-new"]
    New --> Premise{"Niepewna przyczyna lub zakres?"}
    Premise -->|Tak| Frame["/10x-frame"]
    Premise -->|Nie| Unknown{"Potrzebne rozpoznanie kodu?"}
    Frame --> Unknown
    Unknown -->|Tak| Research["/10x-research"]
    Unknown -->|Nie| Plan["/10x-plan"]
    Research --> Plan
    Plan --> Review["/10x-plan-review + akceptacja"]
    Review -->|Poprawki| Plan
    Review -->|Gotowy plan| Mode{"Wykonawca danej fazy"}
    Mode --> Implement["/10x-implement"]
    Mode --> TDD["/10x-tdd: test-first, brak implementacji"]
    Mode --> E2E["/10x-e2e: ryzyko browserowe, funkcja istnieje"]
    Implement --> Verify["Bramki automatyczne i manualne"]
    TDD --> Verify
    E2E --> Verify
    Verify --> ImplReview["/10x-impl-review"]
    ImplReview --> Remaining{"Poprawki lub kolejne fazy?"}
    Remaining -->|Tak| Mode
    Remaining -->|Nie| Archive["/10x-archive"]
    Archive --> Roadmap["/10x-roadmap"]
```

Przy wznowieniu przechodzisz z `10x-status` bezpośrednio do etapu wynikającego z zapisanych artefaktów i `## Progress`; nie zaczynasz całego diagramu od nowa.

### Skille prowadzące zmianę

| Skill                                                            | Kiedy wykonać                                                                                                         | W jakim celu / rezultat                                                                                                                                             |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [10x-new](../../.github/skills/10x-new/SKILL.md)                 | Na początku nowej jednostki pracy; nie dla już aktywnej zmiany.                                                       | Tworzy folder zmiany i `change.md`. Podejmuje próbę utworzenia/synchronizacji issue w GitHub.                                                                       |
| [10x-frame](../../.github/skills/10x-frame/SKILL.md)             | Przed planem, gdy objaw jest połączony z domniemaną przyczyną lub proponowaną naprawą; także przy niepewnym zakresie. | Oddziela obserwację od hipotezy i ustala, **co naprawdę planować**. Zapisuje `frame.md`. Pomiń dla jasnego, mechanicznego zadania.                                  |
| [10x-research](../../.github/skills/10x-research/SKILL.md)       | Gdy nieznane są zachowanie kodu, zależności lub miejsca potrzebnych zmian.                                            | Dostarcza ustaleń opartych na źródłach w `research.md`. Nie implementuje rozwiązania. Może też poprzedzić framing, jeśli najpierw potrzebne są dowody.              |
| [10x-plan](../../.github/skills/10x-plan/SKILL.md)               | Gdy problem i oczekiwany rezultat są jasne.                                                                           | Pisze `plan.md` i `plan-brief.md`: zakres, decyzje, fazy, kryteria automatyczne/manualne oraz kanoniczne `## Progress`. Korzysta z wcześniejszego frame/research.   |
| [10x-plan-review](../../.github/skills/10x-plan-review/SKILL.md) | Po planie, przed jego wykonaniem.                                                                                     | Sprawdza wykonalność, kompletność, kontrakty i architekturę. Zapisuje ustalenia do triage; istotne uwagi trzeba rozstrzygnąć i zaakceptować plan.                   |
| [10x-implement](../../.github/skills/10x-implement/SKILL.md)     | Domyślnie dla zatwierdzonej fazy, także konfiguracji, infrastruktury i rozpoczętej implementacji.                     | Realizuje zmiany, uruchamia bramki i zapisuje postęp. Obsługuje checkpointy użytkownika i rytuał commitowania fazy.                                                 |
| [10x-tdd](../../.github/skills/10x-tdd/SKILL.md)                 | Gdy chcesz test-first, runner już istnieje, a implementacji zachowania danej fazy jeszcze nie ma.                     | Wykonuje red → green → refactor. Nie służy do dopisywania testów po fakcie ani instalowania infrastruktury testowej.                                                |
| [10x-e2e](../../.github/skills/10x-e2e/SKILL.md)                 | Dla ryzyka wymagającego przeglądarki, gdy funkcja już działa, a setup E2E jest gotowy.                                | Generuje i wzmacnia test przez plan → generate → review → verify, w tym celowe wywołanie regresji. Obsługuje fazy planu albo pojedyncze ryzyko standalone.          |
| [10x-impl-review](../../.github/skills/10x-impl-review/SKILL.md) | Po fazie lub po ukończonych fazach całego planu.                                                                      | Porównuje kod z planem, wykrywa drift i istotne problemy jakości. Zapisuje raport; potrafi wznowić rozwiązywanie zapisanych uwag bez powtarzania review.            |
| [10x-archive](../../.github/skills/10x-archive/SKILL.md)         | Po weryfikacji, rozstrzygnięciu uwag i utrwaleniu postępu.                                                            | Przenosi folder do datowanego archiwum, ustawia `archived`, zamyka powiązaną pozycję roadmapy, tworzy commit archiwizacji i synchronizuje issue. Nie wykonuje push. |

### Którego wykonawcę wybrać?

| Sytuacja                                                                                            | Wybór                                                                             |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Nowa testowalna logika, chcesz prowadzić ją testem                                                  | `10x-tdd`                                                                         |
| Konfiguracja, migracja/wiring bez sensownego red-first, dokumentacja, UI lub już rozpoczęta funkcja | `10x-implement`                                                                   |
| Dopisanie unit/integration do już istniejącego zachowania                                           | `10x-implement` z odpowiednim planem; nie retroaktywne TDD                        |
| Gotowa funkcja, ryzyko przechodzi przez auth/routing/API/DB lub istnieje tylko w interaktywnym UI   | `10x-e2e`                                                                         |
| Izolowany walidator albo kontrakt pojedynczego endpointu                                            | Tańszy unit/integration; nie E2E tylko dlatego, że wydaje się bezpieczniejsze     |
| Istniejący test jest czerwony                                                                       | Diagnoza przyczyny, nie generowanie zamiennika ani dopasowywanie asercji do błędu |

`10x-implement`, `10x-tdd` i planowy `10x-e2e` korzystają z tego samego `## Progress`. Możesz przeplatać je **między fazami**, ale nie wykonywać tej samej fazy drugi raz innym skillem.

### Checkpoint końca fazy

1. Sprawdź wszystkie kryteria fazy; brak uruchamialnej komendy jest jawną luką, nie zaliczonym testem.
2. Wykonaj lub jawnie rozstrzygnij kryteria manualne. W razie potrzeby poproś `manual-verification-guideline` o instrukcję.
3. Przejdź checkpoint użytkownika i commit/postęp zgodnie z kontraktem wykonawcy.
4. Uruchom review implementacji i rozwiąż uwagi przed dalszym rozszerzaniem zmiany.
5. Przed archiwizacją upewnij się, że review obejmuje wszystkie wymagane fazy. Review poszczególnych faz może łącznie zapewnić to pokrycie; nie trzeba dublować go pełnym review bez potrzeby.

**Archiwizacja nie jest dowodem jakości.** Skill twardo blokuje niecommitowane zmiany w folderze zmiany oraz wcześniej staged pliki. Niepełny Progress, brak review lub nietypowy status są ostrzeżeniami wymagającymi decyzji, nie zawsze blokadą.

## 4. Workflow jakości i skille pomocnicze

| Skill                                                                                        | Kiedy wykonać                                                                               | W jakim celu / rezultat                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [project-status](../../.github/skills/project-status/SKILL.md)                               | Początek sesji, pytanie „co dalej?”.                                                        | Read-only: status milestone'u, ukończenie zadań, blokery i komendy dla najbliższej gotowej pracy. Nie synchronizuje GitHub.                                                                                         |
| [10x-status](../../.github/skills/10x-status/SKILL.md)                                       | Gdy potrzebujesz listy zmian lub szczegółów jednej z nich.                                  | Read-only: lifecycle, artefakty, Progress i ostrzeżenia o niespójności. Nie zastępuje wyboru zadania z zależności roadmapy.                                                                                         |
| [10x-test-plan](../../.github/skills/10x-test-plan/SKILL.md)                                 | Przy strategii testów dla istniejącego produktu, po PRD/roadmapie.                          | Tworzy lub prowadzi etapowy rollout w `test-plan.md`; kieruje do new → research → plan → implement. Ponowne użycie wznawia rollout. `--status` tylko raportuje, `--refresh` otwiera zmianę aktualizującą strategię. |
| [10x-configure-hook](../../.github/skills/10x-configure-hook/SKILL.md)                       | Po określeniu bramek jakości, gdy chcesz je podłączyć do agenta lub naprawić ich sygnał.    | Audytuje/scala hooki i udowadnia działanie na błędnym oraz poprawnym pliku. Nie pisze konfiguracji git pre-commit/pre-push ani testów za Ciebie.                                                                    |
| [10x-e2e-setup](../../.github/skills/10x-e2e-setup/SKILL.md)                                 | Jednorazowo przed E2E; ponownie tylko dla braków lub zmian setupu.                          | Konfiguracja Playwright, build+preview, auth setup, storageState, zielony seed, wiring CLI i sekcja E2E w `test-stack.md`. Nie zmienia CI, nie pisze testów poza seedem i nie tworzy commita za użytkownika.        |
| [playwright-cli](../../.github/skills/playwright-cli/SKILL.md)                               | Podczas eksploracji działającego UI, E2E lub wizualnej weryfikacji.                         | Narzędzie do nawigacji, snapshotów, interakcji i screenshotów. Wspiera skille procesu; samo obejrzenie strony nie daje testu regresyjnego.                                                                          |
| [manual-verification-guideline](../../.github/skills/manual-verification-guideline/SKILL.md) | Przed manualnym checkpointem lub odbiorem funkcji.                                          | Jawnie wywoływana, krótka instrukcja generowania kroków i komend do ręcznej weryfikacji. Nie wykonuje ani nie zalicza tych kroków za Ciebie.                                                                        |
| [10x-ui](../../.github/skills/10x-ui/SKILL.md)                                               | Gdy **jeden istniejący, działający widok** wymaga poprawy wyglądu, tokenów lub komponentów. | Pre-audyt i 3–5 zarzutów, kontrakt design systemu, handoff do zwykłej zmiany, 7 stanów i screenshot gate. Nie buduje nieistniejącego widoku ani rebrandingu całej aplikacji.                                        |
| [10x-observability-audit](../../.github/skills/10x-observability-audit/SKILL.md)             | Przed launch, po incydencie bez diagnostyki lub gdy błędy giną w logach/Sentry.             | Audytuje obsługę błędów w krytycznych flow; zapisuje nowy raport w `context/audits/observability/`. Nie zmienia audytowanego kodu; runtime proof odbywa się w izolowanej kopii.                                     |
| [10x-github-issue](../../.github/skills/10x-github-issue/SKILL.md)                           | Na checkpointach lifecycle; jawnie przy naprawie lub uzgodnieniu synchronizacji.            | Tworzy/aktualizuje issue z lokalnych danych. Roadmapowe zadania zachowują `F-NN`/`S-NN`, standalone dostają `CH-NN`. GitHub jest lustrem, nie źródłem lokalnego postępu.                                            |
| [10x-lesson](../../.github/skills/10x-lesson/SKILL.md)                                       | Gdy odkryjesz powtarzalną klasę błędów lub zasadę wartą zachowania.                         | Po potwierdzeniu dopisuje jedną regułę do `lessons.md`, czytaną przez kolejne skille. Nie jest dziennikiem pojedynczych incydentów.                                                                                 |

### Strategia testów → rollout → hooki

```text
/10x-test-plan --status
/10x-test-plan
```

Druga komenda wybiera następny etap na podstawie plików. Dalej wykonujesz wskazany łańcuch zmiany: new → research → plan → review planu → właściwy wykonawca → weryfikacja/review.

- Do `10x-test-plan` wracaj po ukończeniu etapu rolloutu, przy korekcie strategii albo po status; nie po każdym kroku downstream.
- `10x-configure-hook` uruchamiaj, gdy znasz bramki i podłączane komendy już działają. Bez strategii skill może wyprowadzić kandydatów z toolchainu, ale to nie zastępuje decyzji o ryzykach.
- W repo hooki już istnieją: najpierw audyt działania, nie druga konfiguracja obok nich.
- Wiring E2E do CI jest osobną pracą plan/implement. Ani setup, ani per-risk E2E nie robią tego automatycznie. Obecne CI nie zawiera uruchomienia `npx playwright test`; smoke to odrębny test.

### E2E: setup raz, potem jedno ryzyko naraz

```text
/10x-e2e-setup
/10x-e2e <risk-id>
```

W tym repo setup jest zapisany: zacznij od jego potwierdzenia; ponowne uruchomienie powinno uzupełniać wyłącznie braki. Dla fazy istniejącego planu użyj:

```text
/10x-e2e <change-id> phase <N>
```

Pętla per-risk:

1. **Plan:** nazwij ryzyko i wynik, który dowodzi ochrony; eksploruj działającą aplikację przez `playwright-cli`.
2. **Generate:** użyj seeda i reguł E2E zamiast generowania od zera.
3. **Review:** wyklucz 5 antywzorców: naiwną asercję, kruchy selektor, wspólny stan, stały timeout, brak lub nieskuteczny cleanup.
4. **Verify:** test ma być zielony na poprawnym kodzie i czerwony po kontrolowanym wywołaniu chronionej regresji. Przywróć poprawny kod i ponownie potwierdź wynik.

Zasady: `getByRole`/`getByLabel`/`getByText` przed `getByTestId`; bez CSS/XPath i `waitForTimeout`; własne dane, unikalne identyfikatory oraz sprawdzony cleanup. Snapshot DOM jest domyślny, screenshot/vision uzupełnia ryzyka wizualne. Nie zmieniaj asercji biznesowej tylko po to, by usunąć czerwony wynik.

Tryb standalone `10x-e2e <risk-id>` kończy się jednym testem, bez folderu zmiany, Progress i rytuału commitowania. Jeśli potrzebujesz pełnej ścieżki śledzenia pracy, użyj planu zmiany.

### Poprawa UI

```text
/10x-ui <istniejący-widok-lub-route>
```

Potem wykonaj handoff: new → research → plan → review → implement → review implementacji. Najpierw środowisko/biblioteka i kontrakt tokenów/komponentów, dopiero potem wartości, widok i stany.

Weryfikuj: **default, hover, focus-visible, disabled, error, empty, loading**. Każdy stan pokaż lub uzasadnij N/A. Screenshot na desktopie i jednej szerokości mobilnej; pozostaw regułę, która zapobiega powrotowi do hardcoded stylów.

### Observability i GitHub

- `10x-observability-audit` odpowiada „czy dowiemy się o błędzie i poznamy przyczynę?”, a `10x-health-check` ocenia ogólną kondycję projektu. Po audycie wybierz ustalenie do osobnej zmiany; raport sam go nie naprawia.
- Lifecycle skille new/research/plan/implement/tdd/impl-review/archive mają własne checkpointy synchronizacji issue. Nie dubluj identycznej synchronizacji bez potrzeby.
- Do naprawy lustra użyj `/10x-github-issue <change-id> --create-missing`; do szerszego uzgodnienia `/10x-github-issue --all` z potwierdzeniem operacji wieloissue.
- Wymagany jest dostęp do GitHub. Błąd synchronizacji ma być zgłoszony, ale nie cofa prawidłowo wykonanej pracy lokalnej.

## 5. Fundamenty: nowy projekt albo duża zmiana kierunku

To nie jest obowiązkowy początek każdej funkcji w Homework generator.

### Nowy projekt — greenfield

```text
[opcjonalnie] /10x-idea-check <pomysł>
/10x-init                         # jeśli brakuje struktury context
/10x-shape <pomysł>
/10x-prd
/10x-tech-stack-selector
/10x-bootstrapper
/10x-agents-md
/10x-roadmap
```

### Istniejący produkt — brownfield

```text
/10x-shape <istotna zmiana produktu>
/10x-prd
/10x-stack-assess
/10x-health-check
/10x-agents-md
/10x-roadmap
```

To zalecana ścieżka dla większej discovery/onboardingu. Nie wymaga ponownego PRD przed niezależną oceną stacku czy health-checkiem. Dla zwykłego feature'a wróć do sekcji 3.

| Skill                                                                            | Kiedy wykonać                                                                                                           | W jakim celu / rezultat                                                                                                                                       |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [10x-idea-check](../../.github/skills/10x-idea-check/SKILL.md)                   | Zanim zainwestujesz w discovery, jeśli nie wiesz, czy pomysł pasuje do celów, doświadczenia i czasu na projekt kursowy. | Rekomenduje: rozwijać, zmniejszyć zakres albo rozwiązać bloker. Nie jest finalnym audytem oddania projektu.                                                   |
| [10x-init](../../.github/skills/10x-init/SKILL.md)                               | Jeśli nie ma struktury kontekstu.                                                                                       | Tworzy brakujące katalogi foundation/changes/archive i ich README; zachowuje istniejące.                                                                      |
| [10x-shape](../../.github/skills/10x-shape/SKILL.md)                             | Dla pomysłu, dużego modułu lub istotnej zmiany istniejącego systemu, przed PRD.                                         | Discovery: problem, użytkownicy, reguły, zakres i otwarte pytania w `shape-notes.md`. Nie implementuje funkcji.                                               |
| [10x-prd](../../.github/skills/10x-prd/SKILL.md)                                 | Gdy shaping/notatki są gotowe.                                                                                          | Generuje zgodny ze schematem `prd.md`, rozróżniając greenfield/brownfield; nie zamienia niewiadomych w wymyślone wymagania.                                   |
| [10x-tech-stack-selector](../../.github/skills/10x-tech-stack-selector/SKILL.md) | Po PRD nowego projektu, przed scaffoldingiem.                                                                           | Wybiera stack i starter, zapisuje handoff w `tech-stack.md`. Nie służy do wyboru pojedynczej zależności w gotowej aplikacji.                                  |
| [10x-bootstrapper](../../.github/skills/10x-bootstrapper/SKILL.md)               | Po wyborze stacku, gdy faktycznie tworzysz bazę kodu.                                                                   | Uruchamia CLI startera, chroni kontekst i zapisuje weryfikację scaffoldu. Nie używaj do „odświeżenia” obecnej aplikacji.                                      |
| [10x-stack-assess](../../.github/skills/10x-stack-assess/SKILL.md)               | Przy przejęciu istniejącego projektu lub ponownej ocenie jego ograniczeń.                                               | Ocena typowania, konwencji, popularności i dokumentacji; `stack-assessment.md` z lukami i kompensacjami dla agentów.                                          |
| [10x-health-check](../../.github/skills/10x-health-check/SKILL.md)               | Przed onboardingiem, większą inwestycją lub okresowym przeglądem kondycji projektu.                                     | Audyt zależności, bezpieczeństwa, testów, CI/CD i konfiguracji; priorytety w `health-check.md`. Stack assessment jest pomocnym, nie obowiązkowym wejściem.    |
| [10x-agents-md](../../.github/skills/10x-agents-md/SKILL.md)                     | Po scaffoldzie/ocenie projektu lub gdy instrukcje nie odpowiadają rzeczywistości.                                       | Tworzy lub punktowo aktualizuje onboarding agentów. Nie powinien bez decyzji nadpisywać istniejących instrukcji.                                              |
| [10x-rule-review](../../.github/skills/10x-rule-review/SKILL.md)                 | Po onboardingu lub przy przeładowanych, sprzecznych regułach.                                                           | Scorecard jednego pliku instrukcji w 5 wymiarach i konkretne rekomendacje. Zasadniczo review; zatwierdzone przestawienie sekcji jest wąskim wyjątkiem edycji. |
| [10x-infra-research](../../.github/skills/10x-infra-research/SKILL.md)           | Gdy hosting/deployment jest niezdecydowany, najlepiej po PRD/stacku, przed zależną implementacją.                       | Porównuje platformy i zapisuje decyzję, ryzyka oraz operacyjny plan w `infrastructure.md`. Nie wdraża aplikacji ani CI.                                       |
| [10x-roadmap](../../.github/skills/10x-roadmap/SKILL.md)                         | Po fundamentach, przy statusie milestone'u i po ukończeniu jego wszystkich pozycji.                                     | Otwiera, śledzi i zamyka milestone; układa pionowe slice'y i zależności w `roadmap.md`. Nie zastępuje technicznego planu pojedynczej zmiany.                  |

`10x-rule-review` jest opcjonalną kontrolą instrukcji. `10x-infra-research` włącz tylko wtedy, gdy trzeba podjąć decyzję infrastrukturalną — tutaj istnieje już [infrastructure.md](./infrastructure.md).

## 6. Gotowe scenariusze do użycia

Przykładowe ID poniżej nie oznaczają aktualnych zadań roadmapy. Wybierz wolny identyfikator i wykonuj komendy pojedynczo.

### Jasno określony feature

```text
/10x-new exercise-filter Dodaj filtrowanie listy ćwiczeń po poziomie trudności
/10x-plan exercise-filter
/10x-plan-review exercise-filter
/10x-implement exercise-filter phase 1
/10x-impl-review exercise-filter phase 1
```

Powtarzaj wykonanie/review kolejnych faz. Gdy wszystko jest sprawdzone i zapisane: `/10x-archive exercise-filter`.

### Bug z niepewną przyczyną

```text
/10x-new exercise-filter-bug Po zmianie filtra lista pokazuje wyniki poprzedniego wyboru
/10x-frame exercise-filter-bug
/10x-research exercise-filter-bug
/10x-plan exercise-filter-bug
/10x-plan-review exercise-filter-bug
```

Research pomiń tylko wtedy, gdy framing dostarczył już wystarczających dowodów. Następnie wykonanie, weryfikacja, review i archiwizacja. Nie wybieraj TDD do już istniejącego zachowania bez spełnienia jego warunków.

### Test-first dla nowego zachowania

Po zatwierdzeniu planu i sprawdzeniu braku implementacji:

```text
/10x-tdd exercise-filter phase 1
/10x-impl-review exercise-filter phase 1
```

### Manualny odbiór fazy

```text
/manual-verification-guideline Przygotuj kroki, komendy i oczekiwane wyniki dla fazy 1 zmiany exercise-filter
```

Wykonaj instrukcję i dopiero wtedy potwierdź spełnione kryteria. Polecenie generuje instrukcję, nie dowód wykonania.

### Audyt niewidocznych błędów

```text
/10x-observability-audit "logowanie" "oddawanie pracy domowej"
```

Po raporcie wybierz konkretną lukę i otwórz zmianę przez `10x-new`. Ponowną weryfikację raportu można zlecić przez `--verify <report>`.

## 7. Stan, bramki i zasady kończenia pracy

| Źródło                               | Co jest w nim autorytatywne                                                                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| [foundation](./)                     | Wymagania i decyzje między zmianami: produkt, stack, infrastruktura, strategia testów, roadmapa.     |
| [roadmap.md](./roadmap.md)           | Zakres milestone'u, kolejność i zależności pozycji oraz ich statusy.                                 |
| [changes](../changes/) → `change.md` | Tożsamość i lifecycle pojedynczej aktywnej zmiany.                                                   |
| Plan zmiany → `## Progress`          | Faktyczny postęp wykonania i weryfikacji. Sam status `implemented` nie dowodzi zaliczenia kryteriów. |
| Raporty review w folderze zmiany     | Zakres przejrzanych faz i decyzje dotyczące uwag.                                                    |
| [archive](../archive/)               | Zamknięte zmiany; read-only z założenia. Nowa praca wymaga nowej zmiany.                             |
| GitHub issue                         | Zewnętrzne lustro lokalnego stanu. Nie nadpisuj lokalnego planu danymi z issue.                      |

### Komendy weryfikacyjne tego repo

To **komendy terminala**, nie skille. Dobierz najmniejszy zakres do zmiany i jej planu; nie uruchamiaj całego zestawu po każdej edycji dokumentacji.

| Komenda                                         | Zastosowanie                                                                                                    |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm test` / `npx vitest run <plik-testu>`      | Testy unit/integration; najpierw testy dotyczące zmiany.                                                        |
| `npm run lint`                                  | Lint projektu.                                                                                                  |
| `npx astro check`                               | Diagnostyka Astro i typów.                                                                                      |
| `npm run build`                                 | Produkcyjny build SSR.                                                                                          |
| `npm run db:test`                               | Testy bazy z lokalnym Supabase.                                                                                 |
| `npx playwright test tests\e2e\<nazwa>.spec.ts` | Jeden spec E2E; wymaga poprawnego środowiska opisanego w [test-stack.md](./test-stack.md).                      |
| `npm run smoke`                                 | Smoke auth i opcjonalnych flow przeciwko działającemu serwerowi; konfiguracja według [README](../../README.md). |

Komendy pochodzą z [package.json](../../package.json), [CI](../../.github/workflows/ci.yml) i [test-stack.md](./test-stack.md). Mutation testing stosuj selektywnie do ryzyk zmiany, nie w pogoni za 100% wyniku.

### Najczęstsze pomyłki

- **Shape ≠ frame:** shape odkrywa produkt/duży moduł, frame kwestionuje założenie jednej zmiany.
- **Roadmap ≠ plan:** roadmap wybiera wyniki i zależności, plan określa wykonanie jednej zmiany.
- **Plan-review ≠ impl-review:** pierwsze sprawdza zamiar, drugie zbudowany kod.
- **Test-plan ≠ configure-hook:** pierwsze decyduje, co chronić, drugie podłącza istniejące bramki.
- **E2E setup ≠ E2E:** pierwsze przygotowuje środowisko i seed, drugie chroni konkretne ryzyko.
- **Zielony test ≠ ochrona ryzyka:** potrzebna jest właściwa asercja, a tam, gdzie wymagane, próba kontrolowanej regresji.
- **Archiwum ≠ miejsce poprawek:** po zamknięciu otwórz nową zmianę.

**Utrzymanie dokumentu:** aktualizuj listę i handoffy po dodaniu/usunięciu skilla albo zmianie jego kontraktu. Rozstrzygające są podlinkowane lokalne definicje, nie nazwy skilli wspomniane w przykładach innych skilli.
