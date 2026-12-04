import { buildRequest, chooseVideoUrl, parseQuery, removeDuplicateResults } from './search.mjs';
import { runWithConcurrency, saveResponseToDirectory } from './download.mjs';

const API_URL = 'https://mediathekviewweb.de/api/query';
const SEARCH_BATCH_SIZE = 100;
const SPEED_SAMPLE_MIN_SECONDS = 0.5;
const PREFERENCES_KEY = 'mediathek-finder-preferences';
const CONSENT_KEY = 'mediathek-finder-preferences-consent';
const elements = {
  form: document.querySelector('#search-form'),
  query: document.querySelector('#query'),
  everywhere: document.querySelector('#everywhere'),
  future: document.querySelector('#future'),
  removeDuplicates: document.querySelector('#remove-duplicates'),
  sort: document.querySelector('#sort'),
  pageSize: document.querySelector('#page-size'),
  quality: document.querySelector('#quality'),
  concurrency: document.querySelector('#concurrency'),
  language: document.querySelector('#language'),
  themeToggle: document.querySelector('#theme-toggle'),
  results: document.querySelector('#results'),
  summary: document.querySelector('#result-summary'),
  status: document.querySelector('#status'),
  progress: document.querySelector('#download-progress'),
  progressList: document.querySelector('#download-progress-list'),
  progressToggle: document.querySelector('#progress-toggle'),
  cancelDownload: document.querySelector('#cancel-download'),
  selectPage: document.querySelector('#select-page'),
  downloadSelected: document.querySelector('#download-selected'),
  selectionCount: document.querySelector('#selection-count'),
  downloadSelectedLabel: document.querySelector('#download-selected-label'),
  previousPage: document.querySelector('#previous-page'),
  nextPage: document.querySelector('#next-page'),
  pageLabel: document.querySelector('#page-label'),
  folderStatus: document.querySelector('#folder-status'),
  chooseFolder: document.querySelector('#choose-folder'),
  helpToggle: document.querySelector('#help-toggle'),
  help: document.querySelector('#search-help'),
  cookieBanner: document.querySelector('#cookie-banner'),
  cookieAccept: document.querySelector('#cookie-accept'),
  cookieReject: document.querySelector('#cookie-reject'),
  cookieSettings: document.querySelector('#cookie-settings'),
};

