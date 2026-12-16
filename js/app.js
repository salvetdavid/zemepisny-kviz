import { fetchCountries } from './api.js';
import {
  getCachedCountries, saveCountries, getSettings, saveSettings, getHistory, addResult, clearHistory,
} from './storage.js';
import {
  REGIONS, AREAS, QUESTION_COUNTS,
  createQuestions, createResult, computeStats, percent, describeSettings, shuffle,
} from './quiz.js';

const view = document.getElementById('view');

const DATA_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

let game = null;

let keyHandler = null;

let renderToken = 0;

const stampFormat = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
});

function formatStamp(timestamp) {
  return stampFormat.format(new Date(timestamp));
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function icon(name, className) {
  return el('i', { 'data-lucide': name, class: className });
}

function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function stateBox(type, text) {
  const icons = {
    loading: 'loader-circle', error: 'circle-alert', empty: 'info', info: 'info', success: 'circle-check',
  };
  return el('p', { class: `state state-${type}`, role: type === 'error' ? 'alert' : 'status' },
    icon(icons[type], type === 'loading' ? 'spin' : null), el('span', {}, text));
}

function pageHeader(title, text) {
  return el('header', { class: 'stack stack-sm' }, el('h1', {}, title), el('p', { class: 'lead' }, text));
}

function fill(target, ...nodes) {
  target.replaceChildren(...nodes.flat().filter(Boolean));
  refreshIcons();
}

function segmented(name, legend, choices, selected) {
  return el('fieldset', { class: 'plain' },
    el('legend', {}, legend),
    el('div', { class: 'segmented' },
      Object.entries(choices).map(([value, text]) => el('label', {},
        el('input', { type: 'radio', name, value, checked: String(value) === String(selected) }),
        text))));
}

function selectField(name, label, choices, selected) {
  const select = el('select', { name },
    Object.entries(choices).map(([value, text]) => el('option', { value }, text)));
  select.value = selected;
  return el('div', { class: 'field' }, el('label', {}, label, select));
}

function flagImage(iso2, width, className) {
  const sizes = [20, 40, 80, 160, 320, 640];
  const size1 = sizes.find((s) => s >= width) || 640;
  const size2 = sizes.find((s) => s >= width * 2) || 640;
  return el('img', {
    class: className,
    src: `https://flagcdn.com/w${size1}/${iso2}.png`,
    srcset: `https://flagcdn.com/w${size2}/${iso2}.png 2x`,
    alt: className === 'flag-big' ? 'Vlajka' : '',
    loading: className === 'flag-big' ? 'eager' : 'lazy',
    crossorigin: 'anonymous',
    onerror: (e) => e.target.classList.add('flag-missing'),
  });
}

async function loadCountries() {
  const cached = getCachedCountries();
  if (cached && Date.now() - cached.fetchedAt < DATA_MAX_AGE) return { entry: cached, error: null };
  if (!navigator.onLine) return { entry: cached, error: 'Jsi offline.' };
  try {
    const countries = await fetchCountries();
    if (countries.length < 100) throw new Error('Server vrátil neúplná data.');
    return { entry: saveCountries(countries), error: null };
  } catch (err) {
    return { entry: cached, error: err.message };
  }
}

async function renderQuiz() {
  if (game) {
    renderQuestion();
    return;
  }
  const token = renderToken;
  const body = el('div', {});
  const wall = el('div', { class: 'flag-wall', 'aria-hidden': 'true' });
  const figures = el('div', { class: 'hero-figures' });

  fill(body, stateBox('loading', 'Stahuji seznam zemí ze Světové banky…'));
  fill(view, el('div', { class: 'stack stack-lg' },
    el('section', { class: 'hero' },
      el('div', { class: 'stack' },
        el('h1', {}, 'Zeměpisný kvíz'),
        el('p', { class: 'hero-lead' }, 'Poznáš všechny vlajky světa? Vyber oblast a vyzkoušej se.'),
        figures),
      wall),
    body));

  const { entry, error } = await loadCountries();
  if (token !== renderToken) return;

  if (!entry) {
    fill(body, el('div', { class: 'stack' },
      stateBox('error', `Seznam zemí se nepodařilo stáhnout: ${error}`),
      el('button', { class: 'btn btn-ghost self-start', type: 'button', onclick: renderQuiz },
        icon('refresh-cw'), 'Zkusit znovu')));
    return;
  }

  const best = computeStats(getHistory()).best;
  fill(wall, shuffle(entry.countries).slice(0, 20).map((c) => flagImage(c.iso2, 80, 'wall-flag')));
  const figure = (value, label) => el('div', { class: 'hero-figure' }, el('strong', {}, value), el('span', {}, label));
  fill(figures,
    figure(String(entry.countries.length), 'vlajek'),
    figure(best ? `${percent(best.score, best.total)} %` : '–', 'tvůj rekord'));

  const saved = getSettings();
  const settings = {
    area: saved.area in AREAS ? saved.area : 'world',
    count: QUESTION_COUNTS.includes(saved.count) ? saved.count : 10,
  };

  const form = el('form', { class: 'stack' },
    selectField('area', 'Oblast', Object.fromEntries(Object.entries(AREAS).map(([k, a]) => [k, a.name])), settings.area),
    segmented('count', 'Počet otázek', Object.fromEntries(QUESTION_COUNTS.map((n) => [n, String(n)])), settings.count),
    el('button', { class: 'btn btn-block', type: 'submit' }, icon('play'), 'Začít kvíz'));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const chosen = { area: f.area.value, count: Number(f.count.value) };
    saveSettings(chosen);
    startGame(chosen, entry.countries);
  });

  fill(body, el('div', { class: 'grid' },
    el('section', { class: 'col-lg-7 sheet stack' }, el('h2', {}, 'Nastavení'), form),
    el('section', { class: 'col-lg-5 stack' },
      el('h2', {}, 'Jak to funguje'),
      el('ul', { class: 'surface-list' },
        el('li', {}, el('span', {}, 'Ukáže se vlajka a 4 možnosti')),
        el('li', {}, el('span', {}, 'Špatné možnosti jsou hlavně sousední země')),
        el('li', {}, el('span', {}, 'Výsledky se ukládají v prohlížeči'))),
      error && stateBox('info', `Seznam zemí se nepodařilo aktualizovat (${error}). Používám uloženou verzi.`),
      el('p', { class: 'stamp' }, icon('clock'), `Seznam zemí ze Světové banky, staženo ${formatStamp(entry.fetchedAt)}`))));
}

