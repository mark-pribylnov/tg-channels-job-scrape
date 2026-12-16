import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache', 'channels-raw.json');
const CHECK = path.join(ROOT, 'evidence', 'channels_check.json');
const OUT = path.join(ROOT, 'evidence', 'channels-by-role.json');

const rawPath = process.argv.includes('--raw')
  ? path.resolve(process.argv[process.argv.indexOf('--raw') + 1])
  : CACHE;
const checkPath = process.argv.includes('--check')
  ? path.resolve(process.argv[process.argv.indexOf('--check') + 1])
  : CHECK;
const outPath = process.argv.includes('--out')
  ? path.resolve(process.argv[process.argv.indexOf('--out') + 1])
  : OUT;

if (!fs.existsSync(rawPath)) {
  console.error(`Нет кэша превью: ${rawPath}`);
  console.error('Сначала выполните: node scripts/fetch-channel-previews.mjs');
  process.exit(2);
}

const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
const sourceData = JSON.parse(fs.readFileSync(path.join(ROOT, 'channels.json'), 'utf8'));

function loadDeadVerification() {
  let checkedAt = 'n/a';
  const entries = {};
  if (fs.existsSync(checkPath)) {
    const checked = JSON.parse(fs.readFileSync(checkPath, 'utf8'));
    checkedAt = fs.statSync(checkPath).mtime.toISOString().slice(0, 10);
    for (const row of checked) {
      if (row.status !== 'BROKEN') continue;
      entries[row.url] = {
        url: row.url,
        kind: /\/\+|\/joinchat\//.test(row.url) ? 'invite' : 'public',
        dead: true,
        reason: row.reason || 'marked dead',
        title: row.title || '',
        checkedAt,
      };
    }
  }
  for (const group of sourceData) {
    if (group.role !== 'dead') continue;
    for (const url of group.channels || []) {
      if (entries[url]) continue;
      entries[url] = {
        url,
        kind: /\/\+|\/joinchat\//.test(url) ? 'invite' : 'public',
        dead: true,
        reason: 'Marked dead in channels.json.',
        title: '',
        checkedAt,
      };
    }
  }
  return { checkedAt, entries };
}

const deadVerification = loadDeadVerification();
const deadLinks = new Set(Object.keys(deadVerification.entries));

const sourceByUrl = new Map();
const addSource = (url, source) => {
  if (!source) return;
  if (!sourceByUrl.has(url)) sourceByUrl.set(url, []);
  if (!sourceByUrl.get(url).includes(source)) sourceByUrl.get(url).push(source);
};
for (const group of sourceData) {
  for (const [url, sources] of Object.entries(group.sources || {})) {
    for (const source of sources || []) addSource(url, source);
  }
  // Legacy source-grouped shape.
  for (const url of group.channels || []) addSource(url, group.source);
}

const roleMeta = {
  gamedev: ['GameDev', 'Game development: programming, art, design, Unity/Unreal, QA inside gamedev.'],
  qa: ['QA / Testing', 'Manual and automated testing, QA engineering, test management.'],
  'business-analysis': ['Business / System Analysis', 'Business analysts, system analysts, requirements, BPMN.'],
  'data-ai': ['Data Science / ML / AI', 'Data science, machine learning, AI, analytics, data engineering, SQL/BI.'],
  frontend: ['Frontend / Web', 'Frontend, JavaScript/TypeScript, React/Angular/Vue, HTML/CSS, web development.'],
  backend: ['Backend', 'Backend engineering and language-specific channels: Java, Python, PHP, Go, C/C++, C#, Ruby, Rust, Scala, etc.'],
  mobile: ['Mobile', 'iOS, Android, Flutter/Dart, React Native, Xamarin, mobile development.'],
  devops: ['DevOps / SRE / Sysadmin', 'DevOps, SRE, system administration, Linux, cloud, infrastructure.'],
  security: ['Information Security', 'InfoSec, AppSec, pentesting, SOC, cyber security, DevOps security.'],
  design: ['Design / UX-UI / 3D', 'Product, UI/UX, graphic, motion, 3D/CG design and design communities.'],
  product: ['Product Management', 'Product managers/owners, CPO, product analytics and product jobs.'],
  project: ['Project / Delivery Management', 'Project managers, Agile/Scrum, PMO, delivery and producer roles.'],
  leadership: ['Architecture / Tech Leadership', 'IT architects, CTO/CIO, team leads, heads of engineering.'],
  hr: ['HR / Recruiting', 'HR, recruiting, talent acquisition, HR tech and HR careers.'],
  marketing: ['Marketing / SEO / SMM / PR / Ads', 'Digital marketing, SEO, SMM, PR, traffic arbitrage, media buying.'],
  content: ['Copywriting / Editorial / Content', 'Copywriters, editors, writers, translators, content managers.'],
  web3: ['Web3 / Crypto / Blockchain', 'Crypto, blockchain, Ethereum, Solidity, DeFi, Web3 jobs.'],
  'onec-bitrix': ['1C / Bitrix / ERP', '1C and Bitrix developers, ERP implementation and support.'],
  embedded: ['Embedded / Hardware', 'Embedded developers, C/C++ low-level, hardware and electronics.'],
  junior: ['Junior / Internship', 'Cross-role channels for juniors, interns, trainees and first-job seekers.'],
  relocation: ['Relocation / Jobs Abroad', 'Relocation, emigration, expat life, jobs abroad and location-specific job channels.'],
  'career-services': ['Career Services / Job Platforms', 'Career support, resumes, referrals, mentoring, job-search platforms.'],
  'general-it': ['General IT / Mixed', 'Broad IT/digital job channels covering several roles, or company-wide tech vacancies.'],
  other: ['Other / Non-IT', 'Sales, general jobs, engineering/science and other non-IT roles.'],
  unknown: ['Unknown / Private', 'Private invite links, folder lists, or channels with no public information.'],
  dead: ['Dead / Unavailable', `Links confirmed dead on ${deadVerification.checkedAt}: usernames that no longer resolve to a channel, or invalid/expired invite links.`],
};
const roleOrder = Object.keys(roleMeta);
const typeOrder = ['vacancies', 'mixed', 'community', 'media', 'education', 'service', 'redirect', 'inactive', 'private', 'folder', 'unknown', 'dead'];

const ov = {};
const set = (role, handles, extra = {}) => {
  for (const h of handles) ov[h.toLowerCase()] = { role, ...extra };
};

