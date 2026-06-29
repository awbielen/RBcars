# RBcars z panelem diagnosty

Projekt zawiera stronę warsztatu RBcars oraz panel diagnosty oparty o Node.js, Express i SQLite.

## Uruchomienie lokalne

```bash
npm install
npm start
```

Po uruchomieniu otwórz:

- strona główna: `http://localhost:3000`
- logowanie do panelu: `http://localhost:3000/auth.html`

## Konto testowe administratora

- login: `admin`
- hasło: `admin1`

Po wdrożeniu zmień dane administratora w pliku `.env` na podstawie `.env.example`.

## Funkcje panelu

- rejestracja i logowanie diagnostów,
- hasła zapisywane jako hash bcrypt,
- reset hasła przez link e-mail albo log w konsoli w trybie lokalnym,
- baza klientów, pojazdów i terminów kolejnych badań technicznych,
- przygotowanie lub wysyłka SMS przez Twilio,
- konto admina widzi wszystkie wpisy i może usuwać rekordy.

## Ważne przed wdrożeniem

1. Ustaw własny `JWT_SECRET` w `.env`.
2. Zmień domyślne konto admina przez `ADMIN_EMAIL` i `ADMIN_PASSWORD`.
3. Skonfiguruj SMTP, jeśli reset hasła ma wysyłać wiadomości e-mail.
4. Skonfiguruj Twilio, jeśli SMS-y mają być wysyłane naprawdę.
5. Przy publicznym wdrożeniu użyj HTTPS oraz dopilnuj zgód SMS/RODO.


## Użycie z Live Server / portem 5500

Panel można otwierać także przez Live Server, np. `http://127.0.0.1:5500/public/auth.html`, ale backend Node musi być cały czas uruchomiony na porcie 3000:

```bash
npm start
```

Pliki panelu automatycznie wykryją, że strona działa na porcie innym niż 3000 i wyślą zapytania API do `http://localhost:3000`.

Jeżeli używasz resetowania hasła na porcie 5500, ustaw w pliku `.env`:

```env
APP_URL=http://127.0.0.1:5500/public
```
