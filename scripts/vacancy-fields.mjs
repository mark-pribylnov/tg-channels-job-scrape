// Deterministic field rules for turning a post into a vacancy table row.
//
// Pure functions only: same post text in, same fields out. Nothing here reads the
// clock, the network or the filesystem.

export const ROLE_ORDER = Object.freeze([
  'backend',
  'frontend',
  'mobile',
  'qa',
  'data-ai',
  'business-analysis',
  'devops',
  'security',
  'design',
  'product',
  'project',
  'leadership',
  'hr',
  'marketing',
  'content',
  'gamedev',
  'web3',
  'other',
]);

export const ROLE_LABELS = Object.freeze({
  backend: 'Бэкенд',
  frontend: 'Фронтенд / Frontend',
  mobile: 'Мобильная разработка',
  qa: 'QA',
  'data-ai': 'Data / AI',
  'business-analysis': 'Аналитика',
  devops: 'DevOps',
  security: 'Безопасность',
  design: 'Дизайн',
  product: 'Продукт',
  project: 'Проект',
  leadership: 'Руководство',
  hr: 'HR',
  marketing: 'Маркетинг',
  content: 'Контент',
  gamedev: 'GameDev',
  web3: 'Web3',
  other: 'Другое',
});

// Explicit frontend mention, not just a framework: used both in the role rule
// and as a priority check across the title and first lines.
const FRONTEND_WORD =
  /front(?:end|[\s\-_–—‑]+end)|фронт(?:[еэ]нд|[\s\-_–—‑]+[еэ]нд)/iu;

const ROLE_RULES = [
  [
    'qa',
    /\bqa\b|\bтестировщик|тестирован|\bавтотест|автоматизаци[яи]\s+тестирован|\bsdet\b|\baqa\b|quality\s+assurance/iu,
  ],
  [
    'data-ai',
    /data\s+scien|\bml\b|machine\s+learning|машинн[а-яё]*\s+обучен|искусственн[а-яё]*\s+интеллект|\bai\b|\bllm\b|аналитик\s+данных|дата-?инженер|data\s+engineer|bi-?аналитик|аналитик\s+bi|продуктовый\s+аналитик/iu,
  ],
  [
    'security',
    /безопасност|\bsecurity\b|пентест|\bpentest\b|\bsoc\b|appsec|кибербез/iu,
  ],
  [
    'devops',
    /\bdevops\b|\bsre\b|системн[а-яё]*\s+администратор|sysadmin|kubernetes|\bk8s\b|инфраструктур/iu,
  ],
  ['gamedev', /gamedev|game\s+dev|unity|unreal|геймдизайн|игров[а-яё]*\s+разработ/iu],
  ['web3', /web3|blockchain|блокчейн|смарт-контракт|solidity|crypto/iu],
  ['mobile', /android|\bios\b|flutter|kotlin|swift|мобильн[а-яё]*\s+разработ/iu],
  [
    'frontend',
    /front(?:end|[\s\-_–—‑]+end)|фронт(?:[еэ]нд|[\s\-_–—‑]+[еэ]нд)|верстальщик|\breact\b|\bvue\b|angular|next\.js/iu,
  ],
  [
    'backend',
    /backend|back-end|бэкенд|бекенд|серверн[а-яё]*\s+разработ|python|\bphp\b|golang|\bjava\b|ruby|node\.?js|laravel|django|fastapi|\bspring\b/iu,
  ],
  ['design', /дизайнер|\bdesign|\bux\b|\bui\b|\b3d\b|иллюстратор/iu],
  ['hr', /\bhr\b|рекрутер|recruiter|подбор\s+персонал|кадров[а-яё]*/iu],
  ['marketing', /маркетолог|marketing|\bseo\b|\bsmm\b|таргетолог|\bppc\b|performance/iu],
  ['content', /копирайтер|редактор|контент|copywriter|technical\s+writer|технический\s+писатель/iu],
  ['project', /проектн[а-яё]*\s+менедж|project\s+manager|delivery|скрам|scrum|координатор\s+проект/iu],
  ['product', /продакт|product\s+manager|продуктов[а-яё]*\s+менедж/iu],
  [
    'leadership',
    /tech\s+lead|team\s+lead|технический\s+директор|\bcto\b|архитектор|architect|\bhead\b|руководитель/iu,
  ],
  ['business-analysis', /аналитик|\banalyst\b|analytics/iu],
];

