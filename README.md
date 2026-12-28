# Wypad

Aplikacja webowa do organizacji wyjazdu ze znajomymi. Działa z synchronizacją na żywo (SSE), wbudowaną bazą SQLite (`node:sqlite`) i dostępem przez dwa linki zaproszenia: dla uczestnika i dla organizatora.

## Funkcje

- Przegląd: podsumowanie wyjazdu, odliczanie do startu, skrót rozliczeń, najbliższy plan, aktywna ankieta i ostatnia aktywność.
- Wydatki i rozliczenia (PLN): liczenie na groszach, równy podział na wybrane osoby, optymalizacja przelewów „Kto komu ile”, numery BLIK przy uczestnikach, kopiowanie podsumowania na WhatsApp/Messenger, oznaczanie jako rozliczone, historia zmian i eksport CSV (UTF-8 BOM).
- Notatki: kolorowe karteczki tekstowe z przypinaniem, wyszukiwarką i filtrem kolorów.
- Tabele: własne kolumny (`tekst`, `liczba`, `kwota PLN`, `checkbox`, `status`, `data`, `osoba`), widok kart na telefonie i siatka na desktopie, edycja inline, sortowanie, filtrowanie, sumowanie, szablony i eksport CSV.
- Harmonogram: plan podzielony na dni z godzinami, miejscami, kategoriami i linkami do map.
- Ankiety: pojedynczy lub wielokrotny wybór, zamykanie i otwieranie, jeden głos na urządzenie.
- Lista pakowania: rzeczy wspólne i indywidualne, kategorie, ilości, pasek postępu i usuwanie zaznaczonych.
- Ekipa: lista uczestników z awatarami, rolami, numerem BLIK i bilansem wydatków.
- PWA: manifest, ikona i lekki service worker do przypięcia na ekranie głównym.

## Autoryzacja i role

Dostęp działa przez dwa linki `/join/<token>`, które ustawiają podpisane ciasteczko sesji `HttpOnly; SameSite=Lax` (z flagą `Secure` przy HTTPS):

- `INVITE_TOKEN` (uczestnik): codzienna obsługa wyjazdu. Uczestnik może edytować i usuwać tylko własne wpisy w wydatkach. Nie ma dostępu do ustawień wyjazdu, kopii zapasowej ani czyszczenia danych.
- `ADMIN_TOKEN` (organizator): pełny dostęp, w tym edycja ustawień wyjazdu, eksport kopii JSON, reset i czyszczenie bazy, podgląd obu linków oraz generowanie nowego linku uczestnika w panelu Link i QR.

Serwer limituje liczbę żądań na `/join/<token>` (20/min na IP) i zapisy API (120/min na IP) oraz wysyła nagłówki `X-Content-Type-Options`, `X-Frame-Options` i `Referrer-Policy`.

## Wymagania

Node.js 22.5 lub nowszy (testowane na Node 24.18, korzysta z wbudowanego `node:sqlite`).

## Konfiguracja i uruchomienie

Skopiuj `.env.example` i ustaw zmienne środowiskowe na serwerze:

```env
PUBLIC_URL=https://wypad.twojadomena.pl
INVITE_TOKEN=tajny_token_uczestnika
ADMIN_TOKEN=tajny_token_organizatora
SESSION_SECRET=losowy_dlugi_sekret_min_32_znaki
PORT=3001
DB_PATH=./data/wypad.sqlite
```

Jeśli nie podasz `INVITE_TOKEN`, `ADMIN_TOKEN` lub `SESSION_SECRET`, serwer wygeneruje je przy pierwszym starcie i zapisze w katalogu `data/` (ignorowanym przez Git).

```bash
npm install
npm run build
npm start
```

Po starcie serwer wypisze w konsoli oba linki zaproszenia.

## Tryb developerski

W dwóch terminalach:

```bash
npm run dev:server   # backend API i SSE na porcie 3001
npm run dev          # Vite dev server na porcie 5173 z proxy /api
```

## Testy

```bash
npm test
```

Uruchamia testy silnika rozliczeń na groszach, autoryzacji i ról `/join/<token>`, blokad `403`, pustego stanu startowego oraz eksportu CSV.
