import { stahniZeme } from './api.js';
import {
  nactiUlozeneZeme, ulozZeme, nactiNastaveni, ulozNastaveni, nactiHistorii, pridejVysledek, smazHistorii,
} from './uloziste.js';
import {
  REGIONY, OBLASTI, POCTY_OTAZEK,
  vytvorOtazky, vytvorVysledek, spocitejStatistiky, procenta, popisNastaveni, zamichej,
} from './kviz.js';

const obsah = document.getElementById('obsah');

const MAX_STARI_DAT = 7 * 24 * 60 * 60 * 1000;

let hra = null;

let ovladaniKlavesami = null;

let cisloVykresleni = 0;

const formatCasu = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
});

function zapisCas(cas) {
  return formatCasu.format(new Date(cas));
}

function prvek(znacka, vlastnosti = {}, ...obsah) {
  const novy = document.createElement(znacka);
  for (const [klic, hodnota] of Object.entries(vlastnosti)) {
    if (hodnota == null || hodnota === false) continue;
    if (klic === 'class') novy.className = hodnota;
    else if (klic.startsWith('on')) novy.addEventListener(klic.slice(2), hodnota);
    else novy.setAttribute(klic, hodnota === true ? '' : hodnota);
  }
  for (const dite of obsah.flat()) {
    if (dite == null || dite === false) continue;
    novy.append(dite instanceof Node ? dite : document.createTextNode(String(dite)));
  }
  return novy;
}

function ikona(nazev, trida) {
  return prvek('i', { 'data-lucide': nazev, class: trida });
}

function obnovIkony() {
  if (window.lucide) window.lucide.createIcons();
}

function hlaska(typ, text) {
  const ikony = {
    nacitani: 'loader-circle', chyba: 'circle-alert', prazdne: 'info', info: 'info', uspech: 'circle-check',
  };
  return prvek('p', { class: `hlaska hlaska-${typ}`, role: typ === 'chyba' ? 'alert' : 'status' },
    ikona(ikony[typ], typ === 'nacitani' ? 'toci-se' : null), prvek('span', {}, text));
}

function hlavickaStranky(nadpis, popis) {
  return prvek('header', { class: 'sloupek sloupek-maly' },
    prvek('h1', {}, nadpis),
    popis && prvek('p', { class: 'perex' }, popis));
}

function napln(cil, ...prvky) {
  cil.replaceChildren(...prvky.flat().filter(Boolean));
  obnovIkony();
}

function prepinac(nazev, popisek, volby, vybrano) {
  return prvek('fieldset', { class: 'bez-ramecku' },
    prvek('legend', {}, popisek),
    prvek('div', { class: 'prepinac' },
      Object.entries(volby).map(([hodnota, text]) => prvek('label', {},
        prvek('input', { type: 'radio', name: nazev, value: hodnota, checked: String(hodnota) === String(vybrano) }),
        text))));
}

function rozbalovaciSeznam(nazev, popisek, volby, vybrano) {
  const seznam = prvek('select', { name: nazev },
    Object.entries(volby).map(([hodnota, text]) => prvek('option', { value: hodnota }, text)));
  seznam.value = vybrano;
  return prvek('div', { class: 'pole' }, prvek('label', {}, popisek, seznam));
}

function obrazekVlajky(iso2, sirka, trida) {
  const sirky = [20, 40, 80, 160, 320, 640];
  const sirka1 = sirky.find((s) => s >= sirka) || 640;
  const sirka2 = sirky.find((s) => s >= sirka * 2) || 640;
  const vOtazce = trida === 'vlajka-velka';
  return prvek('img', {
    class: trida,
    src: `https://flagcdn.com/w${sirka1}/${iso2}.png`,
    srcset: `https://flagcdn.com/w${sirka2}/${iso2}.png 2x`,
    alt: vOtazce ? 'Vlajka' : '',
    loading: vOtazce ? 'eager' : 'lazy',
    crossorigin: 'anonymous',
    onerror: (udalost) => udalost.target.classList.add('vlajka-chybi'),
  });
}

