const PREDPONA = 'zk:';

function nacti(klic, vychozi) {
  try {
    const text = localStorage.getItem(PREDPONA + klic);
    return text ? JSON.parse(text) : vychozi;
  } catch {
    return vychozi;
  }
}

function uloz(klic, hodnota) {
  try {
    localStorage.setItem(PREDPONA + klic, JSON.stringify(hodnota));
    return true;
  } catch {
    return false;
  }
}

export function nactiUlozeneZeme() {
  return nacti('zeme', null);
}

export function ulozZeme(seznamZemi) {
  const data = { stazeno: Date.now(), seznamZemi };
  uloz('zeme', data);
  return data;
}

export function nactiNastaveni() {
  return nacti('nastaveni', { oblast: 'svet', pocet: 10 });
}

export function ulozNastaveni(nastaveni) {
  uloz('nastaveni', nastaveni);
}

const MAX_HISTORIE = 50;

export function nactiHistorii() {
  return nacti('historie', []);
}

export function pridejVysledek(vysledek) {
  return uloz('historie', [vysledek, ...nactiHistorii()].slice(0, MAX_HISTORIE));
}

export function smazHistorii() {
  uloz('historie', []);
}
