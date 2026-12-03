let filenameReservationLock = Promise.resolve();
const reservedFilenames = new WeakMap();

export async function runWithConcurrency(items, maxConcurrent, worker, shouldStop = () => false) {
  const limit = Math.min(items.length, Math.max(1, Math.floor(Number(maxConcurrent)) || 1));
  let nextIndex = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (!shouldStop()) {
      const index = nextIndex++;
      if (index >= items.length) return;
      await worker(items[index], index);
    }
  });

  const outcomes = await Promise.allSettled(workers);
  const failedWorker = outcomes.find((outcome) => outcome.status === 'rejected');
  if (failedWorker) throw failedWorker.reason;
}

export async function reserveAvailableFilename(directory, filename, signal) {
  let unlock;
  const previous = filenameReservationLock;
  filenameReservationLock = new Promise((resolve) => {
    unlock = resolve;
  });
  await previous;

  try {
    if (signal?.aborted) throw new DOMException('Download abgebrochen.', 'AbortError');
    let reservations = reservedFilenames.get(directory);
    if (!reservations) {
      reservations = new Set();
      reservedFilenames.set(directory, reservations);
    }

    const dot = filename.lastIndexOf('.');
    const stem = dot > -1 ? filename.slice(0, dot) : filename;
    const extension = dot > -1 ? filename.slice(dot) : '';
    for (let suffix = 1; ; suffix += 1) {
      const candidate = suffix === 1 ? filename : `${stem} (${suffix})${extension}`;
      if (reservations.has(candidate)) continue;
      try {
        await directory.getFileHandle(candidate, { create: false });
      } catch (error) {
        if (error.name !== 'NotFoundError') throw error;
        reservations.add(candidate);
        let released = false;
        return {
          filename: candidate,
          release() {
            if (released) return;
            released = true;
            reservations.delete(candidate);
          },
        };
      }
    }
  } finally {
    unlock();
  }
}

export async function saveResponseToDirectory(response, directory, filename, { signal, onProgress } = {}) {
  const reservation = await reserveAvailableFilename(directory, filename, signal);
  let saved = false;
  try {
    if (signal?.aborted) throw new DOMException('Download abgebrochen.', 'AbortError');
    const fileHandle = await directory.getFileHandle(reservation.filename, { create: true });
    const writable = await fileHandle.createWritable();
    const progress = await streamResponseToFile(response, writable, onProgress, { signal });
    saved = true;
    return { ...progress, filename: reservation.filename };
  } finally {
    try {
      if (!saved) {
        try {
          await directory.removeEntry(reservation.filename);
        } catch (error) {
          if (error.name !== 'NotFoundError') {
            const cleanupError = new Error(`Die unvollständige Datei ${reservation.filename} konnte nicht entfernt werden: ${error.message}`);
            cleanupError.name = 'CleanupError';
            throw cleanupError;
          }
        }
      }
    } finally {
      reservation.release();
    }
  }
}

export async function streamResponseToFile(response, writable, onProgress = () => {}, { signal } = {}) {
  if (!response.body) throw new Error('Der Videoserver hat keinen Download-Datenstrom geliefert.');

  const contentLength = Number(response.headers.get('content-length'));
  const total = Number.isFinite(contentLength) && contentLength > 0 ? contentLength : null;
  let loaded = 0;
  const progressStream = new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      onProgress(loaded, total);
      controller.enqueue(chunk);
    },
  });

  const options = signal ? { signal } : undefined;
  await response.body.pipeThrough(progressStream).pipeTo(writable, options);
  return { loaded, total };
}