const messages = {
  de: {
    appTitle: 'Mediathek Finder',
    brandAria: 'Mediathek Finder Startseite',
    languageLabel: 'Sprache',
    themeDark: 'Dunkles Design',
    themeLight: 'Helles Design',
    switchToDark: 'Dunkles Design aktivieren',
    switchToLight: 'Helles Design aktivieren',
    heroEyebrow: 'Öffentlich-rechtliche Mediatheken',
    heroTitle: 'Finden. Auswählen. Herunterladen.',
    heroCopy: 'Durchsuche die MediathekView-Filmliste und speichere ausgewählte Sendungen direkt auf diesem Computer.',
    searchSection: 'Sendungen suchen',
    queryLabel: 'Suchbegriff oder Suchfilter',
    queryPlaceholder: 'z. B. Weltall !ZDFinfo #Doku >30',
    search: 'Suchen',
    everywhere: 'Überall suchen',
    future: 'Zukünftige Sendungen',
    removeDuplicates: 'Duplikate entfernen',
    sortLabel: 'Sortieren nach',
    sortNewest: 'Neueste zuerst',
    sortOldest: 'Älteste zuerst',
    sortLongest: 'Längste zuerst',
    sortShortest: 'Kürzeste zuerst',
    sortChannel: 'Sender A–Z',
    sortTitle: 'Titel A–Z',
    pageSizeLabel: 'Treffer pro Seite',
    pageSizeAll: 'Alle',
    collapseDownloads: 'Einklappen',
    expandDownloads: 'Ausklappen',
    cookieBannerTitle: 'Cookie-Hinweis',
    cookieBannerCopy: 'Diese Anwendung verwendet keine Tracking-Cookies. Wenn du zustimmst, speichern wir deine Einstellungen lokal in deinem Browser.',
    cookieBannerStorageUnavailable: 'Der Browser-Speicher ist nicht verfügbar. Einstellungen können in diesem Browser nicht gespeichert werden.',
    cookieAccept: 'Einstellungen erlauben',
    cookieReject: 'Ohne Speicherung fortfahren',
    cookieSettings: 'Cookie-Einstellungen',
    storageUnavailable: 'Der Browser-Speicher ist nicht verfügbar. Deine Einstellungen konnten nicht gespeichert werden.',
    helpToggle: 'Suchhilfe',
    helpTitle: 'Suchsyntax',
    helpIntro: 'Ein normaler Begriff sucht in Thema und Titel. Filter lassen sich kombinieren:',
    fieldChannel: 'Sender',
    fieldTopic: 'Thema, zum Beispiel Dokumentation oder Film',
    fieldTitle: 'Titel',
    fieldDescription: 'Beschreibung',
    excludeTitle: 'Treffer mit diesem Titelbegriff ausschließen',
    durationLonger: 'Länger als 80 Minuten',
    durationShorter: 'Kürzer als 10 Minuten',
    helpExample: 'Beispiel:',
    helpExampleQuery: '!ZDFinfo #Weltall #Universum >30 -englisch',
    helpNote: 'Mehrere Begriffe im selben Filter werden mit Komma verknüpft, z. B. #Olympia,Tokio. Mehrere Filter desselben Typs sind Alternativen, z. B. !ARD !ZDF. Mit -Begriffen werden Titel mit diesem Begriff ausgeschlossen.',
    excludeRequiresPositiveQuery: 'Bitte gib mindestens einen Suchbegriff zusätzlich zum Ausschlussfilter ein.',
    downloadSettings: 'Download-Einstellungen',
    folderInitial: 'Noch kein Zielordner ausgewählt. Für die Ordnerauswahl muss die Seite über HTTPS oder localhost geöffnet sein.',
    folderUnsafe: 'Ordnerwahl ist auf dieser HTTP-Adresse gesperrt. Verwende HTTPS oder localhost.',
    folderNoApi: 'Dieser Browser kann keinen Zielordner auswählen; es gilt sein Download-Speicherort.',
    folderSelected: 'Zielordner: {name}. Der vollständige lokale Pfad wird vom Browser geschützt.',
    folderPickerBlocked: 'Der Browser blockiert die Ordnerauswahl auf einer HTTP-Adresse im Heimnetz. Öffne diese Anwendung über HTTPS oder direkt auf demselben Computer über localhost.',
    folderPickerUnsupported: 'Dieser Browser unterstützt keine Ordnerauswahl. Nutze einen aktuellen Chromium-Browser oder den Download-Speicherort des Browsers.',
    folderPickerError: 'Der Zielordner konnte nicht ausgewählt werden: {error}',
    folderChange: 'Ordner ändern',
    chooseFolder: 'Zielordner wählen',
    qualityLabel: 'Qualität',
    qualityNormal: 'Standard',
    qualityHd: 'HD (falls verfügbar)',
    qualityLow: 'Niedrig (kleinere Datei)',
    concurrencyLabel: 'Parallel (Auswahl)',
    oneDownload: '1 Download',
    twoDownloads: '2 Downloads',
    threeDownloads: '3 Downloads',
    fourDownloads: '4 Downloads',
    fiveDownloads: '5 Downloads',
    sixDownloads: '6 Downloads',
    sevenDownloads: '7 Downloads',
    eightDownloads: '8 Downloads',
    nineDownloads: '9 Downloads',
    tenDownloads: '10 Downloads',
    resultsSection: 'Suchergebnisse',
    resultsHeading: 'Suchergebnisse',
    resultInitial: 'Gib einen Suchbegriff ein, um die Filmliste zu durchsuchen.',
    resultRange: 'Treffer {start}–{end} von {total}',
    catalogueUpdated: 'Filmliste aktualisiert',
    noResults: 'Keine Treffer gefunden.',
    incompleteSearchResults: 'Die vollständige Trefferliste konnte nicht geladen werden. Bitte versuche es erneut.',
    selectPage: 'Seite auswählen',
    downloadSelected: 'Auswahl herunterladen',
    downloadsHeading: 'Downloads',
    cancelAll: 'Alle abbrechen',
    cancelAlling: 'Wird alles abgebrochen …',
    cancel: 'Abbrechen',
    canceling: 'Bricht ab …',
    previousPage: 'Zurück',
    nextPage: 'Weiter',
    pagination: 'Ergebnisseiten',
    pageOf: 'Seite {page} von {count}',
    footerPrefix: 'Suchdaten von',
    footerSuffix: '. Die Downloads werden im Browser auf deinem Gerät gestartet.',
    searching: 'Suche läuft …',
    searchErrorSummary: 'Die Suche konnte nicht abgeschlossen werden.',
    searchFailed: '{error} Prüfe die Internetverbindung und versuche es erneut.',
    searchHttpError: 'Die Suche wurde mit HTTP {status} abgelehnt.',
    invalidSearchResponse: 'Die Antwort von MediathekViewWeb enthält keine gültige Ergebnisliste.',
    missingTitle: 'Titel nicht verfügbar',
    missingDescription: 'Keine Beschreibung verfügbar.',
    selectResult: '{title} zur Download-Auswahl hinzufügen',
    dateLabel: 'Datum',
    durationLabel: 'Dauer',
    sizeLabel: 'Größe',
    watchSource: 'Mediathek ↗',
    download: 'Herunterladen',
    noDirectDownload: 'Kein Direktdownload',
    noDirectDownloadTitle: 'Für diesen Eintrag ist keine direkte Videodatei verfügbar.',
    browserProgress: 'Der Browser verwaltet diesen Download. Den Live-Fortschritt findest du in der Download-Übersicht des Browsers.',
    progressFor: 'Fortschritt: {title}',
    downloadNumber: '{index} von {count}: {title}',
    browserLabel: 'Browser',
    errorLabel: 'Fehler',
    cancelledLabel: 'Abgebrochen',
    cancelledDetail: 'Unvollständige Datei verworfen.',
    finishedLabel: 'Fertig',
    savedDetail: '{size} gespeichert.',
    loadedDetail: '{size} geladen',
    progressDetail: '{loaded} von {total}{suffix}',
    downloadSpeed: 'Geschwindigkeit: {speed}/s',
    remainingTime: 'noch ca. {time}',
    remainingTimeUnknown: 'Restzeit unbekannt',
    savedSuffix: ' gespeichert.',
    noSafeDownload: 'Für diesen Eintrag ist keine sichere HTTPS-Video-URL verfügbar.',
    videoServerHttp: 'Der Videoserver antwortet mit HTTP {status}.',
    noVideoStream: 'Der Videoserver hat keinen Download-Datenstrom geliefert.',
    filenameCleanupError: 'Die unvollständige Datei {name} konnte nicht entfernt werden: {error}',
    folderSaved: '„{title}“ wurde im ausgewählten Zielordner gespeichert.',
    browserStarted: '„{title}“ wurde an den Browser zum Herunterladen übergeben.',
    downloadFailed: 'Download fehlgeschlagen: {error}',
    downloadCancelled: 'Der Download wurde abgebrochen.',
    batchCancelled: '{completed} gespeichert, {cancelled} abgebrochen. Weitere Downloads wurden nicht gestartet.',
    batchCancelledErrors: '{completed} gespeichert, {cancelled} abgebrochen. Weitere Downloads wurden nicht gestartet. Fehler: {errors}',
    batchFailures: '{completed} von {total} Downloads gespeichert. Fehler: {errors}',
    batchSomeCancelled: '{completed} gespeichert, {cancelled} abgebrochen.',
    batchSavedOne: '1 Download gespeichert.',
    batchSavedMany: '{count} Downloads gespeichert.',
    hourUnit: 'Std.',
    minuteUnit: 'Min.',
    secondUnit: 'Sek.',
    englishLanguage: 'English',
  },
  en: {
    appTitle: 'Mediathek Finder',
    brandAria: 'Mediathek Finder home',
    languageLabel: 'Language',
    themeDark: 'Dark theme',
    themeLight: 'Light theme',
    switchToDark: 'Enable dark theme',
    switchToLight: 'Enable light theme',
    heroEyebrow: 'Public broadcasters’ media libraries',
    heroTitle: 'Find. Select. Download.',
    heroCopy: 'Search the MediathekView catalogue and save selected programmes directly to this computer.',
    searchSection: 'Search programmes',
    queryLabel: 'Search term or filter',
    queryPlaceholder: 'e.g. space !ZDFinfo #documentary >30',
    search: 'Search',
    everywhere: 'Search everywhere',
    future: 'Include upcoming programmes',
    removeDuplicates: 'Remove duplicates',
    sortLabel: 'Sort by',
    sortNewest: 'Newest first',
    sortOldest: 'Oldest first',
    sortLongest: 'Longest first',
    sortShortest: 'Shortest first',
    sortChannel: 'Channel A–Z',
    sortTitle: 'Title A–Z',
    pageSizeLabel: 'Results per page',
    pageSizeAll: 'All',
    collapseDownloads: 'Collapse',
    expandDownloads: 'Expand',
    cookieBannerTitle: 'Cookie notice',
    cookieBannerCopy: 'This app does not use tracking cookies. If you agree, your settings will be stored locally in your browser.',
    cookieBannerStorageUnavailable: 'Browser storage is unavailable. Settings cannot be saved in this browser.',
    cookieAccept: 'Allow settings storage',
    cookieReject: 'Continue without saving',
    cookieSettings: 'Cookie settings',
    storageUnavailable: 'Browser storage is unavailable. Your settings could not be saved.',
    helpToggle: 'Search help',
    helpTitle: 'Search syntax',
    helpIntro: 'A plain term searches topics and titles. Combine filters as needed:',
    fieldChannel: 'Channel',
    fieldTopic: 'Topic, e.g. documentary or film',
    fieldTitle: 'Title',
    fieldDescription: 'Description',
    excludeTitle: 'Exclude results with this title term',
    durationLonger: 'Longer than 80 minutes',
    durationShorter: 'Shorter than 10 minutes',
    helpExample: 'Example:',
    helpExampleQuery: '!ZDFinfo #space #universe >30 -english',
    helpNote: 'Separate terms in one filter with commas, e.g. #Olympics,Tokyo. Repeating a filter type adds alternatives, e.g. !ARD !ZDF. Terms prefixed with - exclude matching words in titles.',
    excludeRequiresPositiveQuery: 'Enter at least one search term in addition to the exclusion filter.',
    downloadSettings: 'Download settings',
    folderInitial: 'No destination selected. Folder selection requires HTTPS or localhost.',
    folderUnsafe: 'Folder selection is blocked on this HTTP address. Use HTTPS or localhost.',
    folderNoApi: 'This browser cannot choose a destination folder; its default download location will be used.',
    folderSelected: 'Destination folder: {name}. Your browser hides the full local path.',
    folderPickerBlocked: 'Your browser blocks folder selection over HTTP on a local network. Open this app over HTTPS or on the same computer via localhost.',
    folderPickerUnsupported: 'This browser does not support folder selection. Use a current Chromium browser or the browser download location.',
    folderPickerError: 'Could not select the destination folder: {error}',
    folderChange: 'Change folder',
    chooseFolder: 'Choose folder',
    qualityLabel: 'Quality',
    qualityNormal: 'Standard',
    qualityHd: 'HD (if available)',
    qualityLow: 'Low (smaller file)',
    concurrencyLabel: 'Parallel (selection)',
    oneDownload: '1 download',
    twoDownloads: '2 downloads',
    threeDownloads: '3 downloads',
    fourDownloads: '4 downloads',
    fiveDownloads: '5 downloads',
    sixDownloads: '6 downloads',
    sevenDownloads: '7 downloads',
    eightDownloads: '8 downloads',
    nineDownloads: '9 downloads',
    tenDownloads: '10 downloads',
    resultsSection: 'Search results',
    resultsHeading: 'Search results',
    resultInitial: 'Enter a search term to search the catalogue.',
    resultRange: 'Results {start}–{end} of {total}',
    catalogueUpdated: 'Catalogue updated',
    noResults: 'No results found.',
    incompleteSearchResults: 'Could not load all results. Please try again.',
    selectPage: 'Select page',
    downloadSelected: 'Download selection',
    downloadsHeading: 'Downloads',
    cancelAll: 'Cancel all',
    cancelAlling: 'Cancelling all …',
    cancel: 'Cancel',
    canceling: 'Cancelling …',
    previousPage: 'Previous',
    nextPage: 'Next',
    pagination: 'Result pages',
    pageOf: 'Page {page} of {count}',
    footerPrefix: 'Search data from',
    footerSuffix: '. Downloads are started by your browser on this device.',
    searching: 'Searching …',
    searchErrorSummary: 'The search could not be completed.',
    searchFailed: '{error} Check your internet connection and try again.',
    searchHttpError: 'The search was rejected with HTTP {status}.',
    invalidSearchResponse: 'The MediathekViewWeb response does not contain a valid result list.',
    missingTitle: 'Title unavailable',
    missingDescription: 'No description available.',
    selectResult: 'Add {title} to the download selection',
    dateLabel: 'Date',
    durationLabel: 'Duration',
    sizeLabel: 'Size',
    watchSource: 'Open media page ↗',
    download: 'Download',
    noDirectDownload: 'No direct download',
    noDirectDownloadTitle: 'No direct video file is available for this entry.',
    browserProgress: 'Your browser manages this download. Check its downloads view for live progress.',
    progressFor: 'Progress: {title}',
    downloadNumber: '{index} of {count}: {title}',
    browserLabel: 'Browser',
    errorLabel: 'Error',
    cancelledLabel: 'Cancelled',
    cancelledDetail: 'Incomplete file discarded.',
    finishedLabel: 'Done',
    savedDetail: '{size} saved.',
    loadedDetail: '{size} downloaded',
    progressDetail: '{loaded} of {total}{suffix}',
    downloadSpeed: 'Speed: {speed}/s',
    remainingTime: 'about {time} remaining',
    remainingTimeUnknown: 'Remaining time unknown',
    savedSuffix: ' saved.',
    noSafeDownload: 'No secure HTTPS video URL is available for this entry.',
    videoServerHttp: 'The video server returned HTTP {status}.',
    noVideoStream: 'The video server did not provide a download stream.',
    filenameCleanupError: 'Could not remove incomplete file {name}: {error}',
    folderSaved: '“{title}” was saved to the selected destination folder.',
    browserStarted: '“{title}” was handed off to the browser for download.',
    downloadFailed: 'Download failed: {error}',
    downloadCancelled: 'The download was cancelled.',
    batchCancelled: '{completed} saved, {cancelled} cancelled. Remaining downloads were not started.',
    batchCancelledErrors: '{completed} saved, {cancelled} cancelled. Remaining downloads were not started. Errors: {errors}',
    batchFailures: '{completed} of {total} downloads saved. Errors: {errors}',
    batchSomeCancelled: '{completed} saved, {cancelled} cancelled.',
    batchSavedOne: '1 download saved.',
    batchSavedMany: '{count} downloads saved.',
    hourUnit: 'hr',
    minuteUnit: 'min',
    secondUnit: 'sec',
    englishLanguage: 'English',
  },
};