export function extractRole(title, text = '') {
  const haystacks = [String(title ?? ''), String(text ?? '').split('\n').slice(0, 10).join('\n')];
  if (haystacks.some((haystack) => FRONTEND_WORD.test(haystack))) return 'frontend';
  for (const haystack of haystacks) {
    for (const [slug, re] of ROLE_RULES) {
      if (re.test(haystack)) return slug;
    }
  }
  const generic = haystacks[0] || haystacks[1];
  if (/разработчик|программист|developer|engineer|fullstack|full-stack|фуллстек/iu.test(generic)) {
    return 'backend';
  }
  return 'other';
}

export function extractGrade(title) {
  const text = String(title ?? '');
  const grades = [];
  if (
    /(?<![a-z])junior(?![a-z])|(?<![а-яё])джун(?:иор)?(?![а-яё])|(?<![а-яё])стаж[её]р(?![а-яё])|(?<![a-z])intern(?![a-z])/iu.test(
      text,
    )
  ) {
    grades.push('junior');
  }
  const middle = text.match(/(?<![a-z])middle(\+)?(?![a-z])|(?<![а-яё])мидл(?![а-яё])/iu);
  if (middle) grades.push(middle[1] ? 'middle+' : 'middle');
  const senior = text.match(
    /(?<![a-z])senior(\+)?(?![a-z])|(?<![а-яё])(?:сеньор|старший|ведущий)(?![а-яё])/iu,
  );
  if (senior) grades.push(senior[1] ? 'senior+' : 'senior');
  if (
    /(?<![a-z])(?:lead|head)(?![a-z])|(?<![а-яё])(?:лид|руководитель|главный)(?![а-яё])/iu.test(
      text,
    )
  ) {
    grades.push('lead');
  }
  return grades.join('/');
}

export function extractExperience(text) {
  const body = String(text ?? '');
  if (
    /опыт(?:\s+работы)?\s*(?:[:—-]\s*)?(?:не\s+важен|не\s+требуется|не\s+обязателен|не\s+имеет\s+значения)/iu.test(
      body,
    ) ||
    /без\s+опыта/iu.test(body)
  ) {
    return 'не важен';
  }
  for (const line of body.split('\n')) {
    if (!/опыт/iu.test(line)) continue;
    const m = line.match(
      /(?:от\s+|не\s+менее\s+|более\s+|минимум\s+)?\d+(?:[.,]\d+)?\s*\+?\s*(?:год(?:а|ов)?|лет)(?![а-яё])/iu,
    );
    if (m) {
      return m[0]
        .replace(/\s+/g, ' ')
        .replace(/[.;,\s]+$/u, '')
        .trim()
        .toLowerCase();
    }
  }
  return '—';
}

export function extractFormats(text) {
  const body = String(text ?? '');
  const formats = [];
  if (/удал[её]н|(?<![a-z])remote(?![a-z])|из\s+дома/iu.test(body)) formats.push('удалёнка');
  if (/гибрид|hybrid/iu.test(body)) formats.push('гибрид');
  if (/офис|office/iu.test(body)) formats.push('офис');
  return formats.join(', ');
}

export const FORMAT_LABELS = Object.freeze({
  'удалёнка': 'Удалённо',
  'гибрид': 'Гибрид',
  'офис': 'Офис',
});

const FORMAT_ORDER = ['удалёнка', 'гибрид', 'офис'];

export function formatLabel(format) {
  return String(format ?? '')
    .split(',')
    .map((slug) => slug.trim())
    .filter(Boolean)
    .map((slug) => FORMAT_LABELS[slug] ?? slug)
    .join(', ');
}

// «Можно удалённо» means remote is allowed, not required: the office stays an
// option, so the vacancy counts as hybrid (the user's call for this column).
const REMOTE_ALLOWED =
  /(?:можно|допустим[а-яё]*|возможн[а-яё]*)\s+(?:работать\s+)?удал[её]н|удал[её]н[а-яё]*\s+(?:можно|допустим[а-яё]*|возможн[а-яё]*)/iu;

// Format for the «Формат» column: same closed vocabulary as extractFormats,
// except that «можно удалённо» becomes «гибрид».
export function extractLocationFormats(text) {
  const body = String(text ?? '');
  const parts = extractFormats(body)
    .split(', ')
    .filter(Boolean)
    .map((slug) => (REMOTE_ALLOWED.test(body) && slug === 'удалёнка' ? 'гибрид' : slug));
  return FORMAT_ORDER.filter((slug) => parts.includes(slug)).join(', ');
}

