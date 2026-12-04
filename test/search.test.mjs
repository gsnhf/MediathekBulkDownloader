import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, chooseVideoUrl, parseQuery, removeDuplicateResults } from '../search.mjs';
import {
  reserveAvailableFilename,
  runWithConcurrency,
  saveResponseToDirectory,
  streamResponseToFile,
} from '../download.mjs';

test('parses MediathekViewWeb selectors and minute-based duration filters', () => {
  assert.deepEqual(parseQuery('!ARD !ZDF #Olympia,Tokio +Doku *Berlin >30 <90'), {
    queries: [
      { fields: ['channel'], query: 'ard' },
      { fields: ['channel'], query: 'zdf' },
      { fields: ['topic'], query: 'olympia tokio' },
      { fields: ['title'], query: 'doku' },
      { fields: ['description'], query: 'berlin' },
    ],
    duration_min: 1800,
    duration_max: 5400,
    excludedTitles: [],
  });
});

test('uses the default topic/title fields or searches all fields when requested', () => {
  assert.deepEqual(parseQuery('Weltall'), {
    queries: [{ fields: ['topic', 'title'], query: 'weltall' }],
    duration_min: undefined,
    duration_max: undefined,
    excludedTitles: [],
  });
  assert.deepEqual(parseQuery('Weltall', true).queries[0].fields, ['channel', 'topic', 'title', 'description']);
});

test('parses hyphenated terms as case-insensitive title exclusions', () => {
  assert.deepEqual(parseQuery('Doku -Englisch -dub'), {
    queries: [{ fields: ['topic', 'title'], query: 'doku' }],
    duration_min: undefined,
    duration_max: undefined,
    excludedTitles: ['englisch', 'dub'],
  });
});

test('excludes are not sent as positive API search terms', () => {
  assert.deepEqual(buildRequest('Doku -Englisch').queries, [
    { fields: ['topic', 'title'], query: 'doku' },
  ]);
});

test('removes only results with the same normalized title and file size', () => {
  const results = [
    { title: 'Sendung 1', size: 1024 },
    { title: ' sendung   1 ', size: '1024' },
    { title: 'Sendung 1', size: 2048 },
    { title: 'Sendung 2', size: 1024 },
    { title: 'Sendung 1', size: null },
    { title: '', size: 1024 },
  ];

  assert.deepEqual(removeDuplicateResults(results), [
    results[0],
    results[2],
    results[3],
    results[4],
    results[5],
  ]);
});

test('builds the API request with pagination, sort, and future-content filter', () => {
  assert.deepEqual(buildRequest('!ARD >20', {
    future: true,
    sort: 'duration_asc',
    page: 2,
    pageSize: 10,
  }), {
    queries: [{ fields: ['channel'], query: 'ard' }],
    sortBy: 'duration',
    sortOrder: 'asc',
    future: true,
    offset: 20,
    size: 10,
    duration_min: 1200,
  });
});

test('builds chunked all-results requests with an explicit offset', () => {
  const request = buildRequest('Weltall', { pageSize: 100, offset: 200 });
  assert.equal(request.offset, 200);
  assert.equal(request.size, 100);
});

test('chooses requested quality and falls back when it is unavailable', () => {
  const entry = {
    url_video: 'https://cdn.example/standard.mp4',
    url_video_low: 'https://cdn.example/low.mp4',
  };
  assert.deepEqual(chooseVideoUrl(entry, 'hd'), { url: entry.url_video, quality: 'normal' });
  assert.deepEqual(chooseVideoUrl(entry, 'low'), { url: entry.url_video_low, quality: 'low' });
  assert.equal(chooseVideoUrl({ url_video: 'http://cdn.example/video.mp4' }), null);
  assert.equal(chooseVideoUrl({ url_video: 'https://cdn.example/video.m3u8' }), null);
});

test('streams a response to disk and reports downloaded byte progress', async () => {
  const updates = [];
  const saved = [];
  const response = new Response(new Uint8Array([1, 2, 3, 4]), {
    headers: { 'content-length': '4' },
  });
  const writable = new WritableStream({
    write(chunk) {
      saved.push(...chunk);
    },
  });

  const result = await streamResponseToFile(response, writable, (loaded, total) => {
    updates.push({ loaded, total });
  });

  assert.deepEqual(saved, [1, 2, 3, 4]);
  assert.equal(result.loaded, 4);
  assert.equal(result.total, 4);
  assert.deepEqual(updates, [{ loaded: 4, total: 4 }]);
});

test('aborts the stream and discards the partial writable when cancelled', async () => {
  const controller = new AbortController();
  let writableAborted = false;
  let markWriteStarted;
  const writeStarted = new Promise((resolve) => {
    markWriteStarted = resolve;
  });
  const response = new Response(new Uint8Array([1, 2, 3, 4]));
  const writable = new WritableStream({
    write() {
      markWriteStarted();
      return new Promise((resolve) => controller.signal.addEventListener('abort', resolve, { once: true }));
    },
    abort() {
      writableAborted = true;
    },
  });

  const streaming = streamResponseToFile(response, writable, () => {}, { signal: controller.signal });
  await writeStarted;
  controller.abort();

  await assert.rejects(streaming, { name: 'AbortError' });
  assert.equal(writableAborted, true);
});

test('runs no more workers than the selected concurrency limit', async () => {
  let active = 0;
  let maximumActive = 0;
  const completed = [];

  await runWithConcurrency(Array.from({ length: 12 }, (_, index) => index), 10, async (value) => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    completed.push(value);
    active -= 1;
  });

  assert.equal(maximumActive, 10);
  assert.deepEqual(completed.sort((left, right) => left - right), Array.from({ length: 12 }, (_, index) => index));
});

test('reserves distinct filenames for simultaneous downloads', async () => {
  const existing = new Set(['episode.mp4']);
  const directory = {
    async getFileHandle(name) {
      if (existing.has(name)) return {};
      const error = new Error('not found');
      error.name = 'NotFoundError';
      throw error;
    },
  };

  const first = await reserveAvailableFilename(directory, 'episode.mp4');
  const second = await reserveAvailableFilename(directory, 'episode.mp4');

  assert.equal(first.filename, 'episode (2).mp4');
  assert.equal(second.filename, 'episode (3).mp4');
  first.release();
  second.release();
});

test('removes the incomplete destination file after cancelling a save', async () => {
  const controller = new AbortController();
  const createdFiles = new Set();
  let writeStartedResolve;
  const writeStarted = new Promise((resolve) => {
    writeStartedResolve = resolve;
  });
  let writableAborted = false;
  const directory = {
    async getFileHandle(name, options) {
      if (!options.create) {
        if (createdFiles.has(name)) return {};
        const error = new Error('not found');
        error.name = 'NotFoundError';
        throw error;
      }

      createdFiles.add(name);
      return {
        async createWritable() {
          return new WritableStream({
            write() {
              writeStartedResolve();
              return new Promise((resolve) => controller.signal.addEventListener('abort', resolve, { once: true }));
            },
            abort() {
              writableAborted = true;
            },
          });
        },
      };
    },
    async removeEntry(name) {
      if (!createdFiles.delete(name)) {
        const error = new Error('not found');
        error.name = 'NotFoundError';
        throw error;
      }
    },
  };
  const response = new Response(new Uint8Array([1, 2, 3]));

  const saving = saveResponseToDirectory(response, directory, 'partial.mp4', { signal: controller.signal });
  await writeStarted;
  controller.abort();

  await assert.rejects(saving, { name: 'AbortError' });
  assert.equal(writableAborted, true);
  assert.deepEqual([...createdFiles], []);
});
