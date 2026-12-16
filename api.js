import { sestavZeme } from './kviz.js';

const ADRESA_API = 'https://api.worldbank.org/v2/country?format=json&per_page=400';

export async function stahniZeme() {
  const ovladac = new AbortController();
  const casovac = setTimeout(() => ovladac.abort(), 30000);

  try {
    const odpoved = await fetch(ADRESA_API, { signal: ovladac.signal });

    if (!odpoved.ok) throw new Error(`Server odpověděl chybou ${odpoved.status}.`);

    const data = await odpoved.json();

    if (!Array.isArray(data) || !Array.isArray(data[1])) throw new Error('Server vrátil chybná data.');

    return sestavZeme(data[1]);
  } catch (chyba) {
    if (chyba.name === 'AbortError') throw new Error('Server neodpověděl včas.');
    if (chyba instanceof TypeError) throw new Error('Nepodařilo se připojit k serveru.');
    if (chyba instanceof SyntaxError) throw new Error('Server vrátil chybná data.');
    throw chyba;
  } finally {
    clearTimeout(casovac);
  }
}