// ---- location: cities and countries ----
// The post gives a free-form location phrase («удалённый по РФ», «гибрид,
// Москва 📍»). These dictionaries turn it into a closed list of cities and
// countries so the table filter has one value per place. Nothing is guessed: a
// place appears only when the post names it, directly or through a city name.
// Text is lowercased and ё is folded to е before matching.

const placeRe = (source) => new RegExp(`(?<![a-zа-я])(?:${source})(?![a-zа-я])`, 'u');

const CITY_RULES = [
  { city: 'Москва', country: 'Россия', re: placeRe('москв(?:а|е|у|ы|ой)?') },
  { city: 'Санкт-Петербург', country: 'Россия', re: placeRe('санкт[-\\s]?петербург[а-я]*|спб|питер(?:а|е)?') },
  { city: 'Казань', country: 'Россия', re: placeRe('казан(?:ь|и|ью)?') },
  { city: 'Рязань', country: 'Россия', re: placeRe('рязан(?:ь|и|ью)?') },
  { city: 'Екатеринбург', country: 'Россия', re: placeRe('екатеринбург[а-я]*') },
  { city: 'Тула', country: 'Россия', re: placeRe('тул(?:а|е|у|ы)?') },
  { city: 'Тюмень', country: 'Россия', re: placeRe('тюмен(?:ь|и)?') },
  { city: 'Новосибирск', country: 'Россия', re: placeRe('новосибирск[а-я]*') },
  { city: 'Нижний Новгород', country: 'Россия', re: placeRe('нижн[а-я]+\\s+новгород[а-я]*') },
  { city: 'Самара', country: 'Россия', re: placeRe('самар(?:а|е|у|ы)?') },
  { city: 'Краснодар', country: 'Россия', re: placeRe('краснодар[а-я]*') },
  { city: 'Воронеж', country: 'Россия', re: placeRe('воронеж[а-я]*') },
  { city: 'Ростов-на-Дону', country: 'Россия', re: placeRe('ростов[-\s]на[-\s]дону|ростов(?:а|е)?') },
  { city: 'Уфа', country: 'Россия', re: placeRe('уф(?:а|е|у|ы)') },
  { city: 'Пермь', country: 'Россия', re: placeRe('перм(?:ь|и)?') },
  { city: 'Челябинск', country: 'Россия', re: placeRe('челябинск[а-я]*') },
  { city: 'Омск', country: 'Россия', re: placeRe('омск[а-я]*') },
  { city: 'Красноярск', country: 'Россия', re: placeRe('красноярск[а-я]*') },
  { city: 'Владивосток', country: 'Россия', re: placeRe('владивосток[а-я]*') },
  { city: 'Сочи', country: 'Россия', re: placeRe('сочи') },
  { city: 'Калининград', country: 'Россия', re: placeRe('калининград[а-я]*') },
  { city: 'Ярославль', country: 'Россия', re: placeRe('ярославл(?:ь|е|я)?') },
  { city: 'Саратов', country: 'Россия', re: placeRe('саратов[а-я]*') },
  { city: 'Иркутск', country: 'Россия', re: placeRe('иркутск[а-я]*') },
  { city: 'Томск', country: 'Россия', re: placeRe('томск[а-я]*') },
  { city: 'Хабаровск', country: 'Россия', re: placeRe('хабаровск[а-я]*') },
  { city: 'Мурманск', country: 'Россия', re: placeRe('мурманск[а-я]*') },
  { city: 'Сургут', country: 'Россия', re: placeRe('сургут[а-я]*') },
  { city: 'Тольятти', country: 'Россия', re: placeRe('тольятти') },
  { city: 'Кемерово', country: 'Россия', re: placeRe('кемерово') },
  { city: 'Владимир', country: 'Россия', re: placeRe('владимир[а-я]*') },
  { city: 'Минск', country: 'Беларусь', re: placeRe('минск[а-я]*') },
  { city: 'Гомель', country: 'Беларусь', re: placeRe('гомел(?:ь|е|я)?') },
  { city: 'Брест', country: 'Беларусь', re: placeRe('брест[а-я]*') },
  { city: 'Гродно', country: 'Беларусь', re: placeRe('гродно') },
  { city: 'Витебск', country: 'Беларусь', re: placeRe('витебск[а-я]*') },
  { city: 'Могилёв', country: 'Беларусь', re: placeRe('могилев[а-я]*') },
  { city: 'Алматы', country: 'Казахстан', re: placeRe('алматы|алма[-\s]ата') },
  { city: 'Астана', country: 'Казахстан', re: placeRe('астан(?:а|е|у|ы)?') },
  { city: 'Ереван', country: 'Армения', re: placeRe('ереван[а-я]*') },
  { city: 'Дубай', country: 'ОАЭ', re: placeRe('дуба(?:й|е|я|и)?') },
  { city: 'Абу-Даби', country: 'ОАЭ', re: placeRe('абу[-\s]даби') },
  { city: 'Бильбао', country: 'Испания', re: placeRe('бильбао') },
  { city: 'Мадрид', country: 'Испания', re: placeRe('мадрид[а-я]*') },
  { city: 'Барселона', country: 'Испания', re: placeRe('барселон[а-я]*') },
  { city: 'Валенсия', country: 'Испания', re: placeRe('валенси[а-я]*') },
  { city: 'Лимасол', country: 'Кипр', re: placeRe('лимас+ол[а-я]*') },
  { city: 'Пафос', country: 'Кипр', re: placeRe('пафос[а-я]*') },
  { city: 'Никосия', country: 'Кипр', re: placeRe('никоси[а-я]*') },
  { city: 'Ларнака', country: 'Кипр', re: placeRe('ларнак[а-я]*') },
  { city: 'Подгорица', country: 'Черногория', re: placeRe('подгориц[а-я]*') },
  { city: 'Будва', country: 'Черногория', re: placeRe('будв[а-я]*') },
  { city: 'Батуми', country: 'Грузия', re: placeRe('батуми') },
  { city: 'Тбилиси', country: 'Грузия', re: placeRe('тбилиси') },
  { city: 'Краков', country: 'Польша', re: placeRe('краков[а-я]*') },
  { city: 'Варшава', country: 'Польша', re: placeRe('варшав[а-я]*') },
  { city: 'Вроцлав', country: 'Польша', re: placeRe('вроцлав[а-я]*') },
  { city: 'Гданьск', country: 'Польша', re: placeRe('гданьск[а-я]*') },
  { city: 'Белград', country: 'Сербия', re: placeRe('белград[а-я]*') },
  { city: 'Нови-Сад', country: 'Сербия', re: placeRe('нови[-\s]сад[а-я]*') },
  { city: 'Стамбул', country: 'Турция', re: placeRe('стамбул[а-я]*') },
  { city: 'Анталья', country: 'Турция', re: placeRe('антали[а-я]*|анталья') },
  { city: 'Аланья', country: 'Турция', re: placeRe('алан(?:и|ь)[а-я]*') },
  { city: 'Бангкок', country: 'Таиланд', re: placeRe('бангкок[а-я]*') },
  { city: 'Пхукет', country: 'Таиланд', re: placeRe('пхукет[а-я]*') },
  { city: 'Паттайя', country: 'Таиланд', re: placeRe('паттай[а-я]*') },
];

