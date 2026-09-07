# TODO

## Stav projektu

- [x] založen nový webový projekt
- [x] přidáno přihlášení a registrace
- [x] přidána volba role Klient / Barber
- [x] frontend předělaný na čisté HTML, CSS a JS
- [x] vytvořena PostgreSQL databáze
- [x] přidáno Docker Compose propojení aplikace a databáze
- [x] vytvořen základ profilu po přihlášení
- [x] přidané formuláře pro poptávky a nabídky
- [x] přidané výpisy položek z databáze
- [x] přidané profily Barberů
- [x] přidáno filtrování podle města, ceny, hodnocení, typu klienta a termínu
- [x] přidané recenze Barberů
- [x] přidaná veřejclaude mcp add --transport http 21st https://21st.dev/api/mcp --header "x-api-key: $21st_sk_fb0977116e9cb118bd157e768a29982567450f792a42096ffd00bdd6c3978d32"ná homepage s hledáním služeb
- [x] přidaný upload profilové fotky
- [x] přidané rezervace / objednání termínu
- [x] přidané základní statistiky nabídek pro Barbera: views, rezervace, konverze a 30denní trend

## UI Audit

Prošel jsem UI vrstvu v `public/`. Celkově: aplikace už má dobrý funkční základ marketplace, ale vizuálně a UX je to pořád spíš prototyp. Nejvíc by pomohlo sjednotit design systém, zlepšit responzivitu, udělat přehlednější vyhledávání/detail služby/profil a opravit pár viditelných chyb.

### Opravit Nejdřív

- [x] Mobilní navigace může přetékat, protože `.topbar nav` nemá zalamování/hamburger: `public/styles.css`.
- [x] Chyba geolokace ve vyhledávání se uživateli prakticky nezobrazí, protože `showMessage()` hledá `#form-message`, který na stránce není.
- [x] Veřejné karty ukazují e-mail a telefon autora, což je UX i privacy problém.
- [x] Detail Barbera/recenze vkládají některá data bez escapování, to je bezpečnostní riziko a může rozbít UI.
- [x] Profil měl starý kód pro inline rezervace, ale karta už renderuje jen odkaz na rezervaci. Buď odstranit mrtvý kód, nebo sjednotit chování.
- [x] `TODO.md` je neaktuální: upload fotky i rezervace už v kódu jsou, ale pořád jsou vedené jako nehotové.

### Vylepšit UX/UI

- [x] Doplnit českou diakritiku a uhladit copy: teď UI působí nedodělaně (`Domu`, `Pokrocile vyhledavani`, `Prihlaseni`).
- [x] Změnit typografii. Celý web používá serif font, což u marketplace/formulářů působí méně prakticky.
- [x] Přidat focus stavy, disabled/loading stavy, validace u polí a jasné chybové hlášky.
- [x] Zjednodušit pokročilé vyhledávání. Ruční GPS pole jsou pryč; „Použít moji polohu“ doplní skryté souřadnice pro filtr vzdálenosti.
- [x] Výsledkové karty udělat skenovatelnější: cena, město, hodnocení, dostupnost a CTA by měly být vizuální prvky/badge, ne jen meta text.
- [x] Profil rozdělit do jasných sekcí/tabs. Teď se profil, nová položka, moje položky, rezervace a globální seznamy míchají do dlouhé stránky.
- [x] Auth stránky mají jiné rozložení než zbytek webu, protože `auth-page` centruje i header.

### Udělat Nové

