# Разработка Coddy for Browser

Как собрать, проверить и выпустить расширение. Что оно делает и как им пользоваться, описано в [README](README.ru.md).

[English version](CONTRIBUTING.md)

## Разработка

```bash
npm test                      # модульные тесты, только Node
npm run build                 # dist/chrome, dist/firefox, dist/chrome-mobile, dist/safari и ZIP
npm ci                        # один раз: Playwright, Puppeteer и web-ext тех версий, что закреплены в package-lock.json
npx playwright install chromium
npm run e2e                   # сборка для Chrome в настоящем Chromium против имитации Coddy
npm run e2e:firefox           # сборка для Firefox в настоящем Firefox против той же имитации
npm run security              # проверки безопасности из CI (нужны Docker или сами сканеры и npm ci)
```

`npm run build:chrome-mobile` собирает Android Chromium отдельно. `npm run build:safari` на Mac с Xcode создаёт
`dist/apple/Coddy for Browser/Coddy for Browser.xcodeproj` для macOS и iOS. Команда `npm run archive:safari` экспортирует
новый проект вместе с ресурсами и собирает оба приложения из этого архива без подписи. Локальный проект и
настройки подписи не меняются.

Иконки рисует `npm run icons` (нужен Playwright) из `src/icons/icon-small.svg` (16 и 32 px, плитка на всю иконку) и
`src/icons/icon.svg` (48 и 128 px, с полями, которых просят магазины).

`CODDY_BROWSER_PATH` указывает прогону в Chromium на установленный браузер вместо Chromium из Playwright, например
Google Chrome или Яндекс Браузер. Такой браузер получает расширение через протокол DevTools, потому что брендовые
браузеры игнорируют `--load-extension`. `CODDY_FIREFOX_PATH` задаёт Firefox для прогона в Firefox,
`CODDY_SCREENSHOT_DIR` собирает скриншоты страниц расширения.

При каждом пул-реквесте и пуше в `main` [CI](.github/workflows/ci.yaml) запускает модульные и сквозные проверки и
сохраняет пакеты Chrome, Firefox и Chrome Mobile, собранные на Ubuntu. Автоматическая сборка для Safari временно
приостановлена: ZIP с ресурсами Safari и три архива Xcode собираются, только пока переменная репозитория `BUILD_SAFARI`
равна `true` (Settings, Secrets and variables, Actions или `gh variable set BUILD_SAFARI --body true`). Локальные
команды выше не меняются.

Скриншоты для README лежат в `docs/screenshots/` и называются `<что>-<тема>-<ширина>.png`. Если у картинки есть файлы
`dark` и `light`, README показывает тот, что совпадает с цветовой схемой читателя.

## Проверки безопасности

Пул-реквест проверяется до слияния, а `main` ещё и раз в неделю. Проверок две:

- [security.yaml](.github/workflows/security.yaml) запускает `scripts/security-scan.sh`, тот же скрипт, что и
  `npm run security` у разработчика. В нём trivy (уязвимые пакеты из `package-lock.json` вместе с инструментами
  разработки, закоммиченные секреты, ошибки конфигурации), semgrep (правила для JavaScript, секретов и GitHub Actions по
  расширению, скриптам и тестам), zizmor (воркфлоу - выражения, которыми управляет пул-реквест, незакреплённые
  действия, опасные триггеры) и `web-ext lint`, валидатор, которым addons.mozilla.org проверяет каждую отправку, по
  свежей сборке для Firefox;
- [codeql.yaml](.github/workflows/codeql.yaml) прогоняет запросы безопасности CodeQL по JavaScript и воркфлоу.

