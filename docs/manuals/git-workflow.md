# GitHub workflow: задачи, ветки, pull requests

Как в этом репозитории ведутся задачи и изменения. Трекер — GitHub Issues, ветка `main`
защищена, локального файла бэклога нет.

## Зачем так

- Один номер на задачу — номер GitHub issue `#N`. Он в ветке, в заголовке коммита/PR и в
  теле PR; второго номера (`BL-*`, `CS-*`) у новых задач нет.
- Любое изменение, даже опечатка, идёт через ветку и pull request (PR — предложение
  изменить код, которое просматривают и вливают в основную ветку). PR показывает дифф и
  объяснение, а squash merge оставляет в `main` ровно один коммит на задачу.
- Тело PR закрывает связанную задачу строкой `Closes #N` при вливании в `main`.
- CI гоняет `test` и `pr-lint` на Node 22; ruleset «No push to main» не пускает прямые
  push в `main`.

## Первичная настройка (на этой машине уже сделана)

1. **Fine-grained PAT** (токен доступа GitHub, только к репозиторию
   `mark-pribylnov/tg-channels-job-scrape`): Contents read/write, Issues read/write,
   Pull requests read/write, Actions read; без Administration. Хранится в переменной
   окружения Windows, не в репозитории:
   ```powershell
   $secure = Read-Host "Paste GitHub token" -AsSecureString
   $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
   [Environment]::SetEnvironmentVariable('GITHUB_PERSONAL_ACCESS_TOKEN', $token, 'User')
   Remove-Variable token, secure
   ```