let currentResults = [];
let clientResultSet = null;
let selectedEntries = new Map();
let directoryHandle = null;
let currentPage = 0;
let totalResults = 0;
let searchController = null;
let requestNumber = 0;
let downloadSessionActive = false;
let stopScheduling = false;
let nextDownloadId = 0;
const downloadJobs = new Map();
let currentLanguage = 'de';
let currentTheme = 'light';
let currentQueryInfo = null;
let hasSearched = false;
let lastStatus = null;
let consentState = null;
let storageAvailable = true;
let progressCollapsed = false;

restorePreferences();
elements.cookieBanner.hidden = storageAvailable && (consentState === 'accepted' || consentState === 'rejected');

elements.language.addEventListener('change', () => {
  currentLanguage = elements.language.value;
  applyLanguage();
  savePreferences();
});
elements.themeToggle.addEventListener('click', () => {
  currentTheme = currentTheme === 'light' ? 'dark' : 'light';
  applyTheme();
  savePreferences();
});
elements.sort.addEventListener('change', savePreferences);
elements.everywhere.addEventListener('change', savePreferences);
elements.future.addEventListener('change', savePreferences);
elements.removeDuplicates.addEventListener('change', () => {
  currentPage = 0;
  selectedEntries.clear();
  for (const checkbox of elements.results.querySelectorAll('.result-checkbox')) checkbox.checked = false;
  renderSelection();
  savePreferences();
  if (hasSearched) search();
  else updatePagination();
});
elements.quality.addEventListener('change', () => {
  savePreferences();
  if (currentQueryInfo) renderResults(currentQueryInfo);
});
elements.concurrency.addEventListener('change', savePreferences);
elements.pageSize.addEventListener('change', () => {
  currentPage = 0;
  savePreferences();
  if (clientResultSet) renderClientPage();
  else if (hasSearched) search();
  else updatePagination();
});
elements.progressToggle.addEventListener('click', () => {
  setProgressCollapsed(!progressCollapsed);
  savePreferences();
});
elements.cookieAccept.addEventListener('click', () => setPreferencesConsent('accepted'));
elements.cookieReject.addEventListener('click', () => setPreferencesConsent('rejected'));
elements.cookieSettings.addEventListener('click', () => {
  elements.cookieBanner.hidden = false;
});
applyLanguage();