async function nactiZeme() {
  const ulozene = nactiUlozeneZeme();
  if (ulozene && Date.now() - ulozene.stazeno < MAX_STARI_DAT) return { data: ulozene, chyba: null };
  if (!navigator.onLine) return { data: ulozene, chyba: 'Jsi offline.' };
  try {
    const seznamZemi = await stahniZeme();
    if (seznamZemi.length < 100) throw new Error('Server vrátil chybná data.');
    return { data: ulozZeme(seznamZemi), chyba: null };
  } catch (chyba) {
    return { data: ulozene, chyba: chyba.message };
  }
}

async function zobrazKviz() {
  if (hra) {
    zobrazOtazku();
    return;
  }
  const mojeCislo = cisloVykresleni;
  const telo = prvek('div', {});
  const stena = prvek('div', { class: 'stena-vlajek', 'aria-hidden': 'true' });

  napln(telo, hlaska('nacitani', 'Načítám seznam zemí…'));
  napln(obsah, prvek('div', { class: 'sloupek sloupek-velky' },
    prvek('section', { class: 'uvod' },
      prvek('div', { class: 'sloupek' },
        prvek('h1', {}, 'Zeměpisný kvíz'),
        prvek('p', { class: 'uvod-text' }, 'Poznáš všechny vlajky světa?')),
      stena),
    telo));

  const { data, chyba } = await nactiZeme();
  if (mojeCislo !== cisloVykresleni) return;

  if (!data) {
    napln(telo, prvek('div', { class: 'sloupek' },
      hlaska('chyba', `Seznam zemí se nepodařilo načíst. ${chyba}`),
      prvek('button', { class: 'tlacitko tlacitko-obrys zarovnat-vlevo', type: 'button', onclick: zobrazKviz },
        ikona('refresh-cw'), 'Zkusit znovu')));
    return;
  }

  napln(stena, zamichej(data.seznamZemi).slice(0, 20).map((z) => obrazekVlajky(z.iso2, 80, 'vlajka-stena')));
  const nejlepsi = spocitejStatistiky(nactiHistorii()).nejlepsi;

  const ulozene = nactiNastaveni();
  const nastaveni = {
    oblast: ulozene.oblast in OBLASTI ? ulozene.oblast : 'svet',
    pocet: POCTY_OTAZEK.includes(ulozene.pocet) ? ulozene.pocet : 10,
  };

  const formular = prvek('form', { class: 'sloupek' },
    rozbalovaciSeznam('oblast', 'Oblast',
      Object.fromEntries(Object.entries(OBLASTI).map(([klic, o]) => [klic, o.nazev])), nastaveni.oblast),
    prepinac('pocet', 'Počet otázek',
      Object.fromEntries(POCTY_OTAZEK.map((n) => [n, String(n)])), nastaveni.pocet),
    prvek('button', { class: 'tlacitko tlacitko-cele', type: 'submit' }, ikona('play'), 'Začít kvíz'));

  formular.addEventListener('submit', (udalost) => {
    udalost.preventDefault();
    const pole = formular.elements;
    const zvolene = { oblast: pole.oblast.value, pocet: Number(pole.pocet.value) };
    ulozNastaveni(zvolene);
    spustHru(zvolene, data.seznamZemi);
  });

  napln(telo, prvek('div', { class: 'mrizka' },
    prvek('section', { class: 'sloupec-7 plocha sloupek' }, prvek('h2', {}, 'Nastavení'), formular),
    prvek('section', { class: 'sloupec-5 sloupek' },
      prvek('div', { class: 'statistiky' },
        statistika(String(data.seznamZemi.length), 'vlajek'),
        statistika(nejlepsi ? `${procenta(nejlepsi.skore, nejlepsi.celkem)} %` : '–', 'tvůj rekord')),
      chyba && hlaska('info', `Používám uložený seznam zemí. ${chyba}`),
      prvek('p', { class: 'zdroj' }, ikona('clock'), `Data: Světová banka, ${zapisCas(data.stazeno)}`))));
}