2. **Локальный MCP-сервер** вместо заблокированного Copilot-эндпоинта: официальный
   `github-mcp-server.exe` v2.3.0 в `%LOCALAPPDATA%\auto-job-search\bin\`, запускается
   через обёртку `github-mcp.cmd`, которая читает `GITHUB_PERSONAL_ACCESS_TOKEN` из
   пользовательского окружения. Глобальный `opencode.jsonc` указывает `mcp.servers.github`
   на эту обёртку: `stdio --toolsets context,repos,issues,pull_requests,actions,labels`.
3. **Проверка**:
   ```powershell
   $h = @{ Authorization = "Bearer $env:GITHUB_PERSONAL_ACCESS_TOKEN"; 'User-Agent' = 'opencode' }
   (Invoke-RestMethod -Headers $h https://api.github.com/user).login
   opencode mcp list
   ```
   Ожидается `mark-pribylnov` и `github connected`.

VPN не нужен: сервер ходит в `api.github.com`, а не в `api.githubcopilot.com`. Если
локальный сервер не работает, а токен рабочий, запасной путь — GitHub CLI (`gh issue`,
`gh pr`) с тем же PAT.

## Политика issue

| Тип | Issue |
|---|---|
| `feat`, `fix`, `data`, `refactor`, `perf` | обязателен |
| `docs`, `chore`, `test`, `build`, `ci`, `style`, `revert` | по желанию |

Если изменение нужно обсудить или оно меняет поведение/данные — заводится issue. Опечатка в
документации может быть `docs:` PR на ветке `docs/<slug>` без issue. Категории — labels:
`type: feat|fix|docs|chore|data`, `area: channels|services|scraping|workflow`,
`status: blocked|needs-human`. Блокировка записывается как `status: blocked` и строка
`Blocked by: #N` в теле issue; merge-гейтом это не является.

## Создать или выбрать issue

Используйте шаблон **Task** или **Bug**; у новой issue обычный описательный заголовок, а её
номер `#N` — единственный id. Перенесённые пункты сохраняют `BL-11`…`BL-17` в
заголовке как исторические алиасы (см. `docs/issues.md`). Milestone — необязательная группа
issue с прогресс-баром; он ничего не блокирует.

## Ветка и worktree

От чистого `main`:

```powershell
git switch main
git pull
git worktree add ../auto-job-search-worktrees/<slug> -b <type>/<N>-<slug> main
npm ci
```

С issue: `feat/7-bot-start-check`, `fix/12-contact-page-recheck`,
`docs/18-services-manual`. Без issue: `docs/fix-readme-typo`, `chore/update-gitignore`.
Одна issue = одна ветка = один PR = один worktree. Если `main` ушёл вперёд:
`git fetch origin` и `git rebase origin/main`; если ветка уже запушена —
`git push --force-with-lease`.

## Заголовки коммитов и PR

```
<type>(#<issue-number>): <imperative summary>   # PR с issue
<type>: <imperative summary>                    # мелкий docs/chore/... без issue
```

Примеры: `feat(#7): send /start through the existing session`,
`fix(#12): treat a Contact page as unverified`, `data(#3): drop seven dead channels`,
`docs: fix the typo in the README`.
Типы: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `build`, `ci`, `style`,
`revert`, `data`. Summary с маленькой буквы, императив, без точки, не длиннее 72 символов
вместе с префиксом. `!` перед двоеточием — breaking change: `feat(#7)!: …`.

Заголовок PR становится squash-коммитом в `main`; коммиты ветки по отдельности в `main` не
попадают. Тело PR — по шаблону, с `Closes #N` для PR с issue (несколько:
`Closes #7, closes #12`; связанная, но не закрываемая issue: `Refs #N`). `Closes #N` —
closing keyword GitHub: при вливании в основную ветку (`main`) он связывает PR с issue и
закрывает её. Squash-коммит выглядит как `feat(#7): … (#35)` — issue #7, PR #35.

Локальная проверка:

```powershell
node scripts/check-pr.mjs --title "feat(#7): send /start through the existing session" --branch "feat/7-bot-start-check" --body "Closes #7"
```

(`npm run lint:pr` работает с переменными `PR_TITLE`/`PR_HEAD_REF`/`PR_BODY`; npm 11
воспринимает `--title` как свою настройку, поэтому форму с флагами запускайте через `node`.)
Проверка смотрит тип, scope `#N`, ветку `<type>/<N>-<slug>`, `Closes #N` и что issue `#N`
существует, открыта и не является pull request.

## Открыть pull request

Запушьте ветку и откройте PR через GitHub MCP (или веб-интерфейс). Заголовок — как у
коммита, тело — по `.github/pull_request_template.md` с `Closes #N` в конце. Labels — как у
issue. Если PR закрывает старый BL-пункт, допишите номер PR в его строку в `docs/issues.md`
коммитом в тот же PR.

CI запускает две обязательные проверки на Node 22:

- `test` — `npm ci`, `npm test`, `npm run verify`, `npm run verify:services`;
- `pr-lint` — заголовок, ветка, `Closes #N` и состояние issue.

Workflow срабатывает на `opened`, `edited`, `synchronize` и `reopened`, поэтому правка
заголовка или тела перезапускает `pr-lint`. Красный PR не мержится: чините коммитом в
ветку или правкой заголовка/тела.

## Merge и уборка

Обязательных approve нет (0). Агент делает squash merge через GitHub API/MCP
(`merge_pull_request` с `merge_method: squash`) после зелёных проверок и ждёт комментарий
пользователя «merge» на PR с `status: needs-human` и на разрушительных изменениях
`channels.json`. CI ждут потому, что это чистый checkout на Ubuntu с Node 22 и `npm ci`
(локально стоит Node 23, где тест-раннер периодически падает), потому что branch protection
не даст смержить до зелёных проверок, и потому что `pr-lint` и зелёные галочки — публичный
след на PR.

Уборка из основного checkout:

```powershell
git switch main
git pull --ff-only
git worktree remove ../auto-job-search-worktrees/<slug>
git branch -D <type>/<N>-<slug>
```

Issue закрывается автоматически по `Closes #N`; удалённую ветку удалите после merge.

Уборка не заканчивается своей веткой: короткие списки веток и worktree — единственный
надёжный способ не начать работу не в том checkout. Ветка устарела, если её работа уже
лежит в `main`. При squash merge общего коммита не появляется, поэтому `git branch
--merged` такую ветку не покажет; сравнивайте содержимое — пустой `git diff main <branch>`
значит, что ветка уже в `main`. Удаляйте такие локальные ветки (`git branch -D`),
удалённые ветки (`git push origin --delete`), смерженные worktree (`git worktree remove
<путь>`) и пустую папку worktree, которую оставил инструмент (например
`~/.local/share/opencode/worktree/`). Делайте это в начале сессии и после каждого merge:

```powershell
git fetch origin --prune
git worktree list          # должен остаться только основной checkout
git branch -a              # удалите ветки, у которых diff с main пустой
git diff main <branch>     # пустой вывод = ветка уже в main
```

## Статусы сообщений агента и передача работы

Каждое сообщение ассистента, которым заканчивается ход, начинается со строки статуса:

- `WAIT — ...` — работа ещё идёт в фоне; сессию закрывать не надо, следующее сообщение
  придёт после завершения.
- `YOUR TURN — ...` — агенту нужен ваш ответ или решение; вопрос назван, у вариантов
  написано, что каждый значит.
- `DONE — ... You can close this session.` — задача готова: PR смержен squash-merge,
  связанное issue закрыто, worktree удалён, ветка удалена, `git status` на `main` чистый,
  в фоне ничего не идёт и открытых вопросов нет. Если после merge ещё идёт уборка или
  проверка, приходит `WAIT`; `DONE` — только когда всё действительно закончено.

Если нужна передача работы в новую сессию, попросите сделать handoff: навык `handoff`
(`.opencode/skills/handoff/SKILL.md`) смотрит реальный вывод `git worktree list` и
публикует восемь блоков по порядку: Worktree, Branch, Issue / PR, Already done, Start,
Commands, Human approval, Finish. Сам он после одобрения плана самостоятельно не запускается.

## Навыки проекта в Hermes Agent

Навыки этого репозитория лежат в двух папках, текст один и тот же:

| Папка | Кто читает |
| --- | --- |
| `.opencode/skills/` | OpenCode и другие инструменты, которые смотрят эту папку |
| `.hermes/skills/` | Hermes Agent |

Hermes Agent загружает навыки проекта только из репозитория, которому вы разрешили ему
доверять. Разрешите один раз, находясь в папке репозитория (для worktree путь надо указать
явно), и запускайте Hermes оттуда же:

```powershell
hermes skills trust
# или из любой папки:
hermes skills trust C:/Users/marug/Documents/MY_FILES/AUTO_JOB_SEARCH
```

Разрешённые папки хранятся в `skills.trusted_project_dirs` в `~/.hermes/config.yaml`
(на Windows — `%LOCALAPPDATA%/hermes/config.yaml`). Доверие относится к одной папке
репозитория, поэтому новому worktree нужен свой вызов `hermes skills trust <путь>`; отозвать
его — `hermes skills untrust`. Навыки видны только в сессии, начатой внутри репозитория (или
папки ниже него). При запуске баннер пишет, сколько навыков проекта загружено; команда
`hermes skills list` навыки проекта не показывает — смотрите список, который видит агент.

`.gitignore` игнорирует всё внутри `.hermes/`, кроме `.hermes/skills/`: служебные файлы
сессий Hermes в git не попадают, а текст навыков остаётся версионированным.

Если навык проекта меняется, правьте файл в `.opencode/skills/` и его копию в
`.hermes/skills/` одним коммитом: инструкции для обоих агентов должны совпадать.

## Защищённый `main`

Ruleset **No push to main** (Settings → Rules → Rulesets), target `main`:

- Bypass list **пустой** — в rulesets это и есть «do not allow bypassing»: даже владелец не
  может пушить напрямую.
- Require a pull request before merging, **Required approvals: 0** (GitHub не даёт одобрить
  свой PR; при 1 approve и пустом bypass list мержить было бы некому).
- Allowed merge methods: **Squash only**.
- Require linear history; Restrict deletions; Block force pushes.
- Require status checks to pass: `test` и `pr-lint`. Их можно выбрать только после того, как
  workflow хотя бы раз отработал на PR: откройте первый PR, дождитесь CI, потом добавьте.
- Signed commits, code scanning, code quality, coverage и deployments — выключены.

Settings → General → Pull Requests: разрешить **только squash merging**; merge commits и
rebase merging выключить; **Automatically delete head branches** включить.

## Если что-то пошло не так

| Что видно | Что делать |
|---|---|
| `api.github.com` отвечает 401/403 | Токен не задан, истёк или выдан на другой репозиторий. Пересоздайте PAT, задайте `GITHUB_PERSONAL_ACCESS_TOKEN`, проверьте командой `/user` выше. |
| `opencode mcp list` не показывает github или пишет disconnected | Проверьте путь к бинарнику в `opencode.jsonc`, обёртку `github-mcp.cmd` и наличие пользовательской переменной. Если в конфиге `{env:GITHUB_PERSONAL_ACCESS_TOKEN}` вместо обёртки — перезапустите сервис OpenCode. |
| Push в `main` отклонён (`protected branch`, `Changes must be made through a pull request`) | Вы на `main`. Создайте ветку/worktree и откройте PR — так правило и должно работать. |
| Ветка отстала от `main` | `git fetch origin`, `git rebase origin/main`; `git push --force-with-lease`. |
| `test` красный | Запустите локально `npx -y node@22 scripts/run-tests.mjs`, `npm run verify`, `npm run verify:services`; почините и запушьте. |
| `pr-lint` красный | Прочитайте список ошибок: формат заголовка, scope `#N`, имя ветки, нет `Closes #N`, issue закрыта или не найдена. Поправьте заголовок/тело или ветку. |
| Не получается добавить checks в ruleset | Workflow ещё ни разу не отработал на PR. Откройте первый PR, дождитесь CI, добавьте `test` и `pr-lint`. |
| npm пишет `Unknown cli config "--title"` | npm 11 считает флаги своей настройкой. Запускайте `node scripts/check-pr.mjs --title …` напрямую или задайте переменные `PR_TITLE`/`PR_HEAD_REF`/`PR_BODY`. |

## Кратко

| Что | Команда |
|---|---|
| Начать | `git worktree add ../auto-job-search-worktrees/<slug> -b <type>/<N>-<slug> main` |
| Тесты (Node 22) | `npx -y node@22 scripts/run-tests.mjs` |
| Проверка данных | `npm run verify` |
| Проверка сервисов | `npm run verify:services` |
| Проверить PR локально | `node scripts/check-pr.mjs --title "…" --branch "…" --body "Closes #7"` |
| Push | `git push -u origin <type>/<N>-<slug>` |
| Merge | GitHub MCP `merge_pull_request`, `merge_method: squash` |
| Уборка | `git worktree remove …`, `git branch -D …` |