function startGame(settings, countries) {
  const questions = createQuestions(countries, settings);
  game = { settings, countries, questions, index: 0, answers: [] };
  renderQuestion();
}

function renderQuestion() {
  const q = game.questions[game.index];
  const total = game.questions.length;
  const score = game.answers.filter((a) => a.ok).length;
  const feedback = el('div', { class: 'stack results', 'aria-live': 'polite' });

  const buttons = q.options.map((option, i) => el('button', {
    class: 'option', type: 'button', onclick: () => answer(i),
  }, el('span', { class: 'option-key' }, 'ABCD'[i]), el('span', {}, option)));

  function answer(chosen) {
    const ok = chosen === q.answer;
    buttons.forEach((button, i) => {
      button.disabled = true;
      if (i === q.answer) button.classList.add('is-correct');
      else if (i === chosen) button.classList.add('is-wrong');
    });
    game.answers.push({
      iso2: q.country.iso2,
      correct: q.options[q.answer],
      chosen: q.options[chosen],
      ok,
    });
    const last = game.index === total - 1;
    const next = el('button', { class: 'btn btn-block', type: 'button', onclick: nextQuestion },
      last ? 'Zobrazit výsledek' : 'Další otázka', icon('arrow-right'));
    const verdict = ok ? stateBox('success', 'Správně!') : stateBox('error', `Špatně. Správná odpověď: ${q.country.name}`);
    fill(feedback, verdict, countryCard(q.country), next);
    verdict.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    next.focus({ preventScroll: true });
  }

  fill(view, el('div', { class: 'stack stack-lg' },
    el('div', { class: 'stack stack-sm' },
      el('div', { class: 'quiz-head' },
        el('span', {}, `Otázka ${game.index + 1} z ${total}`),
        el('span', {}, `Skóre ${score}`)),
      el('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Postup kvízem',
        'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': game.index },
      el('span', { style: `width: ${(game.index / total) * 100}%` }))),
    el('div', { class: 'grid' },
      el('section', { class: 'col-lg-7 stack' },
        el('h1', { class: 'question' }, 'Které zemi patří tahle vlajka?'),
        el('div', { class: 'question-flag' }, flagImage(q.country.iso2, 280, 'flag-big')),
        el('div', { class: 'options' }, buttons),
        el('p', { class: 'key-hint' }, 'Tip: odpovídej klávesami ', el('kbd', {}, 'A'), '–', el('kbd', {}, 'D'),
          ', další otázka ', el('kbd', {}, 'Enter'), '.'),
        el('button', { class: 'btn btn-ghost btn-small self-start', type: 'button', onclick: quitGame }, icon('x'), 'Ukončit kvíz')),
      el('section', { class: 'col-lg-5' }, feedback))));

  keyHandler = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    const index = key.length === 1 ? Math.max('abcd'.indexOf(key), '1234'.indexOf(key)) : -1;
    if (index >= 0 && !buttons[index].disabled) {
      e.preventDefault();
      buttons[index].click();
    }
  };

  const upcoming = game.questions[game.index + 1];
  if (upcoming) flagImage(upcoming.country.iso2, 280, 'flag-big');
}