const COUNTRY_RULES = [
  { country: 'Россия', re: placeRe('росси[а-я]*|рф|ru|russian\\s+federation') },
  { country: 'Беларусь', re: placeRe('беларус[а-я]*|белорус[а-я]*|рб') },
  { country: 'Казахстан', re: placeRe('казахстан[а-я]*|kz') },
  { country: 'Армения', re: placeRe('армени[а-я]*|armenia') },
  { country: 'Сербия', re: placeRe('серби[а-я]*|serbia') },
  { country: 'ОАЭ', re: placeRe('оаэ|эмират[а-я]*|uae') },
  { country: 'Испания', re: placeRe('испани[а-я]*|spain') },
  { country: 'Кипр', re: placeRe('кипр[а-я]*|cyprus') },
  { country: 'Польша', re: placeRe('польш[а-я]*|poland') },
  { country: 'Грузия', re: placeRe('грузи[а-я]*|georgia') },
  { country: 'Камбоджа', re: placeRe('камбодж[а-я]*|cambodia') },
  { country: 'Черногория', re: placeRe('черногори[а-я]*|montenegro') },
  { country: 'Турция', re: placeRe('турци[а-я]*|turkey') },
  { country: 'Таиланд', re: placeRe('таиланд[а-я]*|thailand') },
];