- [x] Mini design systém: tlačítka, inputy, alerty, badge, avatar, rating stars, empty/loading/skeleton stavy.
- [x] Responzivní navigaci s aktivním stavem stránky.
- [x] Lepší detail služby: velký název, Barber, cena, dostupnost, recenze, výrazné „Rezervovat“.
- [x] Provider onboarding checklist: profilová fotka, město, telefon, bio, dojezd, první nabídka.
- [x] Vyhledávání s aktivními filter chips, řazením a tlačítkem „Vymazat filtry“.
- [x] České našeptávače pro služby, města a oblasti poskytování.
- [x] Přednastavené volby vzdálenosti ve vyhledávání.
- [x] Přednastavené cenové rozsahy ve vyhledávání.
- [x] Černý hvězdičkový systém hodnocení 1-5.
- [x] „Použít moji polohu“ doplňuje město do pole „Tvoje město“ přes reverse geocoding.
- [x] Důvěryhodnostní vrstvu rozšířit na backendu: ověřený kontakt, bezpečnější kontaktování bez veřejného telefonu/e-mailu a případné interní zprávy. Chat jde teď otevřít i k odpovědi na poptávku, ne jen k rezervaci.
- [x] Doplnit přesnější vzdálenost podle GPS mapového podkladu.
- [x] Přidat testy pro UI renderování a základní uživatelské toky (`test/uiRendering.test.js` + HTTP flow testy).

## Doporučený Další Krok

Po tomto UI patchi pokračovat v bezpečnějším kontaktování Barberů a v testech: marketplace už působí hotověji, ale důvěra a ověřování kontaktů budou další velký kvalitativní posun.

## Roadmapa A / B / C

### Priorita A

- [x] Přidat interní chat mezi klientem a barberem navázaný na nabídku a rezervaci.
- [x] Zavést skutečný kalendář dostupnosti: sloty, blokace času, potvrzení termínu a kolize rezervací v UI.
- [x] Doplnit systém notifikací e-mailem pro novou rezervaci, změnu stavu, novou zprávu a připomínku termínu.
- [x] Posílit trust vrstvu o ověřený telefon/e-mail, trust badges a report problému.
- [ ] Dotáhnout trust vrstvu do konce: vynucení storno pravidel a plnější support workflow.
- [x] Přidat testy pro hlavní flow: registrace, vytvoření nabídky, vyhledání, rezervace a recenze.

### Priorita B

- [x] Vylepšit ranking ve vyhledávání podle vzdálenosti, hodnocení, dokončených rezervací a aktivity profilu.
- [x] Přidat portfolio barbera: galerie prací, služby po kategoriích, délka služby a detailnější ceník.
- [x] Doplnit produktové metriky a admin přehled nad funnel metrikami a aktivitou uživatelů.
- [x] Přidat připomenutí po dokončení služby s výzvou na recenzi.
- [x] Zlepšit mobilní UX pro hledání, detail nabídky a rezervaci.

### Priorita C

- [x] Přidat online zálohu nebo platbu za rezervaci.
- [x] Doplnit přesnější mapové zobrazení a vzdálenost podle reálné lokace.
- [x] Přidat oblíbené barbary a uložené nabídky.
- [ ] Přidat opakované rezervace a historii klienta.
- [ ] Přidat export nebo sdílení profilu a nabídky.

## Strategický TODO 1-10

Legenda:

- [x] hotovo
- [ ] chybí nebo je potřeba výrazně dopracovat

Aktuální progress:

- [x] Blok 1. Důvěra a bezpečnost je zhruba na 95 %
- [ ] Celá roadmapa 1-10 je zatím na zhruba 12 %

### 1. Důvěra a bezpečnost

- [x] Přidat audit log pro všechny citlivé admin akce: schválení, refund, změny stavů.
- [x] Nasadit rate limiting na login, registraci, chat a booking endpointy.
- [x] Zpřísnit validaci uploadů a kontroly MIME / velikosti na backendu.
- [x] Přidat TOTP 2FA pro uživatele i admin účet.
- [x] Přidat ověřený telefon a trust badges pro veřejné profily a nabídky.
- [ ] Přidat detekci podezřelých refundů a neobvyklých admin akcí.

### 2. Finance a provoz

