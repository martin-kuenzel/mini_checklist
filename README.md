# mini_checklist

Kleine Checklisten-App für den Browser: mehrere Listen, Kategorien, abhakbare Einträge mit formatiertem Text (Quill), Sortieren per Drag & Drop (auch auf Touch-Geräten) und eine druckbare Textausgabe. Ein kleiner Express-Server liefert nur die statischen Dateien aus.

**Online benutzen:** <https://martin-kuenzel.github.io/mini_checklist/>

## Start

Voraussetzung: Node.js 22 oder neuer.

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
| `static/js/glob.js` | Hilfsfunktion `cKey` (eindeutige Schlüssel) |
| `static/js/model.js` | Datenmodell: Standardliste, Prüfung und Bereinigung der Struktur (`normalizeStorage`) |
| `static/js/srvStore.js` | Klasse `srvStore`: Laden, Speichern und alle Änderungen an den Daten |
| `static/js/sanitize.js` | Bereinigung von HTML-Inhalten mit DOMPurify (`sanitizeHtml`), Umwandlung in reinen Text |
| `static/js/imageToCanvas.js` | Quill-Modul: verkleinert große Bilder |
| `static/js/render.js` | Aufbau der Oberfläche aus den aktuellen Daten, Meldungen |
| `static/js/UIManager.js` | Bedienung: alle Aktionen (`actions`) und ihre Fehlerbehandlung |
| `static/js/dragDrop.js` | Verschieben von Einträgen per Drag & Drop |
| `static/js/checklist.js` | Start der App, Upload, Download und druckbare Ausgabe |
| `static/js/DragDropTouch.js` | Fremdcode: Drag & Drop auf Touch-Geräten durch langes Drücken; eigene Anpassungen sind mit `mini_checklist` kommentiert |
| `scripts/build-pages.js` | erzeugt die Online-Version in `dist/` |
| `.github/workflows/` | CI und Veröffentlichung der Online-Version |
| `test/` | Tests |

Für den Server gibt es keinen Build-Schritt, nur für die [Online-Version](#online-version-github-pages). Die Skripte sind klassische `<script>`-Dateien mit globalen Namen, daher zählt die Reihenfolge in `checklist.html`: `glob.js`, `model.js`, `srvStore.js`, `sanitize.js`, `imageToCanvas.js`, `render.js`, `UIManager.js`, `dragDrop.js`, `checklist.js` und zuletzt `DragDropTouch.js`.

## Online-Version (GitHub Pages)

Jeder Push auf `dev` startet den Workflow `pages.yml`: Er testet, baut mit `npm run build:pages` den Ordner `dist/` und ersetzt damit den Branch `gh-pages`, den GitHub Pages ausliefert. `gh-pages` nie von Hand ändern, der nächste Lauf überschreibt ihn.

Einmalig einzustellen, sobald der Branch existiert: **Settings > Pages > Deploy from a branch > `gh-pages` / `(root)`**.

- **Daten:** Auch hier bleiben die Listen im Browser und werden nicht an GitHub übertragen. Sie sind von einer lokalen Installation getrennt; übertragen lassen sie sich mit **Download** und **Upload**.
- **Gemeinsamer Speicher:** Alle Seiten unter `martin-kuenzel.github.io` teilen sich denselben Browser-Speicher (gleicher Origin). Andere dort veröffentlichte Projekte könnten die Listen also lesen und ändern.
- **CSP:** GitHub Pages sendet keine eigenen Header. Der Build übernimmt die CSP deshalb aus `app.js` in ein `<meta>`-Tag. `frame-ancestors` ist dort nicht erlaubt und fehlt, die Online-Version lässt sich also in fremde Seiten einbetten.

## Erweitern

**Neue Aktion** (z. B. ein weiterer Button):

1. Datenänderung als Methode in `srvStore` ergänzen. Sie ändert `this.storage`, speichert mit `save()` und gibt ein Promise zurück, das bei Fehlern ablehnt.
2. Button mit `data-action="..."` anlegen: in `render.js` (Hilfsfunktion `button`) oder fest in `checklist.html`. Inline-Handler wie `onclick="..."` blockiert die CSP.
3. Handler unter demselben Namen im Objekt `actions` in `UIManager.js` eintragen. Er wartet auf das Promise und zeichnet dann neu, z. B. mit `renderChecklist()`. Fehler zeigt `runAction` automatisch an.
4. Test in `test/` ergänzen.

**Neues Feld in den gespeicherten Daten:**

1. In `normalizeStorage` (`model.js`) aufnehmen und prüfen. Unbekannte Felder werden dort verworfen, das neue Feld ginge sonst verloren.
2. Für fehlende Werte einen Standard vorsehen, damit alte Listen und Backups lesbar bleiben.
3. Bei Bedarf `createDefaultStorage` ergänzen und einen Test mit alten Daten ohne das Feld schreiben.

## Sicherheit

- **Kein Login:** Wer den Server erreicht, kann die App öffnen, sieht aber nicht die Listen anderer Browser.
- **CSP:** `app.js` setzt die Content-Security-Policy als Header. Skripte sind nur vom eigenen Server und von `cdn.jsdelivr.net` erlaubt, Inline-Skripte nicht. Neue externe Quellen müssen dort eingetragen werden und gelten dann auch für die Online-Version.
- **HTML-Inhalte:** Der Text eines Eintrags ist HTML und kann aus einer fremden Upload-Datei stammen. `normalizeStorage` prüft nur die Struktur und bereinigt dieses HTML **nicht**; dafür ist `sanitizeHtml` (`sanitize.js`) da, das vor jeder Ausgabe in die Seite aufgerufen werden muss. Titel und anderer reiner Text werden nie als HTML eingefügt, sondern über die Hilfsfunktion `h()` (`render.js`) oder `textContent` als Text gesetzt.
- **SRI:** CDN-Dateien werden mit fester Version und `integrity`-Hash eingebunden. Beim Versionswechsel URL und Hash gemeinsam ändern (Beispiel KaTeX):

  ```sh
  curl -fsS -o lib.js https://cdn.jsdelivr.net/npm/katex@0.16.47/dist/katex.min.js \
    && openssl dgst -sha384 -binary lib.js | openssl base64 -A
  ```

  Das Ergebnis mit vorangestelltem `sha384-` als `integrity` eintragen, `crossorigin="anonymous"` beibehalten und danach in der Browserkonsole auf Fehler prüfen. Dependabot aktualisiert diese CDN-Versionen nicht, nur npm-Pakete und GitHub Actions. Bei DOMPurify muss die Version in `package.json` zusammen mit der Seite geändert werden, damit die Tests die ausgelieferte Version prüfen; ein Test kontrolliert das.

## Tests

```sh
npm test
```

Die Tests nutzen den in Node.js eingebauten Test-Runner (`node --test`). Die CI führt sie bei jedem Push und Pull Request mit Node 22, 24 und 26 aus und prüft die Produktivabhängigkeiten mit `npm audit`.

## Lizenz

ISC (laut `package.json`).