function nextQuestion() {
  game.index += 1;
  if (game.index < game.questions.length) {
    window.scrollTo(0, 0);
    renderQuestion();
  } else {
    renderFinish();
  }
}

function quitGame() {
  if (game.answers.length > 0 && !confirm('Opravdu ukončit kvíz? Výsledek se neuloží.')) return;
  game = null;
  keyHandler = null;
  renderQuiz();
}

function countryCard(country) {
  return el('article', { class: 'panel country-head' },
    flagImage(country.iso2, 64, 'flag-medium'),
    el('div', {},
      el('h2', {}, country.name),
      country.nameEn !== country.name && el('p', { class: 'card-sub' }, country.nameEn),
      el('p', { class: 'card-sub' }, REGIONS[country.region])));
}

function renderFinish() {
  keyHandler = null;
  const previousBest = computeStats(getHistory()).best;
  const result = createResult(game.settings, game.answers);
  const saved = addResult(result);
  const { settings, countries } = game;
  game = null;

  const pct = percent(result.score, result.total);
  const isRecord = !previousBest || pct > percent(previousBest.score, previousBest.total);
  const verdict = pct === 100 ? 'Perfektní, všechno správně!'
    : pct >= 70 ? 'Výborně, vlajky znáš.'
      : pct >= 40 ? 'Slušné, ještě je co objevovat.'
        : 'Tohle chce ještě cestovat.';
  const mistakes = result.answers.filter((a) => !a.ok);

  fill(view, el('div', { class: 'stack stack-lg' },
    pageHeader('Hotovo', describeSettings(settings)),
    el('div', { class: 'grid' },
      el('section', { class: 'col-lg-5 stack' },
        el('div', { class: 'panel center stack' },
          el('div', { class: 'ring', style: `--p: ${pct}`, role: 'img', 'aria-label': `${pct} % správně` },
            el('div', { class: 'ring-inner' },
              el('div', {}, el('strong', {}, `${result.score} / ${result.total}`), el('span', {}, `${pct} %`)))),
          el('p', {}, verdict)),
        isRecord && result.score > 0 && stateBox('success', 'Nový osobní rekord!'),
        !saved && stateBox('error', 'Výsledek se nepodařilo uložit – úložiště prohlížeče je plné nebo zakázané.'),
        el('div', { class: 'stack stack-sm' },
          el('button', {
            class: 'btn btn-block', type: 'button',
            onclick: () => startGame(settings, countries),
          }, icon('rotate-ccw'), 'Hrát znovu'),
          el('a', { class: 'btn btn-ghost btn-block', href: '#/vysledky' }, icon('chart-column'), 'Všechny výsledky'))),
      el('section', { class: 'col-lg-7 stack' },
        el('h2', {}, 'Chyby'),
        mistakes.length === 0
          ? stateBox('empty', 'Žádná chyba.')
          : el('ul', { class: 'list' }, mistakes.map(mistakeCard))))));
}