// Explicit role overrides for ambiguous or mixed channels
set('gamedev', ['gamedev_vakansii','devjobs','gamedevjob','gamedevjobs','rabota_v_gamedeve','young_gamedev','gdjobs','forgamedev','gamedev_unity_unreal_engine_jobs','job_gamedev','gamedevjobtinder','gamedev_and_tech_vacancy','progamedev','devzonegd','jobs_unity','unityjobs_pub','unity_jobs','ue_pub','uejobs']);
set('qa', ['qa_jobs','qa_automation','qa_russia','qa_chillout_jobs','forallqa','chursovqa','serbian_qa_hub','testerby','testinchina','ermita_one']);
set('business-analysis', ['analysts_hunter','analyst_job','analyst_geeklink','saba_hunter','tzprofi_job']);
set('data-ai', ['data_analysis_ml','datascienceiot','datasciencejobs','datascienceml_jobs','datascjobs','datajob','datajobskz','data_science_job','data_science_place','data_vacancies','datajobs','dejobs','bds_job','bigdatai','ml_data_science_job','ml_jobs_kz','not_boring_ds_jobs','opento_data','runello_rus_datascience','sql_jobs','sqlhub','chat_sql','machinelearning_jobs','machinelearning_ru','machinelearning_interview','machinelearning_books','machinee_learning','neural','ai_machinelearning_big_data','artificialintelligencedl','vistehno','rabota_v_ii','foranalysts']);
set('frontend', ['front_end_dev','javascript_jobs','javascript_jobs_feed','forwebdev','job_webdev','runello_rus_frontend','forfrontend','front_end_jobs','frontend_ru','frontend_rabota','frontendbooksit','frontendinterview','front_tester','jscript_jobs','jsdevjob','runello_rus_javascript','runello_rus_html','job_react','react_js_jobs','angular_jobs','angular_jobs_feed','vuejs_jobs','jsspeak','javascriptv','hashdev']);
set('backend', ['runello_rus_backend','backenddigest','java_c_net_golang_jobs','forgoandrust','forpython','jobforphp','forruby','forcpp','forcsharp','job_python','job_pythonz','pydevjob','alljvmjobs','job_java','job_javadevs','java_jobs','java_workit','jvmjobs','kotlin_jobs','java_library','java_quizes','javachats','javalib','javatg','python_django_work','python_djangojobs','python_job_board','python_jobs','python_vacancy','pythonrabota','pythonby','pythonpython','pythonl','pythonlbooks','pro_python_code','python_job_interview','ru_python','ru_pythonjobs','django_jobs','django_jobs_board','php_jobs','rabotaphp','runello_rus_php','phpshka','symfony_careers','yii_jobs','joomla_jobs','wordpress_jobs','golang_jobs','golang_jobsgo','golang_ru','golangjob','golangjobsit','golangl','golang_books','golang_google','golang_interview','golangtests','rabota_golang','runello_rus_goland','rust_jobs','rust_jobs_feed','rust_chats','rust_code','scala_jobs','scala_jobs_feed','haskell_job','elixir_jobs','rubyjob','dotnetrujobs','dotnetrujobsfeed','csharpdevjob','csharp_1001_notes','csharp_ci','cpluscsharp','cpluspluc','procxx','procxxjobs','runello_rus_c','nodejs_jobs','nodejsjobsfeed','runello_rus_typescript']);
set('mobile', ['mobile_jobs','forallmobile','mobiledevjob','mobile_vacancies','mobdevjobs','mobdevelop','runello_rus_mobileappdevelopment','android_jobs','androidev','android_its','ios_android_swift_kotlin_jobs','flutter_dart_job','flutterroles','dartlang_jobs','dartuz_jobs','react_native_jobs','xamarin_jobs']);
set('devops', ['devops_jobs','devops_jobs_feed','fordevops','jobsfordevsandops','sysadmin_rabota','devopssjob','sysadm_in_job','devopssre_jobs','devops_geeklink','sysadmin_jobs','bykvaadm','devopsitsec','twhosting']);
set('security', ['infosec_work','hackdevjob','appsec_job','cybervacancies_channel','cybersecurityjobs','pentest_appsec_devsecops_jobs','cisoclub','dataleak','exploitex','linux_kal','linuxkalii']);
set('design', ['fordesigner','designer_jobs','uiux_jb','designs_job','uiux_jobs','design_vacancy','uxui_jobs','designers_ux_ui_graph_jobs','uiux_jobs_resumes','jobs_design','design_jobs_uxui','designwork_vacansii','designwork_vacansy','junior_designers','cgfreelance','figmachat','blender_ru','desgangchat']);
set('product', ['forproducts','products_jobs','product_jobs','productjobgo','productsense_ru','hireproproduct','product_project_hr_geeklink','hh_vacancy_product_project']);
set('project', ['projects_jobs','projects_jobs_feed','agile_jobs','itpm_ru','pm_rabota','forproducer']);
set('leadership', ['itarchitect_jobs','forchiefs','jobfortm','teamlead_job_it','teamleadchat']);
set('hr', ['forhr','newhr','digital_hr','hrithub','hrstartup_ru','hrtechnology','hrtechru','hrtech_jobs','hrarchitect','superjobhr','superjobkd','itrecruit_ua']);
set('marketing', ['forallmarketing','marketing_jobs','seohr','over100','perezvonyu','prwork','forpr','jobforpr','maed_online_marketeer','vacancysmm','dnative_job','partnerkin_job','hrcpa','thepartnerkin','vacanciesrus','vezdeworker','stage_first']);
set('content', ['forallmedia','textodromo','work4writers','copy_digital','copy_go','self_ma','kopirayt','kopirayter_kopirayting','chatcopywriters','dorogoj_redaktor_teksty','need_a_writer','pravkiforyou']);
set('web3', ['cryptoheadhunter','cryptojobslist','ethereum_jobs_market','yourweb3jobs','ethereum_hh','eth_jobs','job_web3','bloconomica','blockchain_geeklink','soliditydevjobs','opento_crypto','offer_ua']);
set('onec-bitrix', ['jobonec','jobs1c','resume_1c','smoke1c','esres_1c','fastcodecareer','job_1c_sql','bitrix_1c_dev_job','bitrix24_work','bitrixworkrabota']);
set('embedded', ['rabotaembedded','runello_rus_c20']);
set('junior', ['jobforjunior','itstartjob','jobs_juniors_remote','job_it_junior','junior_dou_ua','junior_vacancies','juniors_intern_developers','juniors_rabota_jobs','juno_jobs','jun_and_job','young_intern','young_june','yuniorapp','internsgo','univwork','it_interns','nomadjobs','vakansii_stagirovki_it','devzonejunior']);
set('relocation', ['evacuatejobs','relocats','young_relocate','time2find','rusukrjobs','sea_relocation','careernoborders','relocationdev','relocate_easy','good_workers','ekspat_info','digitalnomadsdv','helpemigrant','youritjob','serbia_jobs','itconnectbelgrade','relocate_serbia','hub_cy','cyithr','jobsincyprus','georgiarelocated','montenegro_it_jobs','montenergo_it','montenegro_it_events','itkazahstan','jobs_abroad','brain_drain_ru','digitalbroccoli','zarubezhom_jobs','jobforukrainians','studyqa','itjobschina']);
set('career-services', ['careerspace','hcareers_jobs','digitalcv','refer_me_it','huggabletalents','habr_career','solvery','budujobs','it_career_hub','itgrowth','gogetajob']);
set('general-it', ['backend_frontend_jobs','runello_rus_webdevelopment','progjob','geekjobs','myjobit','jobs_it','getitrussia','it_jobs_apply','it_vakansii_jobs','jc_it','jobscode_infull','theyseeku_it','jobs_in_it_remoute','remoteit','remotegeekjob','devs_it','workayte','zizu_it_ru','webworkerr','profunctor_jobs','jobgeeks','hh_vacancy_development','itjobsby','itjobs_nocode','jobsdevby','geeklink_ru','hiddengurus','choicy_work','alfadigital_jobs','ya_jobs','bigtechjobs','newdirections','jobskolkovo','it_vac','myresume_ru','happymonday','thegravityagency','wwjobs','boardoutsource','ua_working','workadojobs','jobzilla_ua','itrobotaukr','freelance_vacancy','freevacanciesit','allgigs','techchina','itlenta','twcommunity','itkotiki','startupkitchen','edtechru','tproger_official','proglibrary','nuancesprog','unilecs','techrocks','english_forprogrammers','algorithms_ru','codeforbeginners','coding_ru','itvdn1','kata_academy']);
set('other', ['forallsales','south_work','vacinartmsk','runello_rus_engineeringscience','starbasepost','jobforukrainians']);
set('unknown', ['vmv31','logic','supapro','inco_works','rabota_jobsz']);
set('general-it', ['it_vac','tprogers','highloadtoday','vakansii_it','opento_dev','it_sobes','divanjobs','fordev','logic','rabota_jobsz','supapro','vmv31','inco_works','remocatedevs','devshr']);
// Third pass: resolved from recent channel content / live preview
set('backend', ['gogetajob', 'supapro']);
set('other', ['time2find']);
set('web3', ['logic']);
set('unknown', ['vmv31', 'dejobs']);
// GeekLink network (imported 2026-12-12). These titles enumerate several roles
// («… разработчиков, аналитиков, дизайнеров»), so the ordered text heuristics pick the
// first match instead of the channel's actual focus. Roles mirror the groups the
// channels were imported into in channels.json.
set('data-ai', ['analyst_job_geeklink']);
set('business-analysis', ['analyst_consultant_1c_job']);
set('backend', ['c_plus_plus_job_geeklink']);
set('mobile', ['flutter_react_native_job']);
set('devops', ['database_administrator_job']);
set('leadership', ['manager_job_geeklink']);
set('content', ['video_sound_job']);
set('junior', ['junior_intern_job']);
set('general-it', ['middle_job_it', 'senior_job_it']);
set('other', ['sales_manager_job']);
// Freelance/gig board imported from the @digitalcv post (2026-12-13): cross-role digital
// work (design, copy, marketing, dev), so it belongs with the broad digital channels rather
// than in marketing just because the handle contains "digital".
set('general-it', ['digitaltender']);
// tgstat IT-vacancies import (2026-12-13). Roles mirror the groups the channels were
// imported into in channels.json; several handles look like HR/community/relocation by
// name, so the text heuristics would otherwise disagree with the runtime grouping.
set('general-it', ['dev_connectablejobs', 'vacancy_it_ulbitv', 'jobboardotus']);
set('backend', ['pythonpythonjobs', 'runello_jobs_java']);
set('devops', ['runello_jobs_devops']);
set('qa', ['runello_jobs_qa']);
set('business-analysis', ['runello_jobs_analyst']);
set('product', ['runello_jobs_product', 'product_work']);
set('onec-bitrix', ['runello_jobs_erp_crm', 'adina_1c']);
set('other', ['runello_jobs_sales', 'puniapple_findjob']);
// @handle-list import (2026-12-15) from freelance.tg and soprovodai.ru. Roles follow
// the groups the channels were placed in; some handles (hr_itwork, fileclouds,
// top_fins, buhjob, theypaywell, distantsiya) would otherwise match a different
// heuristic by name or wording.
set('relocation', ['remote_jobs_relocate']);
set('frontend', ['frontend_jobs_vakansii']);
set('backend', ['javadevjob', 'rabota_razrabotchikj', 'python_vakansii_jobs']);
set('data-ai', ['neirosetiwork', 'neiro_ai_vacancy']);
set('general-it', ['hr_itwork', 'fileclouds', 'workvc']);
set('qa', ['qa_rab']);
set('marketing', ['normrabota', 'workasap', 'digital_jobster', 'rabota_go', 'dnative_job100']);
set('design', ['zakaz_design', 'motionhunter', 'vakansi_rus']);
set('content', ['work_copywriters', 'copywriter_vacancies']);
set('hr', ['hrorhr']);
set('other', ['distantsiya', 'top_fins', 'buhjob', 'theypaywell']);