function statistika(cislo, popisek) {
  return prvek('div', { class: 'statistika' },
    prvek('div', { class: 'statistika-cislo' }, cislo), prvek('div', { class: 'statistika-popis' }, popisek));
}

function spustHru(nastaveni, seznamZemi) {
  const otazky = vytvorOtazky(seznamZemi, nastaveni);
  hra = { nastaveni, seznamZemi, otazky, poradi: 0, odpovedi: [] };
  zobrazOtazku();
}

function zobrazOtazku() {
  const otazka = hra.otazky[hra.poradi];
  const celkem = hra.otazky.length;
  const skore = hra.odpovedi.filter((o) => o.jeSpravne).length;
  const vyhodnoceni = prvek('div', { class: 'sloupek vyhodnoceni', 'aria-live': 'polite' });

  const tlacitka = otazka.moznosti.map((moznost, i) => prvek('button', {
    class: 'moznost', type: 'button', onclick: () => odpovez(i),
  }, prvek('span', { class: 'moznost-pismeno' }, 'ABCD'[i]), prvek('span', {}, moznost)));

  function odpovez(zvolena) {
    const jeSpravne = zvolena === otazka.spravna;
    tlacitka.forEach((tlacitko, i) => {
      tlacitko.disabled = true;
      if (i === otazka.spravna) tlacitko.classList.add('spravne');
      else if (i === zvolena) tlacitko.classList.add('spatne');
    });
    hra.odpovedi.push({
      iso2: otazka.zeme.iso2,
      spravnaOdpoved: otazka.moznosti[otazka.spravna],
      zvolenaOdpoved: otazka.moznosti[zvolena],
      jeSpravne,
    });
    const posledni = hra.poradi === celkem - 1;
    const dalsi = prvek('button', { class: 'tlacitko tlacitko-cele', type: 'button', onclick: dalsiOtazka },
      posledni ? 'Zobrazit výsledek' : 'Další otázka', ikona('arrow-right'));
    const verdikt = jeSpravne ? hlaska('uspech', 'Správně!') : hlaska('chyba', 'Špatně.');
    napln(vyhodnoceni, verdikt, kartaZeme(otazka.zeme), dalsi);
    verdikt.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    dalsi.focus({ preventScroll: true });
  }

  napln(obsah, prvek('div', { class: 'sloupek sloupek-velky' },
    prvek('div', { class: 'sloupek sloupek-maly' },
      prvek('div', { class: 'kviz-hlavicka' },
        prvek('span', {}, `Otázka ${hra.poradi + 1} z ${celkem}`),
        prvek('span', {}, `Skóre ${skore}`)),
      prvek('div', { class: 'postup', role: 'progressbar', 'aria-label': 'Postup kvízem',
        'aria-valuemin': 0, 'aria-valuemax': celkem, 'aria-valuenow': hra.poradi },
      prvek('span', { style: `width: ${(hra.poradi / celkem) * 100}%` }))),
    prvek('div', { class: 'mrizka' },
      prvek('section', { class: 'sloupec-7 sloupek' },
        prvek('h1', { class: 'otazka' }, 'Které zemi patří tahle vlajka?'),
        prvek('div', { class: 'otazka-vlajka' }, obrazekVlajky(otazka.zeme.iso2, 280, 'vlajka-velka')),
        prvek('div', { class: 'moznosti' }, tlacitka),
        prvek('button', { class: 'tlacitko tlacitko-obrys tlacitko-male zarovnat-vlevo', type: 'button', onclick: ukonciHru },
          ikona('x'), 'Ukončit kvíz')),
      prvek('section', { class: 'sloupec-5' }, vyhodnoceni))));

  ovladaniKlavesami = (udalost) => {
    if (udalost.ctrlKey || udalost.metaKey || udalost.altKey) return;
    const klavesa = udalost.key.toLowerCase();
    const i = klavesa.length === 1 ? Math.max('abcd'.indexOf(klavesa), '1234'.indexOf(klavesa)) : -1;
    if (i >= 0 && !tlacitka[i].disabled) {
      udalost.preventDefault();
      tlacitka[i].click();
    }
  };

  const pristi = hra.otazky[hra.poradi + 1];
  if (pristi) obrazekVlajky(pristi.zeme.iso2, 280, 'vlajka-velka');
}

