# Wypad — Organizator wyjazdu ze znajomymi

Nowoczesna, ciemna aplikacja webowa (PWA, mobile-first) do wspólnej organizacji wyjazdu ze znajomymi. Działa z synchronizacją na żywo (SSE), wbudowaną bazą SQLite (`node:sqlite`) oraz dostępem przez tajne linki zaproszenia z podziałem na role **uczestnika** i **organizatora**.

## Funkcje

- **Przegląd (Dashboard)** — podsumowanie wyjazdu, odliczanie, szybkie akcje, mini „Teraz gra”, skrót rozliczeń, najbliższy plan, aktywna ankieta i ostatnia aktywność.
- **Kolejka muzyczna** — dodawanie utworów z **YouTube i Spotify** (z osadzonym odtwarzaczem dla „Teraz gra”), głosowanie góra/dół (1 głos na urządzenie), przeciąganie kolejności (drag & drop + strzałki na telefonie), tagi klimatu oraz historia zagranych z przywracaniem.
- **Wydatki i rozliczenia (PLN)** — liczenie na pełnych groszach, równy podział na wybrane osoby, optymalizacja przelewów „Kto komu ile”, numery **BLIK** przy uczestnikach (kopiowanie 1 kliknięciem), **kopiowanie podsumowania na WhatsApp/Messenger**, oznaczanie jako **Rozliczone**, historia zmian wydatków (audit log) oraz **eksport CSV** (BOM UTF-8).
- **Notatki** — kolorowe karteczki tekstowe, przypinanie na górze, wyszukiwarka, filtrowanie po kolorze, autor.
- **Tabele** — elastyczne arkusze z typami kolumn (`tekst`, `liczba`, `kwota PLN`, `checkbox`, `status`, `data`, `osoba`), widokiem **kart na telefonie** i pełną siatką na desktopie, edycją inline, sortowaniem, filtrowaniem, sumowaniem, szablonami oraz **eksportem CSV**.
- **Harmonogram** — oś czasu podzielona na dni z godzinami, lokalizacjami, kategoriami i linkami do map.
- **Ankiety i głosowania** — pojedynczy lub wielokrotny wybór, zamykanie/otwieranie, live procenty (1 głos na urządzenie).
- **Lista pakowania** — podział na rzeczy wspólne i indywidualne, kategorie, ilości, pasek postępu i czyszczenie spakowanych.
- **Ekipa** — uczestnicy z awatarami, rolami, numerem BLIK i szybkim bilansem wydatków.
- **PWA** — manifest, ikona i lekki service worker („Dodaj do ekranu głównego”).

## Autoryzacja i role

Aplikacja korzysta z **dwóch tajnych linków zaproszenia** (`/join/<token>`) ustawiających podpisane ciasteczko sesji `HttpOnly; SameSite=Lax` (z flagą `Secure` przy HTTPS):

- **Link uczestnika (`INVITE_TOKEN`)** — codzienna obsługa wyjazdu. Uczestnik może edytować/usuwać wyłącznie własne wpisy w wydatkach i nie ma dostępu do ustawień wyjazdu, kopii zapasowej ani czyszczenia danych.
- **Link organizatora (`ADMIN_TOKEN`)** — pełny dostęp, w tym edycja ustawień wyjazdu, eksport kopii JSON, reset/czyszczenie bazy, podgląd obu linków oraz rotacja linku uczestnika z poziomu UI (**Link i QR → Nowy link uczestnika**).

Serwer posiada wbudowany rate limiting na `/join/<token>` (20 prób/min/IP) oraz operacje zapisu API (120/min/IP), a także nagłówki bezpieczeństwa (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

## Wymagania

- **Node.js 22.5+** (testowane na Node 24.18 — wykorzystuje wbudowany moduł `node:sqlite`).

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

> Jeśli nie podasz `INVITE_TOKEN`, `ADMIN_TOKEN` lub `SESSION_SECRET`, serwer wygeneruje je automatycznie przy pierwszym starcie i zapisze w katalogu `data/` (ignorowanym przez Git).

```bash
npm install
npm run build
npm start
```

Po starcie serwer wypisze w konsoli oba linki zaproszenia (uczestnika i organizatora).

## Tryb developerski

W dwóch terminalach:

```bash
npm run dev:server   # backend API + SSE na porcie 3001
npm run dev          # Vite dev server na porcie 5173 z proxy /api
```

## Testy

```bash
npm test
```

Uruchamia testy jednostkowe i integracyjne (parser linków YouTube/Spotify, silnik rozliczeń na groszach, autoryzacja i role `/join/<token>`, blokady `403`, CRUD, głosowania, eksport CSV oraz QR).