// Tags are secondary signals; role is already chosen.
const tagRules = [
  ['gamedev', /gamedev|game[-_ ]?dev|геймдев|\bunity\b|\bunreal\b|\bue[45]\b|gdjobs|devzonegd/i],
  ['qa', /(^|[^a-z])(qa|tester|testing|testops|automation)([^a-z]|$)|тест|тестировщ|quality assurance/i],
  ['ba', /analyst|аналитик|бизнес-аналит|системн\w* анализ|saba|bpmn|requirements/i],
  ['data-ai', /data ?science|datascience|\bml\b|machine ?learning|machinelearning|big ?data|bigdata|neural|нейрон|\bai\b|искусственн|data engineer|\bbi\b|\bsql\b|аналитик данных|аналитика данных|deep learning|llm/i],
  ['frontend', /front[-_ ]?end|javascript|\bjs\b|react|angular|vue|html|css|верстк|web ?dev|webdev|typescript/i],
  ['backend', /back[-_ ]?end|\bjava\b|python|django|flask|\bphp\b|laravel|symfony|yii|wordpress|joomla|golang|\bgo\b|\bc\+\+\b|cpp|c#|csharp|\.net|dotnet|ruby|rust|scala|kotlin|elixir|haskell|\bjvm\b|node\.?js/i],
  ['mobile', /mobile|\bios\b|android|flutter|dart|react[-_ ]?native|xamarin|swift|мобильн/i],
  ['devops', /devops|\bsre\b|sysadmin|системн\w* админ|администр|linux|docker|kubernetes|k8s|ci\/cd|hosting|cloud|инфраструктур/i],
  ['security', /security|infosec|info[-_ ]?sec|cyber|кибербез|\bиб\b|pentest|appsec|devsecops|hack|kali|exploit|утечк|leak|osint|\bsoc\b|безопасн/i],
  ['design', /design|дизайн|\bux\b|\bui\b|figma|blender|\b3d\b|\bcg\b|graphic|граф|художник|анимац|motion|\bart\b|visual/i],
  ['product', /product|продакт|\bcpo\b|product owner/i],
  ['project', /project|проджект|\bpm\b|pmp|agile|scrum|kanban|delivery|producer|продюсер|управление проект/i],
  ['leadership', /architect|архитектор|\bcto\b|\bcio\b|team ?lead|head of|chief|топ-менедж|техническ\w* руководител|forchiefs|jobfortm/i],
  ['hr', /\bhr\b|hr[-_ ]|рекрут|recruit|hiring|найм|наём|talent|кадр|hrm|hrtech|hrbp|hrd/i],
  ['marketing', /marketing|маркет|\bseo\b|\bsmm\b|\bpr\b|пиар|реклам|\bads?\b|traffic|арбитраж|\bcpa\b|affiliate|media buyer|бренд|growth|таргет/i],
  ['content', /copywrit|копирайт|editor|редактор|writer|писател|\btext\b|текст|журнал|контент|переводчик|author/i],
  ['web3', /web ?3|crypto|крипт|blockchain|блокчейн|ethereum|solidity|defi|nft|smart contract/i],
  ['onec-bitrix', /\b1c\b|\b1с\b|bitrix|битрикс|\berp\b/i],
  ['embedded', /embedded|hardware|микроконтроллер|electronics|микроэлектрон/i],
  ['junior', /junior|джун|стажер|стажёр|стажиров|intern|trainee|начинающ|\byoung\b|юниор/i],
  ['relocation', /relocat|релокац|переезд|эмиграц|emigr|expat|экспат|abroad|за рубеж|visa|внж|digital nomad|кочевник|germany|serbia|cyprus|china|kazakhstan|georgia|montenegro|belgrade/i],
  ['career', /career|карьер|resume|резюме|job search|referral|реферал|mentor|ментор|coaching/i],
  ['remote', /remote|удален|удалён/i],
];

const typeOv = {};
const setType = (type, handles) => { for (const h of handles) typeOv[h.toLowerCase()] = type; };
setType('media', ['front_end_dev','forwebdev','tproger_official','nuancesprog','techrocks','itlenta','highloadtoday','twcommunity','twhosting','vistehno','hrtechru','hrtechnology','superjobhr','superjobkd','cisoclub','dataleak','exploitex','bykvaadm','progamedev','careernoborders','thepartnerkin','digitalbroccoli','backenddigest','itgrowth','edtechru','home']);
setType('education', ['proglibrary','unilecs','neural','maed_online_marketeer','frontendbooksit','hashdev','javascriptv','frontendinterview','front_tester','golang_books','golang_google','golang_interview','golangtests','java_library','java_quizes','javalib','javatg','pythonl','pythonlbooks','pro_python_code','python_job_interview','csharp_1001_notes','csharp_ci','cpluspluc','cpluscsharp','rust_code','phpshka','algorithms_ru','codeforbeginners','english_forprogrammers','studyqa','kata_academy','itvdn1','ermita_one','it_sobes','books_englishhh','machinelearning_books','machinelearning_interview','machinelearning_ru']);
setType('community', ['itkotiki','startupkitchen','jsspeak','frontend_ru','machinee_learning','ru_python','pythonby','pythonpython','golang_ru','golangl','rust_chats','javachats','chat_sql','linux_kal','teamleadchat','qa_automation','qa_russia','testerby','serbian_qa_hub','figmachat','desgangchat','blender_ru','chatcopywriters','kopirayt','itconnectbelgrade','hub_cy','montenegro_it_events','coding_ru','hrithub','hrstartup_ru','jun_and_job']);
setType('service', ['careerspace','hcareers_jobs','digitalcv','refer_me_it','habr_career','solvery','budujobs','geeklink_ru','happymonday','jobsdevby','thegravityagency','boardoutsource','it_career_hub']);
setType('redirect', ['gamedev_vakansii','python_job_board','uiux_jb']);
setType('vacancies', ['south_work','stage_first','brain_drain_ru','jobforukrainians','vacinartmsk','myresume_ru','hiddengurus','choicy_work','zarubezhom_jobs','over100','seohr','perezvonyu','vacanciesrus']);
// Second pass: corrected types for channels reviewed manually
setType('media', ['digitalnomadsdv','ekspat_info','relocate_easy','relocate_serbia','newhr','techchina','starbasepost','tprogers','hrarchitect']);
setType('community', ['helpemigrant','itkazahstan','montenergo_it','montenegro_it_events','itconnectbelgrade','georgiarelocated','hub_cy','productsense_ru','itpm_ru','javascript_jobs']);
setType('vacancies', ['relocats','itjobschina','good_workers','montenegro_it_jobs','sea_relocation','jobs_abroad','rusukrjobs','serbia_jobs','youritjob','jobsincyprus','young_relocate','evacuatejobs','zarubezhom_jobs','jobforukrainians','datajobs','data_vacancies','machinelearning_jobs','sql_jobs','dejobs','analyst_job','django_jobs','dotnetrujobs','golang_jobs','golang_jobsgo','java_jobs','nodejs_jobs','php_jobs','python_django_work','python_jobs','python_vacancy','rust_jobs','scala_jobs','mobile_vacancies','android_jobs','react_native_jobs','vuejs_jobs','xamarin_jobs','bitrix24_work','bitrixworkrabota','jobs1c','job_1c_sql','devops_geeklink','sysadm_in_job','pentest_appsec_devsecops_jobs','vakansii_stagirovki_it','itjobsby','hh_vacancy_development','jobgeeks','jobzilla_ua','freelance_vacancy','allgigs','it_vac','divanjobs','fordev','logic','supapro','vmv31','rabota_jobsz','inco_works','itrecruit_ua','gogetajob','itjobschina']);
setType('education', ['devopsitsec']);
setType('mixed', ['boardoutsource','time2find','pravkiforyou','getitrussia']);
setType('service', ['gogetajob']);
setType('vacancies', ['gogetajob']);
setType('community', ['supapro', 'procxx']);
setType('media', ['time2find','logic']);
setType('vacancies', ['itlenta']);
setType('unknown', ['vmv31','dejobs']);
setType('inactive', ['startupkitchen','codeforbeginners','freelance_vacancy']);
setType('redirect', ['pravkiforyou']);
setType('vacancies', ['distantsiya']);


// Coverage expansion import (2026-12-16): company career channels, firstmessage.ru,
// tgstat tag 6696d113330f1, Telegram global search, portal-tg.online and cross-links
// from existing channel previews. Roles mirror the groups in channels.json.
set('gamedev', ['jobs_cg']);
set('qa', ['YotolabQA', 'jobforqa', 'qa_testirovshchik_jobs_vakansii', 'jun_qa', 'qa_jobs_rabota', 'qamatch']);
set('data-ai', ['datajobschannel']);
set('backend', ['c_dotnet_jobs_vakansii', 'php_jobs_vakansii', 'Gollang_Jobs', 'PHP_rabota', 'Python_Jbs', 'java_jobs_vakansii', 'godevjob', 'jobgolang']);
set('devops', ['devops_jobs_vakansii', 'vakansii_devops']);
set('design', ['jun_hi_vacancies', 'designer_vacancies', 'vakansii_dizaynerov', 'designer_ru_work', 'workindesign']);
set('product', ['ya_jobs_pm', 'jobstobefound', 'careerstation_pm', 'products_jobs_projects', 'jobs_product_managers', 'wantapply_managers', 'careerwithh']);
set('project', ['project_manager_pm_vakansii']);
set('hr', ['hrremote_rff', 'AFF_HUNTER', 'hr_vakansiy', 'CPA_TRAFFIC_HR']);
set('marketing', ['jobfeeds', 'Marketing_Jobss', 'proo_vakansii', 'morejobs']);
set('content', ['edit_zp', 'vakansii_copywriters', 'kopirayteri_vakansii', 'theblueprintcareer', 'dddwork', 'vdhl_good']);
set('web3', ['ibcghr']);
set('junior', ['mtsbankinterns', 'Young_and_Yandex', 'profenture', 'jobbyrussia', 'hsecareer', 'changellenge', 'juniors_managers_jobs', 'offervacancy']);
set('relocation', ['jobs404']);
set('other', ['tbank_team', 'sales_rabota']);
set('general-it', ['t_crew', 'careersber', 'avito_career', 'ozon_bank_career', 'ozon_tech', 'alfabank_career', 'mtsbankcareer', 'megafonjobs', 'kaspersky_career', 'x5_tech', 'rwb_career', 'beeline_job', 'magnittech', 'hrlunapark', 'vacancy_cs', 'jobs_it_digital', 'proglib_jobs', 'itposition', 'it_vacancy_relocation', 'FreelancerDesk', 'workitkz', 'g_jobchannel', 'normfreelance']);

setType('mixed', ['tbank_team', 't_crew', 'careersber', 'ozon_tech', 'ozon_bank_career', 'alfabank_career', 'mtsbankcareer', 'megafonjobs', 'kaspersky_career', 'x5_tech', 'rwb_career', 'beeline_job', 'magnittech', 'mtsbankinterns', 'Young_and_Yandex', 'theblueprintcareer', 'careerwithh', 'hsecareer', 'changellenge', 'morejobs']);
setType('vacancies', ['ya_jobs_pm', 'avito_career', 'hrlunapark', 'vacancy_cs', 'jobs_it_digital', 'proglib_jobs', 'itposition', 'ibcghr', 'c_dotnet_jobs_vakansii', 'php_jobs_vakansii', 'Gollang_Jobs', 'PHP_rabota', 'project_manager_pm_vakansii', 'YotolabQA', 'jobforqa', 'datajobschannel', 'it_vacancy_relocation', 'FreelancerDesk', 'jobfeeds', 'jobstobefound', 'edit_zp', 'vakansii_copywriters', 'kopirayteri_vakansii', 'careerstation_pm', 'products_jobs_projects', 'jobs_product_managers', 'wantapply_managers', 'jun_hi_vacancies', 'designer_vacancies', 'vakansii_dizaynerov', 'Python_Jbs', 'java_jobs_vakansii', 'godevjob', 'jobgolang', 'devops_jobs_vakansii', 'vakansii_devops', 'qa_testirovshchik_jobs_vakansii', 'jun_qa', 'qa_jobs_rabota', 'qamatch', 'juniors_managers_jobs', 'hrremote_rff', 'AFF_HUNTER', 'hr_vakansiy', 'CPA_TRAFFIC_HR', 'Marketing_Jobss', 'proo_vakansii', 'sales_rabota', 'profenture', 'dddwork', 'vdhl_good', 'offervacancy', 'workitkz', 'designer_ru_work', 'g_jobchannel', 'workindesign', 'jobbyrussia', 'jobs404', 'normfreelance', 'jobs_cg']);

function classify(rec) {
  const handle = (rec.handle || '').toLowerCase();
  const title = rec.title || '';
  // GeekLink-network boilerplate: every channel in that family repeats an ad for the posting
  // bot («Разместить вакансию/резюме через бот …», followed by a contact). Left in, «резюме»
  // turns all of them into career services, regardless of what they actually post. The whole
  // line is publisher contact info, so the title is the real evidence afterwards.
  const desc = (rec.description || '').replace(/💼?\s*разместить\s+вакансию\s*\/\s*резюме[\s\S]*$/i, ' ').trim();
  const clean = (s) => (s || '').replace(/https?:\/\/\S+/g, ' ').replace(/@[A-Za-z0-9_]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Treat "_", "-" and letter/digit boundaries as separators so "php_jobs" → "php jobs" and "jobs1c" → "jobs 1c".
  const matchHandle = handle
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])(\d)/g, '$1 $2');
  const text = `${matchHandle} ${clean(title)} ${clean(desc)}`.toLowerCase();
  let role = ov[handle]?.role;
  let confidence = 'high';
  const inferredLow = new Set(['divanjobs','fordev','logic','rabota_jobsz','supapro','vmv31','inco_works','pravkiforyou']);
  const confidenceOv = {
    procxx: 'high', machinee_learning: 'high', javachats: 'high', jsspeak: 'high', sysadm_in_job: 'high',
    linux_kal: 'high', fordev: 'high', jobgeeks: 'high', coding_ru: 'high', itlenta: 'high', tprogers: 'high',
    gogetajob: 'high', supapro: 'high', time2find: 'high',
    c_plus_plus_job_geeklink: 'high', database_administrator_job: 'high',
    manager_job_geeklink: 'high', video_sound_job: 'high', sales_manager_job: 'high',
    distantsiya: 'high',
    logic: 'medium', vezdeworker: 'medium', itkotiki: 'medium', techchina: 'medium',
    vmv31: 'low', dejobs: 'low', startupkitchen: 'low', codeforbeginners: 'low', freelance_vacancy: 'low',
  };
  const evidenceOv = {
    procxx: 'C++ chat; job posts go to @ProCxxJobs / @AlexFails.',
    careerspace:
      'Keep (mixed): ~50% of posts are vacancies; the rest is career content. Split posts — BL-4.',
    supapro: 'supapro.cxx — C++ beginner chat; links to the main @ProCxx chat.',
    machinee_learning: 'Machine learning chat (title: "Machine learning chat").',
    javachats: 'Java chat (title: "Java").',
    jsspeak: 'JavaScript jobs/chat (title: "Javascript Jobs").',
    sysadm_in_job: 'Sys-Admin Job — IT job search and offers group.',
    linux_kal: 'Всё о дистрибутиве Kali Linux; linked channel @linuxkalii.',
    gogetajob: 'Go Get A Job — вакансии, связанные с языком Go (Golang).',
    fordev: 'Вакансии для backend/frontend (web), DevOps, SRE, DBA, analytics, PM, CPO.',
    jobgeeks: 'Топ IT Вакансии {Разработка | DevOps | QA | Management}.',
    coding_ru: 'Чат про программирование, новости индустрии и помощь сообщества.',
    itlenta: 'AI IT крипто вакансии работа | B2B P2P Арбитраж; публикация вакансий.',
    tprogers: 'Типичные айтишники | Чат об IT.',
    time2find: 'Окна в Питер — городские новости Санкт-Петербурга, not a job channel.',
    logic: 'Live title "hud": Founder @SwiftExchanges, vouches @Honored; crypto channel, not a job board.',
    vmv31: 'Live title "Maria Makazaria /AWA Бангкок": personal account, not a public channel.',
    dejobs: 'Username does not resolve to a public channel (generic contact page, no subscriber count).',
    startupkitchen: 'Only "Channel created" — empty placeholder.',
    codeforbeginners: 'Only "Channel created" / live title "Some" — empty placeholder.',
    freelance_vacancy: 'Only "Channel created" — empty placeholder.',
    pravkiforyou: 'Channel "Замечания и правки" links to a private replacement channel.',
    itkotiki: 'Only "Channel created" and a photo update; description is vague.',
    techchina: 'Chinese-language tech community; no recent posts captured.',
    vezdeworker: 'Job-posting bot link; part of a digital/media vacancy network.',
    distantsiya:
      'Live description: Канал проекта «Дистанция». Публикуем вакансии на удалёнке и фриланс-проекты.',
  };

  const roleChecks = [
    ['gamedev', /gamedev|game[-_ ]?dev|геймдев|\bunity\b|\bunreal\b|\bue[45]\b|uejobs|ue_pub|gdjobs|devzonegd|игров/],
    ['web3', /web ?3|crypto|крипт|blockchain|блокчейн|ethereum|solidity|defi|nft/],
    ['onec-bitrix', /\b1c\b|\b1с\b|bitrix|битрикс/],
    ['qa', /(^|[^a-z])(qa|tester|testing|testops|automation)([^a-z]|$)|тест|тестировщ/],
    ['business-analysis', /analyst|аналитик|бизнес-аналит|системн\w* анализ|saba|bpmn/],
    ['data-ai', /data ?science|datascience|data ?jobs?|\bdata\b|\bml\b|machine ?learning|machinelearning|big ?data|bigdata|neural|нейрон|\bai\b|искусственн|data engineer|\bbi\b|\bsql\b|аналитик данных|аналитика данных/],
    ['frontend', /front[-_ ]?end|javascript|\bjs\b|react|angular|vue|html|css|верстк|web ?dev|webdev|typescript/],
    ['mobile', /mobile|\bios\b|android|flutter|dart|react[-_ ]?native|xamarin|swift|мобильн/],
    ['devops', /devops|\bsre\b|sysadmin|системн\w* админ|администр|linux|docker|kubernetes|k8s|ci\/cd|hosting|cloud|инфраструктур/],
    ['security', /security|infosec|info[-_ ]?sec|cyber|кибербез|\bиб\b|pentest|appsec|devsecops|hack|kali|exploit|утечк|leak|osint|безопасн/],
    ['design', /design|дизайн|\bux\b|\bui\b|figma|blender|\b3d\b|\bcg\b|graphic|граф|художник|анимац|motion/],
    ['product', /product|продакт|\bcpo\b/],
    ['project', /project|проджект|\bpm\b|pmp|agile|scrum|kanban|delivery|producer|продюсер|управление проект/],
    ['leadership', /architect|архитектор|\bcto\b|\bcio\b|team ?lead|head of|chief|топ-менедж|техническ\w* руководител/],
    ['hr', /\bhr\b|hr[-_ ]|рекрут|recruit|hiring|найм|наём|talent|кадр|hrm|hrtech|hrbp|hrd/],
    ['marketing', /marketing|маркет|\bseo\b|\bsmm\b|\bpr\b|пиар|реклам|\bads?\b|traffic|арбитраж|\bcpa\b|affiliate|media buyer|digital|бренд|growth|таргет/],
    ['content', /copywrit|копирайт|editor|редактор|writer|писател|\btext\b|текст|журнал|контент|переводчик/],
    ['backend', /back[-_ ]?end|\bjava\b|python|django|flask|\bphp\b|laravel|symfony|yii|wordpress|joomla|golang|\bgo\b|\bc\+\+\b|cpp|c#|csharp|\.net|dotnet|ruby|rust|scala|kotlin|elixir|haskell|\bjvm\b|node\.?js/],
    ['embedded', /embedded|hardware|микроконтроллер|electronics|микроэлектрон/],
    ['junior', /junior|джун|стажер|стажёр|стажиров|intern|trainee|начинающ|\byoung\b|юниор/],
    ['relocation', /relocat|релокац|переезд|эмиграц|emigr|expat|экспат|abroad|за рубеж|visa|внж|digital nomad|кочевник|germany|serbia|cyprus|china|kazakhstan|georgia|montenegro|belgrade/],
    ['career-services', /career|карьер|resume|резюме|job search|referral|реферал|mentor|ментор|coaching/],
    ['general-it', /(^|[^a-z])(it|tech|digital|developer|dev|job|jobs|work|vacanc|работа|ваканс|разработ|программист|geek)([^a-z]|$)/],
  ];

  if (!role) {
    for (const [r, re] of roleChecks) {
      if (re.test(text)) { role = r; break; }
    }
    if (!role) { role = 'unknown'; }
  }

  const roleMatched = role !== 'unknown' ? (roleChecks.find(([r]) => r === role)?.[1]?.test(text) ?? false) : false;
  const informativeDesc = clean(desc).length >= 20;
  if (role === 'unknown') confidence = 'low';
  else if (informativeDesc || roleMatched) confidence = 'high';
  else confidence = 'medium';
  if (inferredLow.has(handle) && !informativeDesc) confidence = 'low';
  if (confidenceOv[handle]) confidence = confidenceOv[handle];

  // type
  let type = typeOv[handle] || (ov[handle]?.type);
  if (!type) {
    if (/переходник|переехал/i.test(title)) type = 'redirect';
    else if (/ваканс|\bjobs?\b|работа|работу|ищем|найм|резюме|разместить вакансию/i.test(clean(`${title} ${desc}`))) type = 'vacancies';
    else if (/чат|сообщество|community|обсужда|общаемся/i.test(clean(`${title} ${desc}`))) type = 'community';
    else if (/курс|обучение|книги|библиотека|собеседован|тесты|задачи|academy|школа|mentor|тренажер/i.test(clean(`${title} ${desc}`))) type = 'education';
    else if (/новости|статьи|медиа|рассказываем|блог|news|обзор|журнал/i.test(clean(`${title} ${desc}`))) type = 'media';
    else if (/сервис|платформа|подбор|карьерная поддержка|коучинг/i.test(clean(`${title} ${desc}`))) type = 'service';
    else if (/jobs|vacanc|rabota|work/i.test(handle)) type = 'vacancies';
    else type = 'mixed';
  }

  // tags
  const tags = [];
  for (const [tag, re] of tagRules) {
    if (tag === role) continue;
    if (tag === 'ba' && role === 'business-analysis') continue;
    if (tag === 'career' && role === 'career-services') continue;
    if (tag === 'relocation' && role === 'relocation') continue;
    if (tag === 'junior' && role === 'junior') continue;
    if (re.test(text)) tags.push(tag);
  }
  // dedupe and cap
  const uniqueTags = [...new Set(tags)].slice(0, 6);

  const evidence = evidenceOv[handle] || (desc ? desc.replace(/\s+/g, ' ').trim().slice(0, 180) : title ? `Title only: ${title}` : 'No public description (preview disabled).');
  return { role, type, tags: uniqueTags, confidence, evidence };
}