elements.form.addEventListener('submit', (event) => {
  event.preventDefault();
  currentPage = 0;
  selectedEntries.clear();
  updateQueryUrl(elements.query.value.trim());
  search();
});

elements.previousPage.addEventListener('click', () => {
  if (currentPage > 0) {
    currentPage -= 1;
    if (clientResultSet) renderClientPage();
    else search();
  }
});

elements.nextPage.addEventListener('click', () => {
  if ((currentPage + 1) * pageSize() < totalResults) {
    currentPage += 1;
    if (clientResultSet) renderClientPage();
    else search();
  }
});

elements.selectPage.addEventListener('change', () => {
  for (const checkbox of elements.results.querySelectorAll('.result-checkbox')) {
    checkbox.checked = elements.selectPage.checked;
  }
  for (const entry of currentResults) {
    if (elements.selectPage.checked) selectedEntries.set(entry.id, entry);
    else selectedEntries.delete(entry.id);
  }
  renderSelection();
});

elements.downloadSelected.addEventListener('click', downloadSelection);
elements.cancelDownload.addEventListener('click', cancelAllDownloads);
elements.chooseFolder.addEventListener('click', chooseDownloadFolder);
elements.helpToggle.addEventListener('click', () => {
  const isExpanded = elements.helpToggle.getAttribute('aria-expanded') === 'true';
  elements.helpToggle.setAttribute('aria-expanded', String(!isExpanded));
  elements.help.hidden = isExpanded;
});

const initialQuery = new URLSearchParams(window.location.search).get('q')
  ?? new URLSearchParams(window.location.search).get('query');
if (initialQuery?.trim()) {
  elements.query.value = initialQuery;
  search();
}

function cancelAllDownloads() {
  if (!downloadSessionActive) return;
  stopScheduling = true;
  elements.cancelDownload.disabled = true;
  elements.cancelDownload.textContent = translate('cancelAlling');
  for (const job of downloadJobs.values()) {
    if (job.status === 'active') cancelDownloadJob(job);
  }
}

function pageSize() {
  return elements.pageSize.value === 'all'
    ? Math.max(totalResults, 1)
    : Number(elements.pageSize.value);
}

function restorePreferences() {
  try {
    consentState = localStorage.getItem(CONSENT_KEY);
    if (consentState !== 'accepted') return;

    const saved = localStorage.getItem(PREFERENCES_KEY);
    if (!saved) return;
    const preferences = JSON.parse(saved);
    if (['de', 'en'].includes(preferences.language)) currentLanguage = preferences.language;
    if (['light', 'dark'].includes(preferences.theme)) currentTheme = preferences.theme;
    if (['timestamp_desc', 'timestamp_asc', 'duration_desc', 'duration_asc', 'channel_asc', 'title_asc'].includes(preferences.sort)) {
      elements.sort.value = preferences.sort;
    }
    if (['10', '20', '50', '100', 'all'].includes(String(preferences.pageSize))) {
      elements.pageSize.value = String(preferences.pageSize);
    }
    if (['normal', 'hd', 'low'].includes(preferences.quality)) elements.quality.value = preferences.quality;
    if (['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].includes(String(preferences.concurrency))) {
      elements.concurrency.value = String(preferences.concurrency);
    }
    if (typeof preferences.everywhere === 'boolean') elements.everywhere.checked = preferences.everywhere;
    if (typeof preferences.future === 'boolean') elements.future.checked = preferences.future;
    if (typeof preferences.removeDuplicates === 'boolean') elements.removeDuplicates.checked = preferences.removeDuplicates;
    if (typeof preferences.progressCollapsed === 'boolean') setProgressCollapsed(preferences.progressCollapsed);
  } catch (error) {
    storageAvailable = false;
    console.warn('Could not read saved preferences from browser storage.', error);
  }
}

function savePreferences() {
  if (consentState !== 'accepted' || !storageAvailable) return;
  const preferences = {
    language: currentLanguage,
    theme: currentTheme,
    sort: elements.sort.value,
    pageSize: elements.pageSize.value === 'all' ? 'all' : pageSize(),
    quality: elements.quality.value,
    concurrency: elements.concurrency.value,
    everywhere: elements.everywhere.checked,
    future: elements.future.checked,
    removeDuplicates: elements.removeDuplicates.checked,
    progressCollapsed,
  };
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch (error) {
    storageAvailable = false;
    console.warn('Could not save preferences to browser storage.', error);
    setStatus('storageUnavailable', 'warning');
  }
}

function setPreferencesConsent(consent) {
  consentState = consent;
  try {
    localStorage.setItem(CONSENT_KEY, consent);
    if (consent === 'rejected') localStorage.removeItem(PREFERENCES_KEY);
  } catch (error) {
    storageAvailable = false;
    console.warn('Could not save preferences consent to browser storage.', error);
    setStatus('storageUnavailable', 'warning');
  }
  elements.cookieBanner.hidden = true;
  if (consent === 'accepted') savePreferences();
}

function setProgressCollapsed(collapsed) {
  progressCollapsed = collapsed;
  elements.progressList.hidden = collapsed;
  elements.progressToggle.setAttribute('aria-expanded', String(!collapsed));
  elements.progressToggle.textContent = translate(collapsed ? 'expandDownloads' : 'collapseDownloads');
}

function updateQueryUrl(query) {
  const url = new URL(window.location.href);
  if (query) url.searchParams.set('q', query);
  else url.searchParams.delete('q');
  url.searchParams.delete('query');
  window.history.replaceState(null, '', url);
}

function translate(key, values = {}) {
  const template = messages[currentLanguage][key] ?? messages.de[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_match, name) => String(values[name] ?? ''));
}

