const PREFIX = 'zk:';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getCachedCountries() {
  return read('countries', null);
}

export function saveCountries(countries) {
  const entry = { fetchedAt: Date.now(), countries };
  write('countries', entry);
  return entry;
}

export function getSettings() {
  return read('settings', { area: 'world', count: 10 });
}

export function saveSettings(settings) {
  write('settings', settings);
}

const MAX_HISTORY = 50;

export function getHistory() {
  return read('history', []);
}

export function addResult(result) {
  return write('history', [result, ...getHistory()].slice(0, MAX_HISTORY));
}

export function clearHistory() {
  write('history', []);
}