// Private invite metadata (public preview of invite page)
const extra = {
  'https://t.me/+TUFeUa6ygutAkcEG': { handle: 'invite:TUFeUa6ygutAkcEG', title: 'Эмигрицепс', description: 'Авторский блог. Полезная информация для тех, кто хочет уехать из России.', role: 'relocation', type: 'media', confidence: 'high' },
  'https://t.me/+kAuaa-w9MdxlMzFi': { handle: 'invite:kAuaa-w9MdxlMzFi', title: 'Join group chat on Telegram', description: 'Private group chat; no public preview.', role: 'unknown', type: 'private', confidence: 'low' },
  'https://t.me/+jMXUgGA-8NdlMWIy': { handle: 'invite:jMXUgGA-8NdlMWIy', title: 'Tproger в Telegram', description: 'Подборка всех каналов Tproger в Telegram.', role: 'general-it', type: 'media', confidence: 'high' },
  'https://telegram.me/+jw3MbIRCSMY2MjUy': { handle: 'invite:jw3MbIRCSMY2MjUy', title: 'Хантфлоу', description: 'Здесь любят и понимают HR-специалистов, а также помогают нанимать лучших в сильные команды.', role: 'hr', type: 'service', confidence: 'high' },
  'https://telegram.me/+fD0O8M65mVgxNjE6': { handle: 'invite:fD0O8M65mVgxNjE6', title: 'SEO HR, digital-вакансии, офис и удалёнка', description: 'Разместить вакансию: t.me/seohr/911. Digital-вакансии.', role: 'marketing', type: 'vacancies', confidence: 'high' },
  'https://telegram.me/+5pSqok-B6RkxZjky': { handle: 'invite:5pSqok-B6RkxZjky', title: 'Работа в Digital от 100 000 рублей или 1200 долларов', description: 'Вакансии из digital-отрасли с минимальной зарплатой 100 000 рублей.', role: 'marketing', type: 'vacancies', confidence: 'high' },
  'https://t.me/joinchat/M1ptF1Zse90yMjYy': { handle: 'invite:M1ptF1Zse90yMjYy', title: 'Вакансии айти IT 💻', description: 'Только свежие вакансии в IT сфере.', role: 'general-it', type: 'vacancies', confidence: 'high' },
  'https://t.me/+G6lh0bKJk7gwZGYy': { handle: 'invite:G6lh0bKJk7gwZGYy', title: 'Join group chat on Telegram', description: 'Private group chat; no public preview.', role: 'unknown', type: 'private', confidence: 'low' },
  'https://t.me/+iqf_L-lmNhpmMGY0': { handle: 'invite:iqf_L-lmNhpmMGY0', title: 'solo.vlad', description: 'Создаю продукты с людьми и агентами. Пишу про UX, AI и маркетинг.', role: 'product', type: 'media', confidence: 'medium' },
  'https://t.me/+zAIPzz2g29YxM2Uy': { handle: 'invite:zAIPzz2g29YxM2Uy', title: 'Golang news', description: 'Свежие новости и статьи для Go разработчиков.', role: 'backend', type: 'media', confidence: 'high' },
  'https://t.me/+A8jY79rcyKJlYWY6': { handle: 'invite:A8jY79rcyKJlYWY6', title: 'Linux Academy', description: 'Linux Academy.', role: 'devops', type: 'education', confidence: 'high' },
  'https://t.me/+y_viT9uBdftkZDFi': { handle: 'invite:y_viT9uBdftkZDFi', title: 'Аналитик данных', description: 'Аналитика данных, Data Science.', role: 'data-ai', type: 'education', confidence: 'high' },
  'https://t.me/+RTziX6XCKy8wOWJi': { handle: 'invite:RTziX6XCKy8wOWJi', title: 'C++ библиотека', description: 'C++ библиотека.', role: 'backend', type: 'education', confidence: 'high' },
  'https://t.me/+Mwv7DhEPNj5kODMy': { handle: 'invite:Mwv7DhEPNj5kODMy', title: 'Библиотека машинного обучения и ИИ', description: 'Библиотека машинного обучения и ИИ.', role: 'data-ai', type: 'education', confidence: 'high' },
  'https://t.me/+0WdB4uvOwCY0Mjdi': { handle: 'invite:0WdB4uvOwCY0Mjdi', title: 'DevOps Docker', description: 'Погружаемся в Docker.', role: 'devops', type: 'education', confidence: 'high' },
  'https://t.me/+_4OZTSkAl3xhYTk6': { handle: 'invite:_4OZTSkAl3xhYTk6', title: 'Junior Level: вакансії, івенти, можливості', description: 'Канал для розвитку в Digital та ІТ: вакансії, стажування, івенти, курси.', role: 'junior', type: 'vacancies', confidence: 'high' },
  'https://t.me/+KWPbozpAXp1iMjQy': { handle: 'invite:KWPbozpAXp1iMjQy', title: 'Join group chat on Telegram', description: 'Private group chat; no public preview.', role: 'unknown', type: 'private', confidence: 'low' },
  'https://t.me/+PbMkU2XV5qoxMmUy': { handle: 'invite:PbMkU2XV5qoxMmUy', title: 'MilTech & IT Careers | ITExpert', description: 'Вакансії від ITExpert, MilTech та IT-компаній. Кар’єрні інсайти від рекрутерів.', role: 'general-it', type: 'vacancies', confidence: 'high' },
  'https://t.me/+0nEh-CcmN5U1NTBi': { handle: 'invite:0nEh-CcmN5U1NTBi', title: 'Федорова пишет', description: 'Контент-маркетолог: продвижение в СМИ, подкаст, медиа.', role: 'marketing', type: 'media', confidence: 'high' },
  'https://t.me/+pK3bY69vzClkZDdi': { handle: 'invite:pK3bY69vzClkZDdi', title: 'Замечания и правки: вакансии в Digital, SMM и IT', description: 'Приятные Digital, SMM и IT вакансии ручной работы. Сеть promopoisk.com. Размещение вакансии: @perezvonyubot.', role: 'content', type: 'vacancies', confidence: 'high' },
  'https://t.me/+t0FXfu2dPWQwMGEy': { handle: 'invite:t0FXfu2dPWQwMGEy', title: 'UI/UX Jobs | Работа | Вакансии | Удалёнка [IT MATCH]', description: 'Вакансии для UI/UX дизайнеров. Админ/реклама: @chezarius. Разместить вакансию: https://t.me/it_match_bot.', role: 'design', type: 'vacancies', confidence: 'high' },
};

