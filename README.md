# mini_checklist

Kleine Checklisten-App für den Browser: mehrere Listen, Kategorien, abhakbare Einträge mit formatiertem Text (Quill), Sortieren per Drag & Drop (auch auf Touch-Geräten) und eine druckbare Textausgabe. Ein kleiner Express-Server liefert nur die statischen Dateien aus.

## Start

Voraussetzung: Node.js 20 oder neuer.

```sh
npm ci
npm start
```

Danach <http://localhost:4242> öffnen. Bibliotheken wie Bootstrap und Quill kommen von einem CDN, der Browser braucht also Internetzugang.

| Variable | Bedeutung | Standard |
| --- | --- | --- |
| `PORT` | Port des Servers | `4242` |
| `HOST` | Adresse, an die der Server gebunden wird (optional), z. B. `127.0.0.1` für nur lokalen Zugriff | nicht gesetzt |

Alternativ kann jeder Webserver den Ordner `static/` ausliefern (Startseite: `checklist.html`). Die Sicherheits-Header muss er dann selbst setzen.

## Daten und Backup

Alle Listen liegen **nur im Browser** (IndexedDB über localforage), getrennt je Browserprofil und Adresse. Der Server speichert nichts und hat kein Login. Es gibt keine Synchronisierung zwischen Geräten; wer die Websitedaten löscht, verliert die Listen. Auch ein anderer Port oder Hostname zeigt einen eigenen, leeren Bestand.

- **Sichern:** Liste auswählen, dann **Download**. Die JSON-Datei enthält nur die gerade geöffnete Liste, also jede Liste einzeln sichern.
- **Wiederherstellen:** **Upload** und die JSON-Datei wählen. Gibt es die Liste schon oder ist es die DEFAULT-Liste, wird der Import als neue Liste angelegt; nichts wird überschrieben.

## Aufbau

| Pfad | Aufgabe |
| --- | --- |
| `index.js` | startet den Server |
| `app.js` | Express-App: statische Dateien und Sicherheits-Header (CSP) |
| `static/checklist.html` | Seite, CDN-Einbindungen, Reihenfolge der Skripte |
| `static/css/checklist.css` | eigene Styles |
| `static/js/glob.js` | Hilfsfunktionen (`html_enc`, `cKey`) |
| `static/js/model.js` | Datenmodell: Standardliste, Prüfung und Bereinigung der Struktur (`normalizeStorage`) |
| `static/js/srvStore.js` | Klasse `srvStore`: Laden, Speichern und alle Änderungen an den Daten |
| `static/js/UIManager.js` | Darstellung und Bedienung der Liste |
| `static/js/checklist.js` | Start der App |
| `static/js/DragDropTouch.js` | Fremdcode: Drag & Drop auf Touch-Geräten |
| `test/` | Tests |

Es gibt keinen Build-Schritt. Die Skripte sind klassische `<script>`-Dateien mit globalen Namen, daher zählt die Reihenfolge in `checklist.html`: `glob.js`, `model.js`, `srvStore.js`, dann die UI-Dateien, `checklist.js` zuletzt.

## Erweitern

**Neue Aktion** (z. B. ein weiterer Button):

1. Datenänderung als Methode in `srvStore` ergänzen. Sie ändert `this.storage`, speichert mit `save()` und gibt ein Promise zurück, das bei Fehlern ablehnt.
2. Button und Event-Handler in den UI-Dateien anlegen, per `addEventListener`. Inline-Handler wie `onclick="..."` blockiert die CSP.
3. Im Handler auf das Promise warten, dann neu zeichnen; Fehler anzeigen.
4. Test in `test/` ergänzen.

**Neues Feld in den gespeicherten Daten:**

1. In `normalizeStorage` (`model.js`) aufnehmen und prüfen. Unbekannte Felder werden dort verworfen, das neue Feld ginge sonst verloren.
2. Für fehlende Werte einen Standard vorsehen, damit alte Listen und Backups lesbar bleiben.
3. Bei Bedarf `createDefaultStorage` ergänzen und einen Test mit alten Daten ohne das Feld schreiben.

## Sicherheit

- **Kein Login:** Wer den Server erreicht, kann die App öffnen, sieht aber nicht die Listen anderer Browser.
- **CSP:** `app.js` setzt die Content-Security-Policy als Header. Skripte sind nur vom eigenen Server und von `cdn.jsdelivr.net` erlaubt, Inline-Skripte nicht. Neue externe Quellen müssen dort eingetragen werden.
- **HTML-Inhalte:** Der Text eines Eintrags ist HTML und kann aus einer fremden Upload-Datei stammen. `normalizeStorage` prüft nur die Struktur und bereinigt dieses HTML **nicht**; das muss vor jeder Ausgabe in die Seite geschehen. Titel und anderer reiner Text gehören durch `html_enc` oder in `textContent`.
- **SRI:** CDN-Dateien werden mit fester Version und `integrity`-Hash eingebunden. Beim Versionswechsel URL und Hash gemeinsam ändern (Beispiel KaTeX):

  ```sh
  curl -fsS -o lib.js https://cdn.jsdelivr.net/npm/katex@0.11.0/dist/katex.min.js \
    && openssl dgst -sha384 -binary lib.js | openssl base64 -A
  ```

  Das Ergebnis mit vorangestelltem `sha384-` als `integrity` eintragen, `crossorigin="anonymous"` beibehalten und danach in der Browserkonsole auf Fehler prüfen. Dependabot aktualisiert diese CDN-Versionen nicht, nur npm-Pakete und GitHub Actions.

## Tests

```sh
npm test
```

Die Tests nutzen den in Node.js eingebauten Test-Runner (`node --test`). Die CI führt sie bei jedem Push und Pull Request mit Node 20, 22 und 24 aus und prüft die Produktivabhängigkeiten mit `npm audit`.

## Lizenz

ISC (laut `package.json`).