Проверка падает, если trivy нашёл что-то уровня HIGH и выше, semgrep - уровня WARNING и выше, zizmor - что угодно, а
валидатор - ошибку. Пороги меняют `SEC_FAIL_TRIVY`, `SEC_FAIL_SEMGREP`, `SEC_FAIL_ZIZMOR` и `SEC_FAIL_AMO`, все
настройки перечислены в заголовке скрипта. Отчёты складываются в `dist/security/`, а находки доверенных прогонов
уходят в code scanning. Каждый сканер запускается из своего бинарника в `PATH` или из образа, закреплённого по
дайджесту, поэтому локально нужен Docker или сами сканеры, а для web-ext ещё `npm ci`. Принятая находка trivy
записывается в `.trivyignore.yaml` с обоснованием и сроком, находка semgrep гасится на месте комментарием `nosemgrep`
с причиной.

Пул-реквест из форка работает с токеном только на чтение и без секретов репозитория. Ключи магазинов нужны только
заданиям релиза, а они запускаются на `main`. Каждое действие закреплено на коммите, ни один checkout не оставляет
учётных данных в `.git`, а инструменты ставятся из `package-lock.json` без install-скриптов.

## Релизы

Слияние пул-реквеста в `main` выпускает релиз, если переменная репозитория `RELEASE_ON_MERGE` равна `true`. Пока она не
включена, слияние ничего не выпускает. [tag-on-merge.yaml](.github/workflows/tag-on-merge.yaml) ставит на коммит слияния
тег следующей версии. Это следующий патч после самого нового тега `X.Y.Z` или версия из `package.json`, если она выше,
поэтому минорную или мажорную версию пул-реквест поднимает правкой `package.json`. Затем
[release.yaml](.github/workflows/release.yaml) собирает эту версию в манифесты, прикрепляет пакеты к релизу на
GitHub и отправляет их в Chrome Web Store и на addons.mozilla.org, если публикация туда включена, а магазины публикуют
версию после своей проверки. Как и в CI, в сборке релиза нет пакетов Safari, пока `BUILD_SAFARI` не равна `true`.
Прямой пуш в `main` ничего не выпускает. Мердж или пуш, затрагивающий только `.github/workflows/**`, `README*.md`,
`CONTRIBUTING*.md`, `tests/**`, `scripts/release-notes.mjs` или `scripts/security-scan.sh`, тоже пропускает
автоматическое проставление тега, потому что такой релиз опубликовал бы расширение, идентичное уже лежащему в
магазинах. Ручной запуск не меняется: **Run workflow** у *Tag release on merge* ставит тег на вершину `main` и
выпускает его независимо от переменной и от фильтра путей, а с указанным тегом выпускает этот тег заново.

Что изменилось в версии, записано в её разделе [CHANGELOG.md](CHANGELOG.md). Релиз на GitHub показывает его как "What
changed", а addons.mozilla.org как заметки к версии. Пул-реквест, который меняет расширение, поднимает `package.json` до
своей версии и дописывает свои строки под `## <версия>`. Юнит-тесты падают, пока у версии из `package.json` нет раздела.

Пакеты собирает одно задание, а релиз на GitHub и каждый магазин выпускаются отдельными заданиями из этих пакетов.
Упавшее задание перезапускается само по себе (**Re-run failed jobs** или перезапуск этого задания), а задание магазина
пропускает версию, которая в магазине уже есть. Так недоделанный релиз доводится до конца, и то, что уже прошло, не
трогается.

Публикацию в магазин включает переменная репозитория `CWS_PUBLISH` или `AMO_PUBLISH` со значением `true` (Settings,
Secrets and variables, Actions или `gh variable set AMO_PUBLISH --body true`). Пока она не включена, задание этого
магазина пропускается, релиз выходит без него, и в заметках к релизу магазин не упоминается. Кроме того, каждый магазин
нужно один раз настроить. Пока это не сделано, его задание пишет, чего не хватает, и релиз выходит без этого магазина.

