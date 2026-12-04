# Mediathek Finder

A lightweight web interface for the catalogue provided by [MediathekViewWeb](https://mediathekviewweb.de/). The app can run in Docker on a Raspberry Pi. Searches are sent directly from the browser to MediathekViewWeb, and video files are downloaded by the browser to the user's computer rather than being stored on the Raspberry Pi.

## Run with Docker

From the project directory:

```sh
docker compose up -d --build
```

The app will be available at `http://<raspberry-pi>:8080`.

## Run without Docker

The app is static and does not require Node.js or npm to run. Use Python 3 to serve the project directory:

```sh
cd /path/to/MediathekBulkDownloader
python3 -m http.server 8080 --bind 0.0.0.0
```

Then open `http://localhost:8080` on the same computer, or `http://<server-ip>:8080` from another device on your local network. Stop the server with `Ctrl+C`.

The Python server uses HTTP. When accessing it through another computer's IP address, the browser blocks choosing a local destination folder. Serve the app over HTTPS for folder selection, or open it on the same computer via `localhost`.

## Search

By default, an unprefixed term searches topics and titles. The MediathekViewWeb search syntax is supported:

| Filter | Meaning | Example |
| --- | --- | --- |
| `!` | Channel | `!ARD` |
| `#` | Topic | `#Doku` |
| `+` | Title | `+Chocolate` |
| `*` | Description | `*Berlin` |
| `-` | Exclude matching words in titles | `-English` |
| `>` | Longer than (minutes) | `>80` |
| `<` | Shorter than (minutes) | `<10` |

Example: `!ZDFinfo #space #universe >30 -English`. Exclusion terms can be combined with a positive search term and remove results whose title contains the term (case-insensitive). **Remove duplicates** filters results by normalized title and file size. Search terms can also be supplied in a URL using `?q=space%20-English`; submitting a search updates the URL so it can be shared. The **Search everywhere** option also searches unprefixed terms in channels and descriptions. **Include upcoming programmes** adds scheduled content to the results.

## Downloads and destination

Choose the download quality, destination folder, and concurrency for the selected downloads. You can run 1 to 10 downloads at a time (default: 2). After selecting a folder, the app displays its name. For privacy reasons, browsers do not reveal the full local path to websites. Each managed download shows its progress and current speed, plus an approximate remaining time when the total file size is known; it can also be cancelled individually. **Cancel all** stops the queue.

The interface can be switched between German and English, and between light and dark themes using the controls in the header.

Search results are paginated. Choose 10, 20, 50, or 100 results per page, or load all results in the search controls. The download progress panel can be collapsed while downloads continue in the background. After consent in the cookie notice, interface and search preferences (language, theme, sorting, page size, quality, concurrency, and search filters) are stored in the browser's local storage; no tracking cookies are used. You can change or withdraw this choice using **Cookie settings** in the footer.

When a download is cancelled, the app aborts the writable stream and removes the incomplete file entry from the selected destination folder.

Folder selection requires a current Chromium-based browser and a secure context (HTTPS or `localhost`). If you open the app at `http://<raspberry-pi>:8080`, the browser blocks folder selection for security reasons. Use an HTTPS reverse proxy or open the app on the same computer via `localhost`. The app explains when the browser feature is unavailable. The folder selection is kept in the browser tab's memory and is not stored on the server.

If no destination folder is selected, individual-download buttons hand the download off to the browser. The browser's configured download folder is used; enable **Ask where to save each file before downloading** in the browser settings if needed. The browser's downloads view manages progress and cancellation in this mode. The selected-download queue requires choosing a folder so the app can manage its progress and cancellation. Some broadcasters only provide streams or restricted download URLs.

## Operation

The web interface has no server-side application component and does not store search history or videos. To rebuild after making changes:

```sh
docker compose up -d --build
```

## Tests

Tests require Node.js; no additional packages need to be installed:

```sh
node --test
```

GitHub Actions runs this test command automatically on pushes and pull requests.

## License

No open-source license has been selected for this project yet. Publishing it on GitHub without a license does not grant permission to reuse it. Choose an appropriate license before publishing if reuse is intended.