- [ ] Udělat CSV export plateb, refundů a wallet pohybů.
- [x] Přidat přehled payment success / refund / failed payments v adminu.
- [ ] Ujasnit a zakódovat storno a refund policy podle pravidel.
- [x] Přidat reason tracking pro refundy včetně režimu refundu.
- [ ] Připravit základ pro payout logiku barberům.
- [ ] Přidat alerty na stuck payments, větší objem refundů a anomálie.

### 3. Booking engine

- [x] Přidat opakované rezervace.
- [x] Podpořit blackout dates a blokace času přes blocked ranges.
- [ ] Přidat čekací listinu pro obsazené termíny.
- [ ] Zavést no-show flow pro klienta i barbera.
- [x] Vylepšit kolizní logiku při změnách dostupnosti a rezervací.
- [ ] Přidat možnost přesunu rezervace místo rušení a vytváření nové.

### 4. Komunikace

- [ ] Předělat e-maily do hezčích HTML šablon s jasným CTA.
- [ ] Přidat SMS / WhatsApp notifikace pro kritické události.
- [x] Posílat připomínku před termínem.
- [x] Přidat follow-up po dokončení služby s výzvou na recenzi.
- [ ] Přidat re-engagement flow pro neaktivní klienty.
- [x] Dopsat komunikační flow pro platby, storna, refundy a expirace.

### 5. Barber growth tools

- [ ] Přidat promo kódy a slevové akce.
- [ ] Umožnit balíčky služeb.
- [ ] Přidat upsell typu vousy + styling + VIP.
- [x] Vylepšit barber profil o galerii, kategorie služeb a délku služby.
- [x] Přidat statistiky výkonu nabídek a základní konverzní funnel.
- [ ] Umožnit zvýrazněné nabídky nebo featured placement.

### 6. Klientský zážitek

- [x] Přidat oblíbené barbery.
- [x] Přidat rychlé znovuobjednání podle minulé rezervace.
- [x] Zlepšit checkout flow a platební jistotu.
- [x] Udělat lepší wallet historii pro klienta.
- [x] Přidat fakturační / platební přehled klienta a barbera.
- [ ] Přidat doporučení termínů a relevantních barberů.

### 7. Admin a support

- [ ] Udělat detail uživatele s historií aktivit.
- [ ] Přidat interní admin poznámky k uživatelům a rezervacím.
- [ ] Udělat support / dispute workflow.
- [x] Přidat přehled problémových bookingů, refundů a plateb na jednom místě.
- [x] Umožnit snadné dohledání refundů, plateb, detailů a timeline.
- [ ] Přidat admin dashboard pro incidenty a support queue.

### 8. Data a analytika

- [ ] Změřit celý funnel od návštěvy po rezervaci a platbu detailněji.
- [ ] Přidat metriky repeat bookings, retention a churn.
- [x] Vyhodnocovat základní výkon přes města, nabídky, rezervace a aktivitu.
- [x] Měřit payment success / refund / failed payments v admin přehledu.
- [ ] Měřit refund rate podle barbera / služby.
- [ ] Udělat měsíční reporting pro business review.

### 9. Mobile polish

- [x] Zjednodušit formuláře a základní flow na mobilu.
- [x] Přidat skenovatelnější CTA, filtry a booking cards.
- [ ] Zrychlit práci s fotkami a videi na mobilu.
- [x] Vyladit dashboard a admin na menší displeje v základu.
- [ ] Zlepšit čitelnost timeline, filtrů a payment detailů na telefonu ještě víc.
- [x] Omezit zbytečné kroky v mobilním booking flow.

### 10. Technická připravenost

- [ ] Nasadit error tracking a centralizované logy.
- [x] Přidat monitoring přes healthchecky a Docker provozní kontrolu.
- [ ] Dopsat backup a recovery postupy.
- [x] Rozšířit testy pro payment / admin edge cases.
- [x] Přidat seedovací demo scénáře a test fixtures.
- [ ] Připravit release checklist a incident playbook.
