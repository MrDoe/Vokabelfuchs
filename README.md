# Vokabelfuchs

Eigenständiger Vokabeltrainer (Deutsch → Englisch), herausgelöst aus **Lesedetektivin**:
Buchseite mit Kamera oder Dateiauswahl fotografieren, Vokabeln per Vision-KI lesen und in einer
Korrekturliste übernehmen. Beim Üben erscheint nur der deutsche Begriff; die englische Übersetzung
wird mit dem Apple Pencil geschrieben und – ohne OCR – optional von einem Entscheidungsmodell als
Hinweis geprüft. Danach entscheidet das Kind selbst mit „Gewusst / Noch üben".

Alles läuft offline-first im Browser (IndexedDB + localStorage), es gibt keinen Server und keine
Cloud. Der einzige Netzwerkzugriff ist der konfigurierte OpenAI-kompatible KI-Anbieter.

## Funktionen

- **Scannen**: Foto aufnehmen oder auswählen, im Browser auf max. 2000 px verkleinern (Metadaten
  werden durch Neu-Encoding entfernt), von der KI als Vokabelpaare einlesen lassen, Korrekturliste
  prüfen, Auswahl übernehmen. `needsReview` lässt sich von der KI nicht abschalten, wenn etwas
  nicht wörtlich auf der Seite steht.
- **Üben**: Vokabeln werden nach Sets gruppiert (Vokabeln ohne Set einzeln). Jedes Wort bekommt ein
  Tintenfeld; sobald alle Wörter einer Einheit geschrieben sind, wird die Tinte automatisch an den
  Entscheidungsdienst geschickt (sofern ein Anbieter konfiguriert ist) und danach die Lösung
  angezeigt. Das Kind markiert die Einheit als „Gewusst" oder „Noch üben".
- **Lehrerbereich** (PIN-geschützt, Standard-PIN `1234`): Vokabeln manuell hinzufügen, Sets anlegen,
  umbenennen und auflösen, Vokabeln bearbeiten/löschen, Handschrift optional prüfen lassen sowie
  die KI-Anbindung konfigurieren.
- **Einstellungen** (PIN-geschützt): Schriftgröße, Bewegungen reduzieren, PIN ändern, Lerndaten
  löschen.
- **PWA**: Manifest, Service Worker und Icons für Installation auf iPad/Desktop.
- **Datenschutz**: Foto verlässt das Gerät nur für den Scan an den konfigurierten Anbieter und wird
  nie in IndexedDB gespeichert. Schlüssel liegen lokal im Browser.

## Schnellstart

```bash
npm install
npm run dev
```

Dann `http://localhost:5173` öffnen.

### Im lokalen Netzwerk (iPad)

```bash
npm run build
npm run preview -- --host 0.0.0.0 --port 4173
```

Auf dem iPad `http://<LAN-IP>:4173` öffnen. Für PWA-Installation/Service Worker braucht es HTTPS.

## KI einrichten

1. **Lehrer** öffnen (Standard-PIN `1234`) → **KI-Anbindung**.
2. Anbieter hinzufügen: jede OpenAI-kompatible Chat-Completions-API (`/chat/completions`).
   Für den Scan muss das Modell Bilder lesen können.
3. Base-URL, Modell und Schlüssel eintragen → **Verbindung testen** → **Aktivieren**.
4. Optional Preset **OpenCode Go (Beam)**: nutzt `<eigene Origin>/beam/v1`. In Produktion leitet ein
   Reverse Proxy `/beam` an den lokalen Proxy weiter; in der Entwicklung erledigt das `vite.config.ts`.
   Auf dem PC: `BEAM_API_KEY=<Go-Key> npm run proxy:beam`.

Die Handschriftprüfung nutzt denselben Anbieter über `<baseURL>/systemone`
(System-One-Entscheidung, Modell `jev-1.13-free`). Ohne Anbieter werden die Lösungen trotzdem
angezeigt, nur ohne Hinweis.

## Befehle

```bash
npm run dev        # Entwicklungsserver
npm run build      # Typecheck + Produktionsbuild
npm run preview    # Produktionsbuild lokal ausliefern
npm test           # Vitest
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
```

## Technik

| Baustein | Verwendung |
| --- | --- |
| Vite 8 + React 19 + TypeScript 6 | Build und UI |
| Tailwind CSS 4 | Design-Tokens und Utilities |
| Zustand 5 | Einstellungen (localStorage) |
| Dexie 4 (IndexedDB) | Vokabeln, handschriftliche Antworten, KI-Anbieter |
| Zod 4 | Validierung der KI-Antworten |
| vite-plugin-pwa | Manifest und Service Worker |
| Vitest | Tests |

### Projektstruktur

```
src/
  components/        AppShell, PIN-Gate, UI-Primitives
  features/
    ai/              Client, Entscheidungsdienst, JSON-Extraktion, Beam-Migration
    pencil/          Handschrift-Canvas (GapInk) und Zeichenlogik
    settings/        Zustand-Store
    vocab/           Scan, Schema, Prompt, Sets, Repository, Prüfung, Tintenfeld
  lib/               Typen, Dexie, Router, Hooks, Textlogik
  screens/           Vokabeltrainer, Einstellungen, Lehrerbereich
```
