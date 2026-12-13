// Post-level job filter.
//
// One deterministic rule set for mixed channels: the same post text and links
// always produce the same verdict. The module never changes the post text; it
// only explains why a post looks like a vacancy or does not.
//
// A post is a job when the score reaches JOB_RULES.threshold AND at least one
// strong signal matched. Salary, requirements or a link alone are not enough:
// false positives are worse than misses in a mixed feed.

const wholeWord = (body) =>
  new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${body})(?=$|[^\\p{L}\\p{N}])`, 'iu');

const STORY_WORD = wholeWord('истори[яи]|отзыв|поделил[а-яё]*|рассказал[а-яё]*|наняли|нанял');

const SIGNALS = [
  {
    id: 'vacancy_word',
    weight: 3,
    strong: true,
    test: (text) => /ваканси/iu.test(text),
  },
  {
    id: 'hiring',
    weight: 3,
    strong: true,
    test: (text) =>
      wholeWord(
        'ищем|ищу|ищет|ищут|ищется|требуется|требуются|найм|hiring|looking\\s+for|we\\s+are\\s+hiring|vacancy|job\\s+opening|приглашаем|нужен|нужна|нужны',
      ).test(text),
  },
  {
    id: 'role_line',
    weight: 2,
    strong: true,
    test: (text) => {
      const first = text.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
      if (
        !first ||
        first.length > 200 ||
        /^(?:как|почему|зачем|что|новост|исследован)/iu.test(first) ||
        /празднуем|поздравляем|опрос|фестивал|день\s+открытых/iu.test(first)
      ) {
        return false;
      }
      const role =
        /инженер|разработчик|программист|менеджер|дизайнер|аналитик|художник|рекрутер|маркетолог|продюсер|архитектор|тестировщик|специалист|директор|руководитель|администратор|консультант|редактор|аниматор|геймдизайнер|developer|engineer|designer|manager|artist|analyst|recruiter|producer|architect|specialist|administrator/iu.exec(
          first,
        );
      return Boolean(role && role.index <= 30);
    },
  },
  {
    id: 'apply',
    weight: 2,
    strong: true,
    test: (text) =>
      /отклик|отправить\s+резюме|присылайте\s+резюме|присылай\s+резюме|резюме\s+на\s+(?:вакансию|почту|email)|send\s+your\s+cv|форма\s+отклика|пиши(?:те)?\s+(?:в|на|сюда|мне)|напишите\s+нам|оставьте\s+заявку/iu.test(
        text,
      ),
  },
  {
    id: 'apply_link',
    weight: 2,
    strong: true,
    test: (text, links) =>
      links.some((link) =>
        /(?:hh\.ru\/vacancy|career\.habr\.com\/vacancies|h\.careers|careerspace\.app\/job|greenhouse\.io|lever\.co|workable\.com|smartrecruiters|recruitee|teamtailor|forms\.gle|docs\.google\.com\/forms|\/job\/|\/vacanc(?:y|ies)\/)/iu.test(
          link,
        ),
      ),
  },
  {
    id: 'salary',
    weight: 2,
    strong: false,
    test: (text) =>
      /(?:₽|руб\.?|рублей|\$|€|usd|eur|зарплат|з\/п|(?:^|[^\p{L}\p{N}])зп(?:$|[^\p{L}\p{N}])|оклад|salary|вилк|оплат|ставк)/iu.test(
        text,
      ),
  },
  {
    id: 'requirements',
    weight: 2,
    strong: false,
    test: (text) =>
      /требовани|обязанност|условия\s+работы|что\s+делать|что\s+нужно|от\s+вас|мы\s+предлагаем|стек|технологи|requirements|responsibilities|qualifications|опыт\s+работы|опыт\s+от/iu.test(
        text,
      ),
  },
  {
    id: 'job_hashtag',
    weight: 2,
    strong: true,
    test: (text) => /#(?:ваканси|job|jobs|hiring|работа|vacancy|remotejob)/iu.test(text),
  },
  {
    id: 'title_label',
    weight: 2,
    strong: true,
    test: (text) => /(?:^|\n)\s*(?:вакансия|должность|позиция|role|position)\s*:/iu.test(text),
  },
  {
    id: 'digest',
    weight: 2,
    strong: false,
    test: (text) =>
      /подборка\s+ваканси|дайджест\s+ваканси|вакансии\s+(?:в|для|на)\s|лучшее\s+за\s+неделю|свежие\s+вакансии|работа\s+для/iu.test(
        text,
      ),
  },
  {
    id: 'format',
    weight: 1,
    strong: false,
    test: (text) =>
      /удал[её]нк|удал[её]нн|офис|гибрид|полная\s+занятость|full-time|part-time|remote|формат\s+работы|занятость/iu.test(
        text,
      ),
  },
  {
    id: 'company',
    weight: 1,
    strong: false,
    test: (text, links, hints) =>
      Boolean(hints?.company) || /(?:^|\n)\s*компания\s*:/iu.test(text),
  },
  {
    id: 'contacts',
    weight: 1,
    strong: false,
    test: (text, links, hints) =>
      Boolean(hints?.contacts) ||
      /(?:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|(?<![\w.])@[A-Za-z][A-Za-z0-9_]{4,31}|\+\d[\d\s()-]{8,}\d)/u.test(
        text,
      ),
  },
  {
    id: 'service_ad',
    weight: -4,
    strong: false,
    test: (text) =>
      /карьерн[а-яё]*\s+поддержк|подбер[а-яё]*\s+(?:ваканси|роли|работу)|подбира[а-яё]*\s+ваканси|откликнемся\s+за\s+вас|возьм[а-яё]*\s+поиск|бер[а-яё]*\s+поиск|поиск\s+возьм[а-яё]*|найд[а-яё]*\s+работу\s+за\s+вас|поиск\s+за\s+вас/iu.test(
        text,
      ),
  },
  {
    id: 'candidate_resume',
    weight: -6,
    strong: false,
    test: (text) =>
      /ищу\s+(?:(?:нов|интересн|постоянн|удал[её]нн|классн|хорош|люб|крут)[а-яё]*\s+)*(?:работу|компанию|команду|проекты?|вакансию|позицию|роль)|в\s+поисках\s+(?:работы|проекта)|открыт[а]?\s+к\s+(?:предложениям|сотрудничеству)|рассматриваю\s+предложения|(?:^|\n)\s*откликаюсь\b|(?:^|\n)\s*резюме\s*:/iu.test(
        text,
      ),
  },
  {
    id: 'case_study',
    weight: -5,
    strong: false,
    test: (text) =>
      /(?:она|он|я|они)\s+(?:работал|работала|работали|хотел|хотела|хотели|откликал|откликалась|откликались|искал|искала|искали|получал|получала|получали|принял|приняла|прошёл|прошла)/iu.test(
        text,
      ) || STORY_WORD.test(text),
  },
  {
    id: 'news',
    weight: -2,
    strong: false,
    test: (text) =>
      /новост|исследован|опрос|статистик|рейтинг|прогноз|обзор|мнени|колонк|интервью|рынок\s+труда|зарплаты\s+выросли|выяснил|сообщил|(?:^|[^\p{L}])пишет(?:$|[^\p{L}])|по\s+данным|ВЦИОМ|Росстат/iu.test(
        text,
      ),
  },
  {
    id: 'policy_news',
    weight: -3,
    strong: false,
    test: (text) =>
      /правительств|госуслуг|законопроект|минтруд|депутат|электронн[а-яё]*\s+труд|трудов(?:ая|ой)\s+книжк|рынок\s+труда/iu.test(
        text,
      ),
  },
  {
    id: 'article',
    weight: -2,
    strong: false,
    test: (text) =>
      /лайфхак|гайд|инструкц|совет|разбираем|объясняем|(?:^|\n)\s*(?:как|почему|зачем|стоит\s+ли)\s(?!откликнуться|отправить|прислать|связаться|попасть|работать|подать|начать)/imu.test(
        text,
      ),
  },
  {
    id: 'education',
    weight: -2,
    strong: false,
    test: (text) => /курс|школ|вебинар|лекц|сертификат|практикум|интенсив/iu.test(text),
  },
  {
    id: 'community',
    weight: -2,
    strong: false,
    test: (text) =>
      wholeWord('розыгрыш|конкурс|голосован|опрос|подписывайтесь|вступите|репост|фестивал').test(text),
  },
];

const WEIGHTS = Object.fromEntries(SIGNALS.map((signal) => [signal.id, signal.weight]));
const SOFTENED = Object.freeze(['service_ad', 'case_study', 'article', 'news', 'policy_news', 'community']);
const VETOES = Object.freeze(['candidate_resume', 'policy_news']);
const CONDITIONAL_VETOES = Object.freeze(['case_study', 'service_ad']);

export const JOB_RULES = Object.freeze({
  version: 2,
  threshold: 5,
  strong: Object.freeze(SIGNALS.filter((signal) => signal.strong).map((signal) => signal.id)),
  weights: Object.freeze(WEIGHTS),
  // A concrete vacancy can carry a service ad in its footer. When the post has
  // hiring + salary + format and an apply path, the ad/story/news penalties are
  // softened so the vacancy itself still wins.
  contextual: Object.freeze({
    jobContext: 'concrete vacancy + hiring + salary + format',
    concreteVacancy: 'apply_link | job_hashtag | (title_label + salary + requirements)',
    softened: SOFTENED,
    softenedWeight: -1,
    vetoes: VETOES,
    conditionalVetoes: CONDITIONAL_VETOES,
    conditionalVeto: 'case_study / service_ad unless the post is a concrete vacancy',
  }),
});

export function classifyPost(post = {}) {
  const text = String(post.text ?? '');
  const links = Array.isArray(post.links) ? post.links : [];
  const hints = post.hints ?? {};
  const matched = SIGNALS.filter((signal) => signal.test(text, links, hints));
  const ids = new Set(matched.map((signal) => signal.id));
  // A concrete vacancy has a real apply path or a vacancy title with the body
  // to back it up. A service ad may borrow the words, but it does not get the
  // softening without one of these.
  const concreteVacancy =
    ids.has('apply_link') ||
    ids.has('job_hashtag') ||
    (ids.has('title_label') && ids.has('salary') && ids.has('requirements'));
  const jobContext =
    concreteVacancy &&
    ids.has('hiring') &&
    ids.has('salary') &&
    ids.has('format');
  const weightOf = (signal) =>
    jobContext && SOFTENED.includes(signal.id) ? -1 : signal.weight;
  const score = matched.reduce((sum, signal) => sum + weightOf(signal), 0);
  const strong = matched.some((signal) => signal.strong);
  const veto =
    VETOES.some((id) => ids.has(id)) ||
    (CONDITIONAL_VETOES.some((id) => ids.has(id)) && !concreteVacancy);
  const signals = matched
    .slice()
    .sort((a, b) => weightOf(b) - weightOf(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((signal) => signal.id);
  return { isJob: !veto && score >= JOB_RULES.threshold && strong, score, signals };
}

export function jobCounts(posts = []) {
  let jobs = 0;
  for (const post of posts) {
    if (post?.job?.isJob) jobs++;
  }
  return { jobs, other: posts.length - jobs };
}