function applyLanguage() {
  document.documentElement.lang = currentLanguage;
  document.title = translate('appTitle');
  elements.language.value = currentLanguage;

  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = translate(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll('[data-i18n-placeholder]')) {
    element.placeholder = translate(element.dataset.i18nPlaceholder);
  }
  for (const element of document.querySelectorAll('[data-i18n-aria-label]')) {
    element.setAttribute('aria-label', translate(element.dataset.i18nAriaLabel));
  }
  if (!storageAvailable) {
    elements.cookieBanner.querySelector('#cookie-banner-copy').textContent = translate('cookieBannerStorageUnavailable');
  }

  updateFolderStatus();
  elements.chooseFolder.textContent = translate(directoryHandle ? 'folderChange' : 'chooseFolder');
  elements.downloadSelectedLabel.textContent = translate('downloadSelected');
  elements.cancelDownload.textContent = translate(elements.cancelDownload.disabled ? 'cancelAlling' : 'cancelAll');
  setProgressCollapsed(progressCollapsed);

  if (lastStatus) {
    setStatus(lastStatus.key, lastStatus.kind, lastStatus.values);
  }
  if (hasSearched) {
    if (currentQueryInfo) renderResults(currentQueryInfo);
    else {
      const summaryKey = lastStatus?.key === 'searchFailed'
        ? 'searchErrorSummary'
        : lastStatus?.key === 'excludeRequiresPositiveQuery'
          ? 'excludeRequiresPositiveQuery'
          : 'searching';
      elements.summary.textContent = translate(summaryKey);
    }
  } else {
    elements.summary.textContent = translate('resultInitial');
  }
  updatePagination();

  for (const job of downloadJobs.values()) {
    job.title.textContent = job.count > 1
      ? translate('downloadNumber', { index: job.index, count: job.count, title: job.entry.title })
      : job.entry.title;
    job.cancel.textContent = translate(job.cancel.disabled ? 'canceling' : 'cancel');
    updateDownloadJob(job, job.loaded, job.total, job.status, job.error);
  }
  applyTheme();
}

function applyTheme() {
  document.documentElement.dataset.theme = currentTheme;
  const dark = currentTheme === 'dark';
  elements.themeToggle.textContent = translate(dark ? 'themeLight' : 'themeDark');
  elements.themeToggle.setAttribute('aria-label', translate(dark ? 'switchToLight' : 'switchToDark'));
  elements.themeToggle.setAttribute('aria-pressed', String(dark));
}

function updateFolderStatus() {
  const key = directoryHandle
    ? 'folderSelected'
    : !window.isSecureContext
      ? 'folderUnsafe'
      : typeof window.showDirectoryPicker !== 'function'
        ? 'folderNoApi'
        : 'folderInitial';
  elements.folderStatus.textContent = translate(key, { name: directoryHandle?.name });
}

function setStatus(key, kind = 'info', values = {}) {
  lastStatus = key ? { key, kind, values } : null;
  elements.status.hidden = !key;
  elements.status.textContent = key ? translate(key, values) : '';
  elements.status.className = `status ${kind}`;
}

async function search() {
  const query = elements.query.value.trim();
  if (!query) {
    hasSearched = false;
    clientResultSet = null;
    currentQueryInfo = null;
    currentResults = [];
    totalResults = 0;
    elements.summary.textContent = translate('resultInitial');
    elements.results.replaceChildren();
    updatePagination();
    return;
  }

  hasSearched = true;
  clientResultSet = null;
  searchController?.abort();
  const controller = new AbortController();
  searchController = controller;
  const activeRequest = ++requestNumber;
  const searchOptions = {
    everywhere: elements.everywhere.checked,
    future: elements.future.checked,
    sort: elements.sort.value,
  };
  const parsedQuery = parseQuery(query, searchOptions.everywhere);
  const excludedTitles = parsedQuery.excludedTitles;
  if (excludedTitles.length && parsedQuery.queries.length === 0) {
    currentResults = [];
    totalResults = 0;
    currentQueryInfo = null;
    elements.results.replaceChildren();
    elements.results.removeAttribute('aria-busy');
    elements.summary.textContent = translate('excludeRequiresPositiveQuery');
    setStatus('excludeRequiresPositiveQuery', 'warning');
    updatePagination();
    return;
  }

  elements.results.setAttribute('aria-busy', 'true');
  elements.summary.textContent = translate('searching');
  setStatus('');

  const loadAllResults = elements.pageSize.value === 'all'
    || excludedTitles.length > 0
    || elements.removeDuplicates.checked;
  const body = buildRequest(query, {
    ...searchOptions,
    page: loadAllResults ? 0 : currentPage,
    pageSize: loadAllResults ? SEARCH_BATCH_SIZE : pageSize(),
  });

  try {
    const result = await fetchSearchResults(body, controller.signal);
    if (activeRequest !== requestNumber) return;

    const results = [...result.results];
    const resultCount = Number(result.queryInfo?.totalResults ?? results.length);
    if (loadAllResults) {
      while (results.length < resultCount) {
        const nextBody = buildRequest(query, {
          ...searchOptions,
          pageSize: SEARCH_BATCH_SIZE,
          offset: results.length,
        });
        const nextResult = await fetchSearchResults(nextBody, controller.signal);
        if (activeRequest !== requestNumber) return;
        if (nextResult.results.length === 0) throw new Error(translate('incompleteSearchResults'));
        results.push(...nextResult.results);
      }
    }
    currentQueryInfo = result.queryInfo;
    const filteredResults = excludedTitles.length
      ? results.filter((entry) => {
        const title = String(entry.title ?? '').toLowerCase();
        return !excludedTitles.some((term) => title.includes(term));
      })
      : results;
    const finalResults = elements.removeDuplicates.checked
      ? removeDuplicateResults(filteredResults)
      : filteredResults;
    if (excludedTitles.length || elements.removeDuplicates.checked) {
      clientResultSet = finalResults;
      totalResults = clientResultSet.length;
      renderClientPage();
    } else {
      currentResults = finalResults;
      totalResults = resultCount;
      renderResults(result.queryInfo);
    }
  } catch (error) {
    if (error.name === 'AbortError' || activeRequest !== requestNumber) return;
    currentResults = [];
    clientResultSet = null;
    totalResults = 0;
    currentQueryInfo = null;
    elements.results.replaceChildren();
    elements.summary.textContent = translate('searchErrorSummary');
    setStatus('searchFailed', 'error', { error: error.message });
  } finally {
    if (activeRequest === requestNumber) {
      elements.results.removeAttribute('aria-busy');
      updatePagination();
    }
  }
}

