import { buildCountries } from './quiz.js';

const COUNTRIES_URL = 'https://api.worldbank.org/v2/country?format=json&per_page=400';

export async function fetchCountries() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(COUNTRIES_URL, { signal: controller.signal });

    if (!res.ok) throw new Error(`Server odpověděl chybou ${res.status}.`);

    const data = await res.json();

    if (!Array.isArray(data) || !Array.isArray(data[1])) throw new Error('Server vrátil neočekávaná data.');

    return buildCountries(data[1]);
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Server neodpověděl včas.');
    if (err instanceof TypeError) throw new Error('Nepodařilo se připojit k serveru.');
    if (err instanceof SyntaxError) throw new Error('Server vrátil chybnou odpověď.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
