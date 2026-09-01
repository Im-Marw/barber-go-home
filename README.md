# Marketplace Web

Jednoduchy web s prihlasenim, registraci a volbou role:

- `poptavajici`
- `nabizejici`

## Spusteni v Dockeru

1. Zkopiruj `.env.example` do `.env` pokud chces lokalni beh mimo Docker.
2. Spust:

```bash
docker compose up --build
```

3. Otevri:

```text
http://localhost:3000
```

Pro lokalni test e-mailu je po spuštění Dockeru k dispozici:

```text
http://localhost:8025
```

Testovací formulář v aplikaci najdeš na:

```text
http://localhost:3000/dev/mail
```

## Co aplikace umi

- frontend v cistem HTML, CSS a JavaScriptu
- registrace uzivatele
- prihlaseni a odhlaseni
- ulozeni hesla jako hash
- role `poptavajici` nebo `nabizejici`
- dashboard po prihlaseni
- vytvareni poptavek
- vytvareni nabidek
- vypis vsech poptavek a nabidek
- PostgreSQL databaze v Dockeru

## Lokalni vyvoj bez Dockeru

1. Nainstaluj zavislosti:

```bash
npm install
```

2. Nastav `.env`
3. Spust databazi
4. Inicializuj tabulky:

```bash
npm run db:init
```

5. Spust aplikaci:

```bash
npm run dev
```