function renderClientPage() {
  if (!clientResultSet) return;
  const start = currentPage * pageSize();
  currentResults = clientResultSet.slice(start, start + pageSize());
  renderResults(currentQueryInfo);
}

async function fetchSearchResults(body, signal) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new Error(translate('searchHttpError', { status: response.status }));

  const data = await response.json();
  if (data.err) throw new Error(Array.isArray(data.err) ? data.err.join(', ') : String(data.err));
  if (!Array.isArray(data.result?.results)) throw new Error(translate('invalidSearchResponse'));
  return data.result;
}

function renderResults(queryInfo) {
  const start = currentResults.length ? currentPage * pageSize() + 1 : 0;
  const end = currentPage * pageSize() + currentResults.length;
  elements.summary.textContent = totalResults
    ? translate('resultRange', {
      start: new Intl.NumberFormat(currentLanguage === 'de' ? 'de-DE' : 'en-GB').format(start),
      end: new Intl.NumberFormat(currentLanguage === 'de' ? 'de-DE' : 'en-GB').format(end),
      total: new Intl.NumberFormat(currentLanguage === 'de' ? 'de-DE' : 'en-GB').format(totalResults),
    })
    : translate('noResults');

  const cards = currentResults.map(createResultCard);
  elements.results.replaceChildren(...cards);
  elements.selectPage.checked = currentResults.length > 0 && currentResults.every((entry) => selectedEntries.has(entry.id));
  elements.selectPage.disabled = currentResults.length === 0;
  updatePagination();

  if (queryInfo?.filmlisteTimestamp) {
    const updatedAt = new Date(queryInfo.filmlisteTimestamp * 1000).toLocaleString(currentLanguage === 'de' ? 'de-DE' : 'en-GB');
    elements.summary.title = `${translate('catalogueUpdated')}: ${updatedAt}`;
  } else {
    elements.summary.removeAttribute('title');
  }
}

function createResultCard(entry) {
  const article = document.createElement('article');
  article.className = 'result-card';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'result-checkbox';
  checkbox.checked = selectedEntries.has(entry.id);
  checkbox.setAttribute('aria-label', translate('selectResult', { title: entry.title || translate('missingTitle') }));
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) selectedEntries.set(entry.id, entry);
    else selectedEntries.delete(entry.id);
    renderSelection();
  });

  const main = document.createElement('div');
  main.className = 'result-main';
  const title = document.createElement('h3');
  title.textContent = entry.title || translate('missingTitle');
  const topic = document.createElement('p');
  topic.className = 'result-topic';
  topic.textContent = [entry.channel, entry.topic].filter(Boolean).join(' · ');
  const description = document.createElement('p');
  description.className = 'result-description';
  description.textContent = entry.description || translate('missingDescription');
  main.append(title, topic, description);

  const metadata = document.createElement('div');
  metadata.className = 'result-metadata';
  metadata.append(
    metadataItem(translate('dateLabel'), formatDate(entry.timestamp)),
    metadataItem(translate('durationLabel'), formatDuration(entry.duration)),
    metadataItem(translate('sizeLabel'), formatBytes(entry.size)),
  );

  const actions = document.createElement('div');
  actions.className = 'result-actions';
  const watchLink = document.createElement('a');
  watchLink.className = 'text-link';
  watchLink.href = safeWebsiteUrl(entry.url_website);
  watchLink.target = '_blank';
  watchLink.rel = 'noreferrer';
  watchLink.textContent = translate('watchSource');

  const file = chooseVideoUrl(entry, elements.quality.value);
  const downloadButton = document.createElement('button');
  downloadButton.className = 'button button-secondary button-small';
  downloadButton.type = 'button';
  downloadButton.textContent = file ? translate('download') : translate('noDirectDownload');
  downloadButton.disabled = !file || downloadSessionActive;
  downloadButton.dataset.available = String(Boolean(file));
  if (!file) downloadButton.title = translate('noDirectDownloadTitle');
  downloadButton.addEventListener('click', () => downloadSingle(entry));
  actions.append(watchLink, downloadButton);

  article.append(checkbox, main, metadata, actions);
  return article;
}

function metadataItem(label, value) {
  const wrapper = document.createElement('div');
  wrapper.className = 'metadata-item';
  const key = document.createElement('span');
  key.textContent = label;
  const content = document.createElement('strong');
  content.textContent = value;
  wrapper.append(key, content);
  return wrapper;
}

function renderSelection() {
  elements.selectionCount.textContent = `(${selectedEntries.size})`;
  updateDownloadControls();
  elements.selectPage.checked = currentResults.length > 0 && currentResults.every((entry) => selectedEntries.has(entry.id));
}

function updateDownloadControls() {
  const busy = downloadSessionActive;
  elements.downloadSelected.disabled = busy || selectedEntries.size === 0;
  elements.chooseFolder.disabled = busy;
  elements.quality.disabled = busy;
  elements.concurrency.disabled = busy;
  for (const button of elements.results.querySelectorAll('.result-actions button')) {
    if (button.dataset.available === 'true') button.disabled = busy;
  }
}

