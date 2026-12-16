export const REGIONY = {
  ECS: 'Evropa a Střední Asie',
  EAS: 'Východní Asie a Tichomoří',
  SAS: 'Jižní Asie',
  MEA: 'Blízký východ a severní Afrika',
  SSF: 'Subsaharská Afrika',
  LCN: 'Latinská Amerika a Karibik',
  NAC: 'Severní Amerika',
};

export const OBLASTI = {
  svet: { nazev: 'Celý svět', regiony: null },
  evropa: { nazev: 'Evropa a Střední Asie', regiony: ['ECS'] },
  asie: { nazev: 'Asie a Tichomoří', regiony: ['EAS', 'SAS'] },
  afrika: { nazev: 'Afrika a Blízký východ', regiony: ['SSF', 'MEA'] },
  amerika: { nazev: 'Amerika', regiony: ['LCN', 'NAC'] },
};

export const POCTY_OTAZEK = [5, 10, 15];

const POCET_MOZNOSTI = 4;

const ceskeNazvy = new Intl.DisplayNames(['cs'], { type: 'region' });

export function sestavZeme(radky) {
  const seznamZemi = [];
  for (const radek of radky) {
    if (!REGIONY[radek.region?.id] || !/^[A-Z]{2}$/.test(radek.iso2Code)) continue;

    const nazev = ceskeNazvy.of(radek.iso2Code);
    if (!nazev || nazev === radek.iso2Code) continue;

    seznamZemi.push({
      iso2: radek.iso2Code.toLowerCase(),
      nazev,
      region: radek.region.id,
    });
  }
  return seznamZemi.sort((a, b) => a.nazev.localeCompare(b.nazev, 'cs'));
}

export function zemeVOblasti(seznamZemi, oblast) {
  const regiony = OBLASTI[oblast]?.regiony;
  return regiony ? seznamZemi.filter((z) => regiony.includes(z.region)) : seznamZemi;
}

export function vytvorOtazky(seznamZemi, nastaveni, nahoda = Math.random) {
  const vybraneZeme = zamichej(zemeVOblasti(seznamZemi, nastaveni.oblast), nahoda).slice(0, nastaveni.pocet);

  return vybraneZeme.map((zeme) => {
    const zeStejneOblasti = zamichej(seznamZemi.filter((z) => z.region === zeme.region && z !== zeme), nahoda);
    const ostatni = zamichej(seznamZemi.filter((z) => z.region !== zeme.region), nahoda);
    const spatne = [...zeStejneOblasti, ...ostatni].map((z) => z.nazev).slice(0, POCET_MOZNOSTI - 1);
    const moznosti = zamichej([zeme.nazev, ...spatne], nahoda);
    return { zeme, moznosti, spravna: moznosti.indexOf(zeme.nazev) };
  });
}

export function zamichej(pole, nahoda = Math.random) {
  const kopie = [...pole];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(nahoda() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}

export function vytvorVysledek(nastaveni, odpovedi) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    odehrano: Date.now(),
    nastaveni,
    skore: odpovedi.filter((o) => o.jeSpravne).length,
    celkem: odpovedi.length,
    odpovedi,
  };
}

export function procenta(cast, celkem) {
  return celkem ? Math.round((cast / celkem) * 100) : 0;
}

export function spocitejStatistiky(historie) {
  let spravne = 0;
  let celkem = 0;
  let nejlepsi = null;
  const chyby = [];

  for (const vysledek of historie) {
    spravne += vysledek.skore;
    celkem += vysledek.celkem;
    if (!nejlepsi || procenta(vysledek.skore, vysledek.celkem) > procenta(nejlepsi.skore, nejlepsi.celkem)) {
      nejlepsi = vysledek;
    }
    for (const odpoved of vysledek.odpovedi) {
      if (!odpoved.jeSpravne) chyby.push({ ...odpoved, odehrano: vysledek.odehrano });
    }
  }
  chyby.sort((a, b) => b.odehrano - a.odehrano);
  return { pocetKvizu: historie.length, spravne, celkem, nejlepsi, chyby };
}

export function popisNastaveni(nastaveni) {
  return `${OBLASTI[nastaveni.oblast]?.nazev || ''} · ${nastaveni.pocet} otázek`;
}