- **Chrome Web Store** (`scripts/publish-chrome.mjs`, API v2). Зарегистрируйтесь как разработчик, создайте элемент,
  вручную загрузив первый пакет в панели разработчика, и заполните в нём вкладки с описанием для магазина и
  конфиденциальностью. Затем включите Chrome Web Store API в проекте Google Cloud, создайте OAuth-клиент и получите
  refresh token для области `https://www.googleapis.com/auth/chromewebstore`, как описано в
  [Use the Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api). Репозиторию нужны секреты
  `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET` и `CWS_REFRESH_TOKEN` и переменные `CWS_PUBLISHER_ID` (Publisher, Settings в
  панели) и `CWS_EXTENSION_ID` (id элемента). Вкладка Test instructions объясняет ревьюерам, как проверить
  расширение без сервера Coddy. Поля Username и Password остаются пустыми, а в Additional instructions вручную
  вставляется `cws/test-instructions.txt`, потому что в API для этой вкладки поля нет. Юнит-тест следит, чтобы файл
  укладывался в 500 символов вкладки. Яндекс Браузер тоже ставит расширения из Chrome Web Store;
- **addons.mozilla.org** (`scripts/sign.mjs listed`). API-ключ из кабинета разработчика (Tools, Manage API Keys)
  кладётся в секреты `AMO_JWT_ISSUER` и `AMO_JWT_SECRET`. Первая отправка создаёт страницу дополнения с метаданными из
  `amo/metadata.json`. Каждая версия уходит с заметками из ченджлога и с заметками для ревьюеров Mozilla из
  `amo/approval-notes.txt` (что делает дополнение, как проверить его без учётной записи, зачем ему разрешения) и не
  трогает страницу, которую авторы правили на сайте. Каждую версию Mozilla проверяет до публикации.
  `node scripts/sign.mjs unlisted` вместо этого подписывает сборку для самостоятельной раздачи. Номера версий на AMO
  общие для обоих каналов, поэтому одна версия уходит только в один из них.

## Исходники

| Файл | Что делает |
| --- | --- |
| `src/background.js` | Фоновая часть (service worker в Chrome, страница в Firefox) - связка модулей, сообщения боковой панели, окна одобрения и страницы настроек. |
| `src/platform.js` | Какие возможности есть у браузера (боковая панель, сайдбар, отладчик, окна и группы вкладок). |
| `src/panel.js`, `src/frame.js` | Боковая панель с веб-интерфейсом во фрейме, вход по тикету и мост, который даёт ходу его вкладку и забирает тему веб-интерфейса. |
| `src/connection.js` | WebSocket, `initialize`, keepalive и переподключения. |
| `src/rpc.js` | Сторона JSON-RPC 2.0. |
| `src/commands.js` | Каждое действие, о котором просит Coddy, с проверками перед ним. |
| `src/groups.js` | Группы вкладок Coddy и то, какой чат держит какую вкладку. |
| `src/virtualgroups.js` | Группы вкладок, которые расширение ведёт само там, где их нет у браузера (Firefox для Android). |
| `src/approvals.js`, `src/policy.js` | Одобрение сайтов и проверка адресов. |
| `src/access.js` | Доступ к сайтам со стороны самого браузера, который запрашивается в том же клике, что разрешает сайт, и проверяется перед действием. |
| `src/scale.js` | Масштаб интерфейса со страницы настроек: список значений, их проверка и переменная, по которой масштабирует `src/ui.css`. |
| `src/page.js`, `src/input.js`, `src/pageinput.js`, `src/indicator.js` | Что выполняется на странице, ввод через протокол DevTools (Chrome) или через страницу (Firefox), индикатор работы. |
| `scripts/build.mjs` | Сборка для каждого семейства браузеров (манифест Firefox - Manifest V2). |
| `scripts/package-safari.sh` | Проект Xcode приложений Safari, а с `--archive` (`npm run archive:safari`) - ZIP проекта и приложений без подписи. |
| `scripts/next-version.mjs`, `scripts/publish-chrome.mjs`, `scripts/sign.mjs` | Версия следующего релиза, загрузка в Chrome Web Store и отправка на addons.mozilla.org. |
| `scripts/security-scan.sh` | Проверки безопасности для CI и `npm run security`. |

Изменение протокола вносится в оба репозитория, в расширение и в `external/browser` в coddy-agent, вместе со страницей
протокола в том же изменении.