function updatePagination() {
  const pageCount = elements.pageSize.value === 'all'
    ? 1
    : Math.max(1, Math.ceil(totalResults / pageSize()));
  elements.previousPage.disabled = currentPage === 0 || currentResults.length === 0;
  elements.nextPage.disabled = currentPage + 1 >= pageCount || currentResults.length === 0;
  elements.pageLabel.textContent = totalResults
    ? translate('pageOf', { page: currentPage + 1, count: pageCount })
    : '';
}

async function chooseDownloadFolder() {
  if (!window.isSecureContext) {
    setStatus('folderPickerBlocked', 'warning');
    return false;
  }
  if (typeof window.showDirectoryPicker !== 'function') {
    setStatus('folderPickerUnsupported', 'warning');
    return false;
  }
  try {
    directoryHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    updateFolderStatus();
    elements.chooseFolder.textContent = translate('folderChange');
    setStatus('folderSelected', 'success', { name: directoryHandle.name });
    return true;
  } catch (error) {
    if (error.name !== 'AbortError') setStatus('folderPickerError', 'error', { error: error.message });
    return false;
  }
}

async function downloadSelection() {
  if (selectedEntries.size === 0) return;
  if (downloadSessionActive) return;
  if (!directoryHandle) {
    const selected = await chooseDownloadFolder();
    if (!selected) return;
  }

  const entries = [...selectedEntries.values()];
  beginDownloadSession();
  let completed = 0;
  let cancelled = 0;
  const failures = [];

  try {
    await runWithConcurrency(
      entries,
      Number(elements.concurrency.value),
      async (entry, index) => {
        if (stopScheduling) return;
        const job = createDownloadJob(entry, index + 1, entries.length, true);
        try {
          const progress = await startDownload(entry, {
            signal: job.controller.signal,
            onProgress: (loaded, total) => updateDownloadJob(job, loaded, total),
          });
          completed += 1;
          updateDownloadJob(job, progress.loaded, progress.total, 'complete');
        } catch (error) {
          if (error.name === 'AbortError') {
            cancelled += 1;
            updateDownloadJob(job, job.loaded, job.total, 'cancelled');
          } else {
            failures.push(`${entry.title}: ${error.message}`);
            updateDownloadJob(job, job.loaded, job.total, 'error', error.message);
          }
        } finally {
          updateDownloadControls();
        }
      },
      () => stopScheduling,
    );
  } catch (error) {
    failures.push(`Download-Warteschlange: ${error.message}`);
  } finally {
    endDownloadSession();
  }

  if (stopScheduling) {
    setStatus(
      failures.length ? 'batchCancelledErrors' : 'batchCancelled',
      failures.length ? 'error' : 'warning',
      { completed, cancelled, errors: failures.join(' | ') },
    );
  } else if (failures.length) {
    setStatus('batchFailures', 'error', { completed, total: entries.length, errors: failures.join(' | ') });
  } else if (cancelled) {
    setStatus('batchSomeCancelled', 'warning', { completed, cancelled });
  } else {
    setStatus(completed === 1 ? 'batchSavedOne' : 'batchSavedMany', 'success', { count: completed });
  }
}

async function downloadSingle(entry) {
  if (downloadSessionActive) return;
  if (!directoryHandle) {
    clearDownloadJobs();
    const job = createDownloadJob(entry, 1, 1, false);
    updateDownloadJob(job, 0, null, 'browser');
    try {
      await startDownload(entry);
      setStatus('browserStarted', 'success', { title: entry.title });
    } catch (error) {
      updateDownloadJob(job, 0, null, 'error', error.message);
      setStatus('downloadFailed', 'error', { error: error.message });
    }
    return;
  }

  beginDownloadSession();
  const job = createDownloadJob(entry, 1, 1, true);
  try {
    const progress = await startDownload(entry, {
      signal: job.controller.signal,
      onProgress: (loaded, total) => updateDownloadJob(job, loaded, total),
    });
    updateDownloadJob(job, progress.loaded, progress.total, 'complete');
    setStatus('folderSaved', 'success', { title: entry.title });
  } catch (error) {
    if (error.name === 'AbortError') {
      updateDownloadJob(job, job.loaded, job.total, 'cancelled');
      setStatus('downloadCancelled', 'warning');
    } else {
      updateDownloadJob(job, job.loaded, job.total, 'error', error.message);
      setStatus('downloadFailed', 'error', { error: error.message });
    }
  } finally {
    endDownloadSession();
  }
}

function beginDownloadSession() {
  clearDownloadJobs();
  downloadSessionActive = true;
  stopScheduling = false;
  elements.cancelDownload.hidden = false;
  elements.cancelDownload.disabled = false;
  elements.cancelDownload.textContent = translate('cancelAll');
  updateDownloadControls();
}

function endDownloadSession() {
  downloadSessionActive = false;
  elements.cancelDownload.hidden = true;
  elements.cancelDownload.disabled = false;
  elements.cancelDownload.textContent = translate('cancelAll');
  updateDownloadControls();
}

function clearDownloadJobs() {
  downloadJobs.clear();
  elements.progressList.replaceChildren();
  elements.progress.hidden = true;
}

function createDownloadJob(entry, index, count, managed) {
  const container = document.createElement('article');
  container.className = 'download-progress-item';

  const heading = document.createElement('div');
  heading.className = 'progress-heading';
  const title = document.createElement('strong');
  title.textContent = count > 1
    ? translate('downloadNumber', { index, count, title: entry.title })
    : entry.title;
  const controls = document.createElement('div');
  controls.className = 'progress-controls';
  const value = document.createElement('span');
  const cancel = document.createElement('button');
  cancel.className = 'text-button cancel-download';
  cancel.type = 'button';
  cancel.textContent = translate('cancel');
  cancel.hidden = !managed;
  cancel.addEventListener('click', () => cancelDownloadJob(job));
  controls.append(value, cancel);
  heading.append(title, controls);

  const progress = document.createElement('progress');
  progress.max = 100;
  progress.value = 0;
  progress.setAttribute('aria-label', translate('progressFor', { title: entry.title }));
  const detail = document.createElement('p');
  container.append(heading, progress, detail);
  elements.progressList.append(container);
  elements.progress.hidden = false;

  const job = {
    id: ++nextDownloadId,
    entry,
    index,
    count,
    controller: managed ? new AbortController() : null,
    container,
    value,
    cancel,
    progress,
    detail,
    loaded: 0,
    total: null,
    startedAt: performance.now(),
    speedBytesPerSecond: null,
    status: managed ? 'active' : 'browser',
    error: '',
  };
  downloadJobs.set(job.id, job);
  updateDownloadJob(job, 0, null, job.status);
  return job;
}

