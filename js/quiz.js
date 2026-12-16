export const REGIONS = {
  ECS: 'Evropa a Střední Asie',
  EAS: 'Východní Asie a Tichomoří',
  SAS: 'Jižní Asie',
  MEA: 'Blízký východ a severní Afrika',
  SSF: 'Subsaharská Afrika',
  LCN: 'Latinská Amerika a Karibik',
  NAC: 'Severní Amerika',
};

export const AREAS = {
  world: { name: 'Celý svět', regions: null },
  europe: { name: 'Evropa a Střední Asie', regions: ['ECS'] },
  asia: { name: 'Asie a Tichomoří', regions: ['EAS', 'SAS'] },
  africa: { name: 'Afrika a Blízký východ', regions: ['SSF', 'MEA'] },
  americas: { name: 'Amerika', regions: ['LCN', 'NAC'] },
};

export const QUESTION_COUNTS = [5, 10, 15];

const CHOICES = 4;

const czechNames = new Intl.DisplayNames(['cs'], { type: 'region' });

export function buildCountries(rows) {
  const countries = [];
  for (const row of rows) {
    if (!REGIONS[row.region?.id] || !/^[A-Z]{2}$/.test(row.iso2Code)) continue;

    const name = czechNames.of(row.iso2Code);
    if (!name || name === row.iso2Code) continue;

    countries.push({
      code: row.id,
      iso2: row.iso2Code.toLowerCase(),
      name,
      nameEn: row.name,
      region: row.region.id,
    });
  }
  return countries.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
}

export function filterCountries(countries, area) {
  const regions = AREAS[area]?.regions;
  return regions ? countries.filter((c) => regions.includes(c.region)) : countries;
}

export function createQuestions(countries, settings, random = Math.random) {
  const subjects = shuffle(filterCountries(countries, settings.area), random).slice(0, settings.count);

  return subjects.map((country) => {
    const sameRegion = shuffle(countries.filter((c) => c.region === country.region && c !== country), random);
    const others = shuffle(countries.filter((c) => c.region !== country.region), random);
    const wrong = [...sameRegion, ...others].map((c) => c.name).slice(0, CHOICES - 1);
    const options = shuffle([country.name, ...wrong], random);
    return { country, options, answer: options.indexOf(country.name) };
  });
}

export function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createResult(settings, answers) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    playedAt: Date.now(),
    settings,
    score: answers.filter((a) => a.ok).length,
    total: answers.length,
    answers,
  };
}

export function percent(part, total) {
  return total ? Math.round((part / total) * 100) : 0;
}

export function computeStats(history) {
  let ok = 0;
  let total = 0;
  let best = null;
  const mistakes = [];

  for (const result of history) {
    ok += result.score;
    total += result.total;
    if (!best || percent(result.score, result.total) > percent(best.score, best.total)) best = result;
    for (const answer of result.answers) {
      if (!answer.ok && answer.iso2) mistakes.push({ ...answer, playedAt: result.playedAt });
    }
  }
  mistakes.sort((a, b) => b.playedAt - a.playedAt);
  return { quizzes: history.length, ok, total, best, mistakes };
}

export function describeSettings(settings) {
  return `${AREAS[settings.area]?.name || ''} · ${settings.count} otázek`;
}