function dalsiOtazka() {
  hra.poradi += 1;
  if (hra.poradi < hra.otazky.length) {
    window.scrollTo(0, 0);
    zobrazOtazku();
  } else {
    zobrazKonec();
  }
}

function ukonciHru() {
  if (hra.odpovedi.length > 0 && !confirm('Ukončit kvíz? Výsledek se neuloží.')) return;
  hra = null;
  ovladaniKlavesami = null;
  zobrazKviz();
}

function kartaZeme(zeme) {
  return prvek('article', { class: 'panel karta-zeme' },
    obrazekVlajky(zeme.iso2, 64, 'vlajka-mala'),
    prvek('div', {},
      prvek('h2', {}, zeme.nazev),
      prvek('p', { class: 'karta-popis' }, REGIONY[zeme.region])));
}

function zobrazKonec() {
  ovladaniKlavesami = null;
  const dosavadniNejlepsi = spocitejStatistiky(nactiHistorii()).nejlepsi;
  const vysledek = vytvorVysledek(hra.nastaveni, hra.odpovedi);
  const ulozeno = pridejVysledek(vysledek);
  const { nastaveni, seznamZemi } = hra;
  hra = null;

  const pct = procenta(vysledek.skore, vysledek.celkem);
  const jeRekord = !dosavadniNejlepsi || pct > procenta(dosavadniNejlepsi.skore, dosavadniNejlepsi.celkem);
  const chyby = vysledek.odpovedi.filter((o) => !o.jeSpravne);

  napln(obsah, prvek('div', { class: 'sloupek sloupek-velky' },
    hlavickaStranky('Hotovo', popisNastaveni(nastaveni)),
    prvek('div', { class: 'mrizka' },
      prvek('section', { class: 'sloupec-5 sloupek' },
        prvek('div', { class: 'panel na-stred' },
          prvek('div', { class: 'kruh', style: `--p: ${pct}`, role: 'img', 'aria-label': `${pct} % správně` },
            prvek('div', { class: 'kruh-vnitrek' },
              prvek('div', {}, prvek('strong', {}, `${vysledek.skore} / ${vysledek.celkem}`), prvek('span', {}, `${pct} %`))))),
        jeRekord && vysledek.skore > 0 && hlaska('uspech', 'Nový osobní rekord!'),
        !ulozeno && hlaska('chyba', 'Výsledek se nepodařilo uložit.'),
        prvek('div', { class: 'sloupek sloupek-maly' },
          prvek('button', {
            class: 'tlacitko tlacitko-cele', type: 'button',
            onclick: () => spustHru(nastaveni, seznamZemi),
          }, ikona('rotate-ccw'), 'Hrát znovu'),
          prvek('a', { class: 'tlacitko tlacitko-obrys tlacitko-cele', href: '#/vysledky' }, ikona('chart-column'), 'Všechny výsledky'))),
      prvek('section', { class: 'sloupec-7 sloupek' },
        prvek('h2', {}, 'Chyby'),
        chyby.length === 0
          ? hlaska('prazdne', 'Žádná chyba.')
          : prvek('ul', { class: 'seznam' }, chyby.map(kartaChyby))))));
}

function kartaChyby(odpoved) {
  return prvek('li', { class: 'karta' },
    obrazekVlajky(odpoved.iso2, 48, 'vlajka-mala'),
    prvek('div', { class: 'karta-obsah' },
      prvek('p', { class: 'karta-nazev' }, odpoved.spravnaOdpoved),
      prvek('p', { class: 'karta-popis' }, `Tvoje odpověď: ${odpoved.zvolenaOdpoved}`)));
}

