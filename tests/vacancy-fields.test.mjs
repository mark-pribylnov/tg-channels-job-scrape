import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLE_ORDER,
  ROLE_LABELS,
  extractRole,
  extractGrade,
  extractExperience,
  extractFormats,
  extractLocationFormats,
  extractCity,
  extractCountry,
  formatLabel,
  parseSalary,
  extractStack,
  isResume,
  excludedKind,
} from '../scripts/vacancy-fields.mjs';

test('role comes from the title and falls back to text', () => {
  assert.equal(extractRole('Senior Python-разработчик', 'ищем...'), 'backend');
  assert.equal(extractRole('Middle+ Android-разработчик (SDK)', ''), 'mobile');
  assert.equal(extractRole('QA Automation Engineer (Python)', ''), 'qa');
  assert.equal(extractRole('Вакансия', 'Требуется фронтенд-разработчик на React'), 'frontend');
  assert.equal(extractRole('Официант', ''), 'other');
  assert.equal(extractRole('Вакансия Fullstack-разработчик', ''), 'backend');
  assert.equal(extractRole('Sales Manager', ''), 'other');
  assert.equal(ROLE_ORDER[0], 'backend');
  assert.equal(ROLE_ORDER[1], 'frontend');
  assert.equal(ROLE_LABELS.backend, 'Бэкенд');
  assert.equal(ROLE_LABELS.frontend, 'Фронтенд / Frontend');
});

test('an explicit frontend mention in the title or first lines wins over other roles', () => {
  assert.equal(extractRole('Vacancy: Frontend Developer in Web3 (Remote Work)', ''), 'frontend');
  assert.equal(
    extractRole('React Developer (Web3 / Interface)', '#вакансия #react #frontend #typescript'),
    'frontend',
  );
  assert.equal(
    extractRole(
      'Full stack developer в стартап (AI-Vibe coding)',
      'Full stack developer в стартап\nСтек: Full Stack Development, Frontend, Backend',
    ),
    'frontend',
  );
  assert.equal(
    extractRole(
      'Tech Lead',
      'Tech Lead\nОсновной стек: Front-end – React/Redux/TypeScript; Back-end - Python',
    ),
    'frontend',
  );
  assert.equal(
    extractRole(
      'Senior Python Backend / Fullstack Developer',
      'Senior Python Backend / Fullstack Developer\n90% backend, 10% frontend',
    ),
    'frontend',
  );
});

test('frontend spelling variants normalize to one role and label', () => {
  for (const title of [
    'Frontend-разработчик',
    'Front-end разработчик',
    'front-end developer',
    'Front end developer',
    'front_end developer',
    'Front–end developer',
    'Фронтенд-разработчик',
    'фронт-энд разработчик',
    'фронт энд разработчик',
    'фронтэнд разработчик',
    'FRONTEND DEVELOPER',
    'ФРОНТЕНД-РАЗРАБОТЧИК',
  ]) {
    const role = extractRole(title, '');
    assert.equal(role, 'frontend', title);
    assert.equal(ROLE_LABELS[role], 'Фронтенд / Frontend', title);
  }
});

test('grade is read from the title', () => {
  assert.equal(extractGrade('Senior Python-разработчик'), 'senior');
  assert.equal(extractGrade('Middle+ Android-разработчик'), 'middle+');
  assert.equal(extractGrade('Стажёр-аналитик'), 'junior');
  assert.equal(extractGrade('Tech Lead'), 'lead');
  assert.equal(extractGrade('Разработчик'), '');
});

test('experience: not important, explicit years, or dash', () => {
  assert.equal(extractExperience('Опыт работы не важен'), 'не важен');
  assert.equal(extractExperience('Можно без опыта'), 'не важен');
  assert.equal(extractExperience('Опыт: от 3 лет\nТребования'), 'от 3 лет');
  assert.equal(extractExperience('Опыт работы: более 5 лет'), 'более 5 лет');
  assert.equal(extractExperience('Требования: знание Python'), '—');
});

test('format and city', () => {
  assert.equal(extractFormats('Москва, гибрид'), 'гибрид');
  assert.equal(extractFormats('Удалённо или гибрид'), 'удалёнка, гибрид');
  assert.equal(extractFormats('Работа в офисе'), 'офис');
  assert.equal(extractFormats('Москва'), '');
  assert.equal(extractLocationFormats('можно удалённо'), 'гибрид');
  assert.equal(extractLocationFormats('удалённый/remote'), 'удалёнка');
  assert.equal(extractLocationFormats('удалённо или гибрид'), 'удалёнка, гибрид');
  assert.equal(extractLocationFormats('офис или гибрид'), 'гибрид, офис');
  assert.equal(formatLabel('удалёнка, гибрид'), 'Удалённо, Гибрид');
  assert.equal(formatLabel(''), '');
  assert.equal(extractCity('Москва, гибрид'), 'Москва');
  assert.equal(extractCity('Удалёнка'), '');
  assert.equal(extractCity('Россия, Санкт-Петербург'), 'Санкт-Петербург');
  assert.equal(extractCity('Москва / Санкт-Петербург'), 'Москва, Санкт-Петербург');
  assert.equal(extractCity('Гибрид/удалённо (Москва, МСК)'), 'Москва');
  assert.equal(extractCity('Удалённая работа (09:00–19:00 МСК)'), '', 'МСК is a timezone here');
  assert.equal(extractCity('Кипр, Лимассол'), 'Лимасол');
  assert.equal(extractCity('Нахожусь в Батуми (Грузия)'), 'Батуми');
});