// A place after «кроме», «не» or «без» in the same clause is a restriction,
// not the vacancy's location: «удалённо (кроме РФ и РБ)» names no country.
const NEGATION_RE = /(?:^|[\s(])(?:кроме|не|без)(?=[\s(]|$)/u;

function isNegated(text, index) {
  const start = Math.max(
    text.lastIndexOf('(', index),
    text.lastIndexOf(',', index),
    text.lastIndexOf(';', index),
    text.lastIndexOf('.', index),
  );
  return NEGATION_RE.test(text.slice(start < 0 ? 0 : start + 1, index));
}

function placeMatches(location) {
  const text = String(location ?? '').toLowerCase().replace(/ё/g, 'е');
  const cityHits = [];
  const countryHits = [];
  if (!text.trim()) return { cities: [], countries: [] };
  for (const rule of CITY_RULES) {
    const m = rule.re.exec(text);
    if (!m || isNegated(text, m.index)) continue;
    cityHits.push({ index: m.index, name: rule.city });
    countryHits.push({ index: m.index, name: rule.country });
  }
  for (const rule of COUNTRY_RULES) {
    const m = rule.re.exec(text);
    if (!m || isNegated(text, m.index)) continue;
    countryHits.push({ index: m.index, name: rule.country });
  }
  const ordered = (hits) => {
    const names = [];
    for (const hit of hits.slice().sort((a, b) => a.index - b.index)) {
      if (!names.includes(hit.name)) names.push(hit.name);
    }
    return names;
  };
  return { cities: ordered(cityHits), countries: ordered(countryHits) };
}

export function extractCity(location) {
  return placeMatches(location).cities.join(', ');
}

export function extractCountry(location) {
  return placeMatches(location).countries.join(', ');
}

const NUMBER_RE = /\d[\d\s\u00a0.,]*\d|\d/g;

export function parseSalary(salary) {
  const text = String(salary ?? '');
  let currency = '';
  if (/₽|руб|(?<![\p{L}])р\.(?=\s|$)/iu.test(text)) currency = '₽';
  else if (/\$|usd/iu.test(text)) currency = '$';
  else if (/€|eur/iu.test(text)) currency = '€';

  const tokens = [];
  for (const match of text.matchAll(NUMBER_RE)) {
    let raw = match[0];
    const after = text.slice((match.index ?? 0) + raw.length);
    const multiplied = /^\s*(?:к|k|тыс)/iu.test(after);
    raw = raw.replace(/[\s\u00a0]/g, '').replace(/,/g, '');
    let value = Number(raw);
    if (!Number.isFinite(value)) continue;
    if (multiplied) value *= 1000;
    const before = text.slice(0, match.index ?? 0);
    tokens.push({ value, qualifier: /(?:от|from)\s*$/iu.test(before) ? 'from' : /(?:до|up\s+to)\s*$/iu.test(before) ? 'to' : '' });
  }

  let from = null;
  let to = null;
  if (tokens.length === 1) {
    if (tokens[0].qualifier === 'to') to = tokens[0].value;
    else from = tokens[0].value;
  } else if (tokens.length >= 2) {
    from = tokens[0].qualifier === 'to' ? null : tokens[0].value;
    to = tokens[tokens.length - 1].value;
    if (tokens.length === 2 && tokens[0].qualifier === 'to' && tokens[1].qualifier !== 'to') {
      from = tokens[1].value;
      to = tokens[0].value;
    }
  }
  return { from, to, currency };
}

const STACK = [
  ['Python', 'python'],
  ['JavaScript', 'javascript'],
  ['TypeScript', 'typescript'],
  ['Java', 'java'],
  ['Kotlin', 'kotlin'],
  ['Swift', 'swift'],
  ['Go', 'go'],
  ['Rust', 'rust'],
  ['PHP', 'php'],
  ['Ruby', 'ruby'],
  ['Scala', 'scala'],
  ['Dart', 'dart'],
  ['C++', 'c\\+\\+'],
  ['C#', 'c#'],
  ['SQL', 'sql'],
  ['PostgreSQL', 'postgresql|postgres'],
  ['MySQL', 'mysql'],
  ['MongoDB', 'mongodb'],
  ['Redis', 'redis'],
  ['Elasticsearch', 'elasticsearch'],
  ['ClickHouse', 'clickhouse'],
  ['Kafka', 'kafka'],
  ['RabbitMQ', 'rabbitmq'],
  ['Docker', 'docker'],
  ['Kubernetes', 'kubernetes'],
  ['Terraform', 'terraform'],
  ['Ansible', 'ansible'],
  ['AWS', 'aws'],
  ['GCP', 'gcp'],
  ['Azure', 'azure'],
  ['Linux', 'linux'],
  ['Git', 'git'],
  ['CI/CD', 'ci\\/cd'],
  ['REST', 'rest'],
  ['GraphQL', 'graphql'],
  ['gRPC', 'grpc'],
  ['React', 'react'],
  ['Vue', 'vue'],
  ['Angular', 'angular'],
  ['Next.js', 'next\\.js'],
  ['Node.js', 'node\\.js'],
  ['NestJS', 'nestjs'],
  ['Django', 'django'],
  ['FastAPI', 'fastapi'],
  ['Flask', 'flask'],
  ['Spring', 'spring'],
  ['Laravel', 'laravel'],
  ['Symfony', 'symfony'],
  ['.NET', '\\.net'],
  ['Android', 'android'],
  ['iOS', 'ios'],
  ['Flutter', 'flutter'],
  ['Prometheus', 'prometheus'],
  ['Grafana', 'grafana'],
  ['Jenkins', 'jenkins'],
  ['GitLab', 'gitlab'],
  ['Figma', 'figma'],
  ['Redux', 'redux'],
];

export function extractStack(text) {
  const body = String(text ?? '');
  const found = [];
  for (const [name, source] of STACK) {
    const re = new RegExp(`(?<![A-Za-z0-9])${source}(?![A-Za-z0-9+#])`, 'iu');
    if (re.test(body)) found.push(name);
  }
  return found;
}

const RESUME_PHRASES =
  /(?:^|\n)\s*\d*\s*[.)]?\s*ищу\s+(?:(?:нов|интересн|постоянн|удал[её]нн|классн|хорош|люб|крут)[а-яё]*\s+)*(?:работу|компанию|команду|проекты?|вакансию|позицию|роль)|в\s+поисках\s+(?:работы|проекта)|рассматриваю\s+(?:предложения|вакансии|офферы)|размеща[а-яё]*\s+(?:сво[её]\s+)?резюме|зарплатн[а-яё]*\s+ожидани|ожидания\s+по\s+(?:зп|зарплате|доходу)|открыт[а]?\s+к\s+(?:предложениям|сотрудничеству)|(?:^|\n)\s*(?:моё|мое)\s+резюме|(?:^|\n)\s*резюме\s*:\s*(?:по\s+запросу|в\s+профиле|во\s+вложении|ниже|в\s+личных|на\s+сайте|прикрепл)|#\s*(?:cv|резюме|resume|opentowork|open[_\s-]?to[_\s-]?work|ищу[_\s-]?работу|looking[_\s-]?for[_\s-]?work|jobsearch)(?![a-zа-яё0-9_])|(?:^|\n)[^\p{L}\p{N}\n]{0,4}резюме\s+(?!(?:присыл|отправ|направ|высыл|жд[её]м|указан|на\s|в\s))[А-ЯЁA-Za-z]/iu;

const HIRING_MARKER =
  /(?:^|\n)\s*(?:ищем|ищет|ищут|требуется|требуются|приглашаем|нанимаем)(?![а-яё])|#вакансия|вакансия\s*[:：]|(?<![a-z])hiring(?![a-z])/iu;

export function isResume(text) {
  const body = String(text ?? '');
  return RESUME_PHRASES.test(body) && !HIRING_MARKER.test(body);
}

const AD_MARKERS =
  /(?:^|\n)\s*(?:реклама|промо|партн[ёе]рск[а-яё]*\s+материал)(?![а-яё])|#реклама|промокод|пассивн[а-яё]*\s+доход|каждый\s+день\s+вам\s+приходит/iu;

// What an excluded post is: реклама, резюме, новость, статья, обучение,
// конкурс/опрос, история/отзыв or прочее. `signals` are the ids returned by
// classifyPost() in scripts/job-filter.mjs.
export function excludedKind(text, { resume = false, signals = [] } = {}) {
  if (resume) return 'резюме';
  const body = String(text ?? '');
  const has = (id) => Array.isArray(signals) && signals.includes(id);
  if (has('candidate_resume')) return 'резюме';
  if (has('service_ad') || AD_MARKERS.test(body)) return 'реклама';
  if (has('education')) return 'обучение';
  if (has('news') || has('policy_news')) return 'новость';
  if (has('article')) return 'статья';
  if (has('community')) return 'конкурс/опрос';
  if (has('case_study')) return 'история/отзыв';
  return 'прочее';
}