const POCET_ZOBRAZENYCH_CHYB = 10;

function zobrazVysledky() {
  const historie = nactiHistorii();
  const hlavicka = hlavickaStranky('Výsledky');
  if (historie.length === 0) {
    napln(obsah, prvek('div', { class: 'sloupek sloupek-velky' }, hlavicka,
      prvek('div', { class: 'sloupek' },
        hlaska('prazdne', 'Zatím žádné výsledky.'),
        prvek('a', { class: 'tlacitko zarovnat-vlevo', href: '#/' }, ikona('play'), 'Hrát kvíz'))));
    return;
  }

  const statistiky = spocitejStatistiky(historie);

  napln(obsah, prvek('div', { class: 'sloupek sloupek-velky' },
    hlavicka,
    prvek('div', { class: 'statistiky' },
      statistika(String(statistiky.pocetKvizu), 'kvízů'),
      statistika(`${procenta(statistiky.spravne, statistiky.celkem)} %`, 'úspěšnost'),
      statistika(`${procenta(statistiky.nejlepsi.skore, statistiky.nejlepsi.celkem)} %`, 'nejlepší')),
    prvek('div', { class: 'mrizka' },
      prvek('section', { class: 'sloupec-7 sloupek' },
        prvek('h2', {}, 'Odehrané kvízy'),
        prvek('ul', { class: 'seznam' }, historie.map(kartaVysledku)),
        prvek('button', { class: 'tlacitko tlacitko-obrys tlacitko-male zarovnat-vlevo', type: 'button', onclick: poKliknutiSmazat },
          ikona('trash-2'), 'Smazat historii')),
      prvek('section', { class: 'sloupec-5 sloupek' },
        prvek('h2', {}, 'Chyby k zopakování'),
        statistiky.chyby.length === 0
          ? hlaska('prazdne', 'Zatím žádné chyby.')
          : prvek('ul', { class: 'seznam' }, statistiky.chyby.slice(0, POCET_ZOBRAZENYCH_CHYB).map(kartaChyby))))));
}

function kartaVysledku(vysledek) {
  const pct = procenta(vysledek.skore, vysledek.celkem);
  const trida = pct >= 70 ? 'stitek-dobre' : pct >= 40 ? 'stitek-ujde' : 'stitek-spatne';
  return prvek('li', { class: 'karta' },
    prvek('div', { class: 'karta-obsah' },
      prvek('p', { class: 'karta-nazev' }, popisNastaveni(vysledek.nastaveni)),
      prvek('p', { class: 'karta-popis' }, zapisCas(vysledek.odehrano))),
    prvek('span', { class: `stitek ${trida}` }, `${vysledek.skore} / ${vysledek.celkem}`));
}

function poKliknutiSmazat() {
  if (!confirm('Smazat historii?')) return;
  smazHistorii();
  zobrazVysledky();
}

const obrazovky = {
  '#/': { zalozka: 'kviz', zobraz: zobrazKviz },
  '#/vysledky': { zalozka: 'vysledky', zobraz: zobrazVysledky },
};

function smerovac() {
  const obrazovka = obrazovky[location.hash || '#/'];
  if (!obrazovka) {
    location.hash = '#/';
    return;
  }
  cisloVykresleni += 1;
  ovladaniKlavesami = null;
  document.querySelectorAll('.navigace a').forEach((odkaz) => {
    if (odkaz.dataset.zalozka === obrazovka.zalozka) odkaz.setAttribute('aria-current', 'page');
    else odkaz.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  obrazovka.zobraz();
}

function aktualizujStavSite() {
  document.getElementById('offline').hidden = navigator.onLine;
}

window.addEventListener('hashchange', smerovac);
document.addEventListener('keydown', (udalost) => ovladaniKlavesami?.(udalost));
window.addEventListener('online', aktualizujStavSite);
window.addEventListener('offline', aktualizujStavSite);

aktualizujStavSite();
smerovac();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
    .catch((chyba) => console.warn('Service worker se nepodařilo zaregistrovat:', chyba));
}