function cancelDownloadJob(job) {
  if (job.status !== 'active' || !job.controller) return;
  job.cancel.disabled = true;
  job.cancel.textContent = translate('canceling');
  job.controller.abort();
}

function updateDownloadJob(job, loaded, total, state = 'active', detail = '') {
  const previousStatus = job.status;
  if (state === 'active' && loaded > 0) {
    const elapsedSeconds = (performance.now() - job.startedAt) / 1000;
    if (elapsedSeconds >= SPEED_SAMPLE_MIN_SECONDS) {
      job.speedBytesPerSecond = loaded / elapsedSeconds;
    }
  }
  job.loaded = loaded;
  job.total = total;
  job.status = state;
  job.error = detail;
  job.container.dataset.status = state;
  job.cancel.hidden = state !== 'active' || !job.controller;
  if (state === 'active') job.cancel.textContent = translate('cancel');
  else if (state === 'cancelled' || state === 'error' || state === 'complete' || state === 'browser') {
    job.cancel.textContent = translate('cancel');
  }
  job.progress.hidden = state === 'browser' || state === 'error' || state === 'cancelled' || (state === 'complete' && !total);

  if (state === 'browser') {
    job.value.textContent = translate('browserLabel');
    job.progress.removeAttribute('value');
    job.detail.textContent = translate('browserProgress');
  } else if (state === 'error') {
    job.value.textContent = translate('errorLabel');
    job.progress.removeAttribute('value');
    job.detail.textContent = translate('downloadFailed', { error: detail });
  } else if (state === 'cancelled') {
    job.value.textContent = translate('cancelledLabel');
    job.progress.removeAttribute('value');
    job.detail.textContent = translate('cancelledDetail');
  } else {
    const percent = total ? Math.min(100, Math.round(loaded / total * 100)) : null;
    if (percent === null) {
      job.progress.removeAttribute('value');
      job.value.textContent = state === 'complete' ? translate('finishedLabel') : formatProgressBytes(loaded);
      job.detail.textContent = state === 'complete'
        ? translate('savedDetail', { size: formatProgressBytes(loaded) })
        : `${translate('loadedDetail', { size: formatProgressBytes(loaded) })}${formatTransferInfo(job)}`;
    } else {
      job.progress.value = percent;
      job.value.textContent = `${percent}%`;
      job.detail.textContent = translate('progressDetail', {
        loaded: formatProgressBytes(loaded),
        total: formatProgressBytes(total),
        suffix: state === 'complete' ? translate('savedSuffix') : formatTransferInfo(job),
      });
    }
  }
  if (previousStatus !== state) updateCancelAllButton();
}

function formatTransferInfo(job) {
  if (job.status !== 'active' || !job.speedBytesPerSecond) return '';
  const details = [translate('downloadSpeed', { speed: formatProgressBytes(job.speedBytesPerSecond) })];
  if (job.total && job.loaded < job.total) {
    details.push(translate('remainingTime', {
      time: formatRemainingTime((job.total - job.loaded) / job.speedBytesPerSecond),
    }));
  } else if (!job.total) {
    details.push(translate('remainingTimeUnknown'));
  }
  return ` · ${details.join(' · ')}`;
}

function formatRemainingTime(seconds) {
  const totalSeconds = Math.max(0, Math.ceil(seconds));
  if (totalSeconds < 60) return `${totalSeconds} ${translate('secondUnit')}`;
  return formatDuration(Math.ceil(totalSeconds / 60) * 60);
}

function updateCancelAllButton() {
  const hasActiveJobs = [...downloadJobs.values()].some((job) => job.status === 'active');
  elements.cancelDownload.hidden = !downloadSessionActive || !hasActiveJobs;
  if (hasActiveJobs && !elements.cancelDownload.disabled) {
    elements.cancelDownload.textContent = translate('cancelAll');
  }
}

async function startDownload(entry, { signal, onProgress } = {}) {
  const file = chooseVideoUrl(entry, elements.quality.value);
  if (!file) throw new Error(translate('noSafeDownload'));
  const filename = makeFilename(entry);

  const targetDirectory = directoryHandle;
  if (!targetDirectory) {
    const link = document.createElement('a');
    link.href = file.url;
    link.download = filename;
    link.target = '_blank';
    link.rel = 'noreferrer';
    document.body.append(link);
    link.click();
    link.remove();
    return { loaded: 0, total: null };
  }

  const response = await fetch(file.url, { signal });
  if (!response.ok) throw new Error(translate('videoServerHttp', { status: response.status }));
  if (!response.body) throw new Error(translate('noVideoStream'));

  return saveResponseToDirectory(response, targetDirectory, filename, { signal, onProgress });
}

function makeFilename(entry) {
  const title = String(entry.title || 'Mediathek-Video')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150) || 'Mediathek-Video';
  const date = entry.timestamp
    ? new Date(entry.timestamp * 1000).toISOString().slice(0, 10)
    : 'ohne-Datum';
  return `${title} - ${date}.mp4`;
}

function safeWebsiteUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : 'https://mediathekviewweb.de/';
  } catch {
    return 'https://mediathekviewweb.de/';
  }
}

function formatDate(timestamp) {
  return Number.isFinite(Number(timestamp))
    ? new Date(Number(timestamp) * 1000).toLocaleDateString(currentLanguage === 'de' ? 'de-DE' : 'en-GB')
    : '–';
}

function formatDuration(seconds) {
  if (!Number.isFinite(Number(seconds))) return '–';
  const totalMinutes = Math.floor(Number(seconds) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours
    ? `${hours} ${translate('hourUnit')} ${minutes} ${translate('minuteUnit')}`
    : `${totalMinutes} ${translate('minuteUnit')}`;
}

function formatBytes(bytes) {
  if (!Number.isFinite(Number(bytes)) || Number(bytes) <= 0) return '–';
  const value = Number(bytes);
  const unit = value < 1024 ** 3 ? 'MB' : 'GB';
  const divisor = unit === 'MB' ? 1024 ** 2 : 1024 ** 3;
  return `${new Intl.NumberFormat(currentLanguage === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: 1 }).format(value / divisor)} ${unit}`;
}

function formatProgressBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) {
    return `${new Intl.NumberFormat(currentLanguage === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: 1 }).format(value / 1024)} KB`;
  }
  return formatBytes(value);
}
