export function parseQuery(query, everywhere = false) {
  const channels = [];
  const topics = [];
  const titles = [];
  const descriptions = [];
  const generics = [];
  const excludedTitles = [];
  let duration_min;
  let duration_max;

  for (const token of query.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    if (token.startsWith('!') || token.startsWith('#') || token.startsWith('+') || token.startsWith('*')) {
      const values = token.slice(1).split(',').filter(Boolean);
      if (!values.length) continue;

      if (token.startsWith('!')) channels.push(values);
      else if (token.startsWith('#')) topics.push(values);
      else if (token.startsWith('+')) titles.push(values);
      else descriptions.push(values);
    } else if (token.startsWith('>')) {
      const minutes = Number(token.slice(1));
      if (Number.isFinite(minutes)) duration_min = minutes * 60;
    } else if (token.startsWith('<')) {
      const minutes = Number(token.slice(1));
      if (Number.isFinite(minutes)) duration_max = minutes * 60;
    } else if (token.startsWith('-') && token.length > 1) {
      excludedTitles.push(token.slice(1));
    } else {
      generics.push(token);
    }
  }

  const queries = [];
  for (const [fields, groups] of [
    [['channel'], channels],
    [['topic'], topics],
    [['title'], titles],
    [['description'], descriptions],
  ]) {
    for (const group of groups) queries.push({ fields, query: group.join(' ') });
  }

  if (generics.length) {
    const fields = everywhere
      ? ['channel', 'topic', 'title', 'description']
      : topics.length === 0 ? ['topic', 'title'] : ['title'];
    queries.push({ fields, query: generics.join(' ') });
  }

  return { queries, duration_min, duration_max, excludedTitles };
}

export function buildRequest(query, options = {}) {
  const parsed = parseQuery(query, options.everywhere);
  const [sortBy, sortOrder] = (options.sort ?? 'timestamp_desc').split('_');
  const body = {
    queries: parsed.queries,
    sortBy,
    sortOrder,
    future: Boolean(options.future),
    offset: options.offset ?? (options.page ?? 0) * (options.pageSize ?? 20),
    size: options.pageSize ?? 20,
  };

  if (parsed.duration_min !== undefined) body.duration_min = parsed.duration_min;
  if (parsed.duration_max !== undefined) body.duration_max = parsed.duration_max;
  return body;
}

export function removeDuplicateResults(results) {
  const seen = new Set();
  return results.filter((entry) => {
    const name = String(entry.title ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const size = Number(entry.size);
    if (!name || entry.size === null || entry.size === undefined || !Number.isFinite(size)) return true;

    const key = JSON.stringify([name, size]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function chooseVideoUrl(entry, quality = 'normal') {
  const candidates = {
    hd: entry.url_video_hd,
    normal: entry.url_video,
    low: entry.url_video_low,
  };
  const preferences = quality === 'hd'
    ? ['hd', 'normal', 'low']
    : quality === 'low' ? ['low', 'normal', 'hd'] : ['normal', 'hd', 'low'];

  for (const candidate of preferences) {
    if (isDirectVideoUrl(candidates[candidate])) {
      return { url: candidates[candidate], quality: candidate };
    }
  }
  return null;
}

function isDirectVideoUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.pathname.toLowerCase().endsWith('.m3u8');
  } catch {
    return false;
  }
}