function mistakeCard(answer) {
  return el('li', { class: 'card' },
    flagImage(answer.iso2, 48, 'flag-medium'),
    el('div', { class: 'card-main' },
      el('p', { class: 'card-title' }, answer.correct),
      el('p', { class: 'card-sub' }, `Tvoje odpověď: ${answer.chosen}`)));
}

const MISTAKES_SHOWN = 10;

function renderResults() {
  const history = getHistory();
  const header = pageHeader('Výsledky', 'Odehrané kvízy a statistiky. Ukládají se jen v tomto prohlížeči.');
  if (history.length === 0) {
    fill(view, el('div', { class: 'stack stack-lg' }, header,
      el('div', { class: 'stack' },
        stateBox('empty', 'Zatím tu nejsou žádné výsledky. Zahraj si první kvíz.'),
        el('a', { class: 'btn self-start', href: '#/' }, icon('play'), 'Hrát kvíz'))));
    return;
  }

  const stats = computeStats(history);
  const stat = (value, label) => el('div', { class: 'stat' },
    el('div', { class: 'stat-value' }, value), el('div', { class: 'stat-label' }, label));

  fill(view, el('div', { class: 'stack stack-lg' },
    header,
    el('div', { class: 'stats' },
      stat(String(stats.quizzes), 'kvízů'),
      stat(`${percent(stats.ok, stats.total)} %`, 'úspěšnost'),
      stat(`${percent(stats.best.score, stats.best.total)} %`, 'nejlepší')),
    el('div', { class: 'grid' },
      el('section', { class: 'col-lg-7 stack' },
        el('h2', {}, 'Odehrané kvízy'),
        el('ul', { class: 'list' }, history.map(resultCard)),
        el('button', { class: 'btn btn-ghost btn-small self-start', type: 'button', onclick: onClear }, icon('trash-2'), 'Smazat historii')),
      el('section', { class: 'col-lg-5 stack' },
        el('h2', {}, 'Chyby k zopakování'),
        stats.mistakes.length === 0
          ? stateBox('empty', 'Zatím žádné chyby.')
          : el('ul', { class: 'list' }, stats.mistakes.slice(0, MISTAKES_SHOWN).map(mistakeCard))))));
}

function resultCard(result) {
  const pct = percent(result.score, result.total);
  const tagClass = pct >= 70 ? 'tag-win' : pct >= 40 ? 'tag-ujde' : 'tag-loss';
  return el('li', { class: 'card' },
    el('div', { class: 'card-main' },
      el('p', { class: 'card-title' }, describeSettings(result.settings)),
      el('p', { class: 'card-sub' }, formatStamp(result.playedAt))),
    el('div', { class: 'card-side' },
      el('span', { class: `tag ${tagClass}` }, `${result.score} / ${result.total}`)));
}

function onClear() {
  if (!confirm('Smazat všechny uložené výsledky?')) return;
  clearHistory();
  renderResults();
}

const routes = {
  '#/': { tab: 'quiz', render: renderQuiz },
  '#/vysledky': { tab: 'results', render: renderResults },
};

function router() {
  const route = routes[location.hash || '#/'];
  if (!route) {
    location.hash = '#/';
    return;
  }
  renderToken += 1;
  keyHandler = null;
  document.querySelectorAll('.tabbar a').forEach((a) => {
    if (a.dataset.tab === route.tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  route.render();
}

function updateNetStatus() {
  document.getElementById('net-status').hidden = navigator.onLine;
}

window.addEventListener('hashchange', router);
document.addEventListener('keydown', (e) => keyHandler?.(e));
window.addEventListener('online', updateNetStatus);
window.addEventListener('offline', updateNetStatus);

updateNetStatus();
router();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
    .catch((err) => console.warn('Service worker se nepodařilo zaregistrovat:', err));
}
