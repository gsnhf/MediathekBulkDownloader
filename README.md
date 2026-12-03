# Mediathek Finder

Eine kleine Weboberfläche für die Filmliste von [MediathekViewWeb](https://mediathekviewweb.de/). Die Anwendung kann auf einem Raspberry Pi in Docker laufen; die Suche wird vom Browser direkt an MediathekViewWeb gesendet. Video-Dateien werden ebenfalls vom Browser geladen und nicht auf dem Raspberry Pi zwischengespeichert.

## Start mit Docker

Im Projektverzeichnis:

```sh
docker compose up -d --build
```

Danach ist die Oberfläche unter `http://<raspberry-pi>:8080` erreichbar.

## Start ohne Docker

Die Anwendung ist statisch und benötigt keine Installation von Node.js oder npm. Mit Python 3 kannst du den Projektordner direkt als Webserver bereitstellen:

```sh
cd /pfad/zu/MediathekBulkDownloader
python3 -m http.server 8080 --bind 0.0.0.0
```

Öffne danach `http://localhost:8080` auf demselben Computer oder `http://<server-ip>:8080` von einem anderen Gerät im Heimnetz. Beende den Server mit `Ctrl+C`.

Der Python-Server verwendet HTTP. Bei Zugriff über die IP-Adresse eines anderen Computers blockiert der Browser deshalb die Auswahl eines lokalen Zielordners. Dafür muss die Seite über HTTPS bereitgestellt werden. Auf demselben Computer funktioniert die Ordnerauswahl über `localhost`.

## Suche

Ein normaler Begriff sucht standardmäßig in Thema und Titel. Die Suchsyntax von MediathekViewWeb wird unterstützt:

| Filter | Bedeutung | Beispiel |
| --- | --- | --- |
| `!` | Sender | `!ARD` |
| `#` | Thema | `#Doku` |
| `+` | Titel | `+Schokolade` |
| `*` | Beschreibung | `*Berlin` |
| `>` | länger als (Minuten) | `>80` |
| `<` | kürzer als (Minuten) | `<10` |

Beispiel: `!ZDFinfo #Weltall #Universum >30`. Die Option „Überall suchen“ bezieht unselektierte Begriffe zusätzlich auf Sender und Beschreibung. „Zukünftige Sendungen“ schließt angekündigte Inhalte ein.

## Download und Speicherort

Qualität, Zielordner und Parallelität der ausgewählten Download-Liste lassen sich in der Oberfläche auswählen. Es können 1, 2 oder maximal 3 Dateien gleichzeitig geladen werden (Standard: 2). Nach der Ordnerauswahl zeigt die Oberfläche den Ordnernamen an. Der Browser gibt einer Webseite aus Datenschutzgründen keinen vollständigen lokalen Pfad frei. Jeder laufende Download hat eine eigene Fortschrittsanzeige und kann einzeln abgebrochen werden; „Alle abbrechen“ stoppt zusätzlich die Warteschlange.

Die Sprache kann zwischen Deutsch und Englisch umgeschaltet werden; das helle oder dunkle Design lässt sich über die Schaltfläche in der Kopfzeile wechseln.

Beim Abbruch wird der Schreibstream der Datei abgebrochen. Der Browser verwirft dabei die noch nicht bestätigte temporäre Datei, sodass keine unvollständige Videodatei im Zielordner verbleibt.

Die Ordnerauswahl benötigt einen aktuellen Chromium-basierten Browser und einen sicheren Ursprung (HTTPS oder `localhost`). Wenn du die Anwendung unter `http://<raspberry-pi>:8080` aufrufst, blockiert der Browser die Ordnerauswahl aus Sicherheitsgründen. Öffne sie dafür über einen HTTPS-Reverse-Proxy oder direkt auf demselben Computer über `localhost`. Die Anwendung zeigt den Grund an, falls die Browserfunktion nicht verfügbar ist. Die Ordnerauswahl bleibt im Arbeitsspeicher des Browser-Tabs und wird nicht auf dem Server gespeichert.

Falls die Ordnerauswahl nicht verfügbar ist, startet die Anwendung den Download über den Browser. In diesem Fall gilt der in den Browser-Einstellungen festgelegte Download-Ordner; aktiviere dort bei Bedarf „Vor dem Download nach dem Speicherort fragen“. Fortschritt und Abbrechen übernimmt dann die Download-Übersicht des Browsers. Manche Sender stellen nur Streams oder eingeschränkte Download-URLs bereit.

## Betrieb

Die Weboberfläche enthält keine Serverkomponente und speichert keine Suchverläufe oder Videos. Zum Aktualisieren nach Änderungen:

```sh
docker compose up -d --build
```

## Tests

Die Tests benötigen Node.js; zusätzliche Pakete müssen nicht installiert werden:

```sh
node --test
```

GitHub Actions führt diesen Testlauf bei Pushes und Pull Requests automatisch aus.

## Lizenz

Für dieses Projekt wurde noch keine Open-Source-Lizenz festgelegt. Eine Veröffentlichung auf GitHub erteilt ohne Lizenz keine Erlaubnis zur Weiterverwendung; vor einer Veröffentlichung mit beabsichtigter Weiterverwendung ist eine passende Lizenz auszuwählen.
