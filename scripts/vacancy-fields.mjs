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

export function extractCity(location) {
  const first = String(location ?? '').split(',')[0].trim();
  if (!first) return '';
  if (/удал[её]н|гибрид|офис|remote|hybrid|не\s+указана|^[—–-]+$/iu.test(first)) return '';
  return first;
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