test('country comes from the post wording or the city, never invented', () => {
  assert.equal(extractCountry('удалённый по РФ'), 'Россия');
  assert.equal(extractCountry('Только РФ'), 'Россия');
  assert.equal(extractCountry('Удалёнка (RU)'), 'Россия');
  assert.equal(extractCountry('Москва'), 'Россия');
  assert.equal(extractCountry('Москва, гибрид'), 'Россия');
  assert.equal(extractCountry('Россия, Москва'), 'Россия');
  assert.equal(extractCountry('Офис или Гибрид в Минске'), 'Беларусь');
  assert.equal(extractCountry('Офис в Камбодже, релокационный пакет'), 'Камбоджа');
  assert.equal(extractCountry('ОАЭ, Дубай'), 'ОАЭ');
  assert.equal(extractCountry('удалённо из любой точки мира'), '');
  assert.equal(extractCountry('Европа, удаленно'), '');
  assert.equal(extractCountry('удалённо (кроме РФ и РБ)'), '', '«кроме» is not a location');
  assert.equal(extractCountry('—'), '');
});

test('salary is parsed to numbers and currency', () => {
  assert.deepEqual(parseSalary('от 250 000 ₽'), { from: 250000, to: null, currency: '₽' });
  assert.deepEqual(parseSalary('150 000 – 200 000 ₽'), { from: 150000, to: 200000, currency: '₽' });
  assert.deepEqual(parseSalary('до 487 000 руб.'), { from: null, to: 487000, currency: '₽' });
  assert.deepEqual(parseSalary('$3000'), { from: 3000, to: null, currency: '$' });
  assert.deepEqual(parseSalary('200k'), { from: 200000, to: null, currency: '' });
  assert.deepEqual(parseSalary('не указана'), { from: null, to: null, currency: '' });
});

test('stack: canonical names, Go does not match Russian words', () => {
  assert.deepEqual(extractStack('Наш стек: Python, Django, PostgreSQL'), [
    'Python',
    'PostgreSQL',
    'Django',
  ]);
  assert.deepEqual(extractStack('Нужен Go-разработчик'), ['Go']);
  assert.deepEqual(extractStack('город Москва'), []);
});

test('resume posts are detected, vacancy posts mentioning a CV are not', () => {
  assert.equal(
    isResume(
      'Всем привет! Ищу позицию QA Engineer (Manual).\nОпыт работы: более 5 лет\n#CV #resume #opentowork',
    ),
    true,
  );
  assert.equal(isResume('Рассматриваю предложения, зарплатные ожидания 200 000 ₽'), true);
  assert.equal(
    isResume('📃 Резюме Senior Full Stack Developer от @smoglv, от 270 000 ₽, удаленно, фуллтайм'),
    true,
  );
  assert.equal(isResume('Резюме присылайте на hr@acme.ru'), false);
  assert.equal(
    isResume(
      'Вакансия: Python-разработчик\nРезюме присылайте на hr@acme.ru\nИщем в команду',
    ),
    false,
  );
  assert.equal(isResume('Ищем в команду разработчика'), false);
});

test('resume posts with job-search hashtags or salary expectations are detected', () => {
  assert.equal(
    isResume(
      '#ищуработу #fullstack #frontend #react #typescript\n' +
        'Позиция: Full-Stack Developer\n' +
        'Коммерческий опыт: 5 лет\n' +
        'Ожидания по ЗП: от $2300\n' +
        'Резюме: по запросу\n' +
        'Контакт: @sxdcx',
    ),
    true,
  );
  assert.equal(isResume('Ищу работу, #open_to_work, готов к удалёнке'), true);
  assert.equal(
    isResume('Frontend-разработчик\nИщем в команду\nРезюме: по запросу'),
    false,
    'a vacancy with a hiring marker stays a vacancy',
  );
});

test('excluded posts get a kind describing what they are', () => {
  assert.equal(excludedKind('', { resume: true }), 'резюме');
  assert.equal(excludedKind('Позиция: Full-Stack Developer', { signals: ['candidate_resume'] }), 'резюме');
  assert.equal(excludedKind('Ищем сотрудника! #вакансия', { signals: ['service_ad'] }), 'реклама');
  assert.equal(excludedKind('Новости рынка труда', { signals: ['news'] }), 'новость');
  assert.equal(excludedKind('Законопроект принят', { signals: ['policy_news'] }), 'новость');
  assert.equal(excludedKind('Как пройти собеседование', { signals: ['article'] }), 'статья');
  assert.equal(excludedKind('Курс по React', { signals: ['education'] }), 'обучение');
  assert.equal(excludedKind('Розыгрыш билетов', { signals: ['community'] }), 'конкурс/опрос');
  assert.equal(excludedKind('История поиска работы', { signals: ['case_study'] }), 'история/отзыв');
  assert.equal(excludedKind('Просто пост ни о чём', { signals: [] }), 'прочее');
  assert.equal(excludedKind('Каждый день вам приходит на карту 15 тысяч рублей'), 'реклама');
});