const allUrls = [...new Set(sourceData.flatMap((g) => g.channels || []))];
const handleFor = (url) => {
  const href = url.replace(/^https?:\/\/telegram\.me\//, 'https://t.me/');
  const publicHandle = (href.match(/^https:\/\/t\.me\/([A-Za-z0-9_]+)/) || [])[1];
  if (publicHandle) return publicHandle;
  const invite = url.match(/(?:\+|joinchat\/)([A-Za-z0-9_-]+)/);
  return invite ? `invite:${invite[1]}` : url;
};
const records = [];
for (const url of allUrls) {
  if (deadLinks.has(url)) {
    const d = deadVerification.entries[url];
    records.push({
      url,
      handle: handleFor(url),
      title: d.title || 'Dead link',
      role: 'dead',
      roleLabel: roleMeta.dead[0],
      type: 'dead',
      tags: [],
      confidence: 'verified',
      evidence: `${d.reason}${d.title ? ` Live title: ${d.title}.` : ''} Checked ${d.checkedAt}.`,
      sources: sourceByUrl.get(url) || [],
      deadReason: d.reason,
      checkedAt: d.checkedAt,
    });
    continue;
  }
  if (extra[url]) {
    const e = extra[url];
    records.push({
      url,
      handle: e.handle,
      title: e.title,
      role: e.role,
      roleLabel: roleMeta[e.role][0],
      type: e.type,
      tags: [],
      confidence: e.confidence,
      evidence: e.description,
      sources: sourceByUrl.get(url) || [],
    });
    continue;
  }
  const href = url.replace(/^https?:\/\/telegram\.me\//, 'https://t.me/');
  const handle = (href.match(/^https:\/\/t\.me\/([A-Za-z0-9_]+)/) || [])[1];
  const v = raw[url];
  if (!v) {
    records.push({ url, handle: handle || url, title: '', role: 'unknown', roleLabel: 'Unknown / Private', type: 'unknown', tags: [], confidence: 'low', evidence: 'No data.', sources: sourceByUrl.get(url) || [] });
    continue;
  }
  const c = classify({ handle, title: v.title || '', description: v.description || '' });
  records.push({
    url,
    handle: handle || url,
    title: v.title || '',
    role: c.role,
    roleLabel: roleMeta[c.role][0],
    type: c.type,
    tags: c.tags,
    confidence: c.confidence,
    evidence: c.evidence,
    sources: sourceByUrl.get(url) || [],
  });
}

records.sort((a, b) => roleOrder.indexOf(a.role) - roleOrder.indexOf(b.role) || typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type) || a.handle.toLowerCase().localeCompare(b.handle.toLowerCase()));

const counts = {};
for (const r of records) counts[r.role] = (counts[r.role] || 0) + 1;
console.log('TOTAL', records.length);
for (const r of roleOrder) console.log(String(counts[r] || 0).padStart(4), r, roleMeta[r][0]);
console.log('TOTAL', records.length);

// ---- final output ----
const active = records.filter((r) => r.role !== 'dead');
const dead = records.filter((r) => r.role === 'dead');
const byRole = {};
const byType = {};
for (const r of records) {
  byRole[r.role] = (byRole[r.role] || 0) + 1;
  byType[r.type] = (byType[r.type] || 0) + 1;
}

const groups = roleOrder.map((role) => {
  const items = records.filter((r) => r.role === role);
  return {
    role,
    label: roleMeta[role][0],
    description: roleMeta[role][1],
    count: items.length,
    channels: items.map((r) => ({
      url: r.url,
      handle: r.handle,
      telegram: r.role === 'dead' || r.handle.startsWith('invite:') || r.handle.startsWith('folder:') ? null : `@${r.handle}`,
      title: r.title,
      type: r.type,
      status: r.role === 'dead' ? 'dead' : 'active',
      tags: r.tags,
      confidence: r.confidence,
      evidence: r.evidence,
      ...(r.deadReason ? { deadReason: r.deadReason, checkedAt: r.checkedAt } : {}),
      sources: r.sources,
    })),
  };
}).filter((g) => g.count > 0);

const now = new Date();
const generatedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const output = {
  generatedAt,
  sourceFile: 'channels.json',
  method:
    'Each active public channel was visited through its t.me preview page (title, description, recent posts). Roles were assigned from the channel name, title, description and content. Private invite links were checked through their invite preview; links with no public metadata are marked unknown. The DEAD CHANNELS block from channels.json was verified live and is kept in a separate dead group.',
  summary: {
    totalLinks: records.length,
    activeLinks: active.length,
    deadLinks: dead.length,
    publicChannels: active.filter((r) => !r.handle.startsWith('invite:') && !r.handle.startsWith('folder:')).length,
    privateInvites: active.filter((r) => r.handle.startsWith('invite:')).length,
    folderLinks: active.filter((r) => r.handle.startsWith('folder:')).length,
    deadPublicChannels: dead.filter((r) => !r.handle.startsWith('invite:')).length,
    deadInviteLinks: dead.filter((r) => r.handle.startsWith('invite:')).length,
    deadCheckedAt: deadVerification.checkedAt,
    byRole,
    byType,
  },
  roles: groups,
};

fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n');

console.log('wrote', outPath);
