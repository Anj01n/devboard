# Деплой DevBoard: Neon + Render + Vercel

Пошаговая инструкция для первого деплоя и проверка, что прод работает так, как задумано.
Все сервисы — на бесплатных тарифах.

## Как устроен прод

```mermaid
flowchart LR
  B[Браузер] -- "HTML, JS, /api/*<br/>(один origin)" --> V[Vercel<br/>статика + rewrite /api]
  V -- "/api/* проксируется" --> R[Render<br/>Express + Socket.IO]
  B -- "WebSocket напрямую<br/>(VITE_SOCKET_URL)" --> R
  R -- "pooled-соединение" --> N[(Neon<br/>PostgreSQL)]
```

Три решения, на которых всё держится:

1. **REST идёт через прокси Vercel** (`web/vercel.json` → rewrite `/api/*`). Для браузера API
   живёт на том же домене, что и фронт, поэтому refresh-cookie — **first-party**:
   `SameSite=Lax`, `Secure`, `HttpOnly`, `Path=/api/auth`. Кросс-доменная cookie
   (`SameSite=None`) блокируется Safari и режимами защиты от трекинга, и пользователя
   выкидывало бы после каждой перезагрузки.
2. **WebSocket идёт напрямую на Render** (`VITE_SOCKET_URL`): rewrite Vercel не проксирует
   upgrade-запросы. Cookie сокету не нужна: access-токен передаётся в handshake, поэтому
   кросс-доменное соединение здесь ничего не ломает. Нужен только CORS: `CLIENT_ORIGIN` на
   Render должен в точности совпадать с адресом фронта.
3. **Деплой делает GitHub Actions, а не платформы.** На push в `main` сначала проходят
   lint/typecheck/тесты/build, затем джоба `deploy`: дергает deploy hook Render с `ref=<sha>`,
   ждёт, пока `/health` отдаст этот же коммит (миграции применяются при старте), и только
   потом выкладывает фронт на Vercel. Автодеплой из Git выключен у обоих
   (`autoDeployTrigger: 'off'` в `render.yaml`, `git.deploymentEnabled: false` в `vercel.json`).

Почему Neon, а не Postgres на Render: бесплатная база Render удаляется через 30 дней,
бесплатная база Neon — нет.

---

## Шаг 1. Neon (база)

1. https://console.neon.tech → **New project**. Регион **AWS Europe Central 1 (Frankfurt)** —
   тот же, что у Render (`region: frankfurt` в `render.yaml`): каждая лишняя граница
   регионов добавляет задержку к каждому запросу.
2. Postgres 16 или новее, имя базы — например `devboard`.
3. **Connect** → скопируйте две строки подключения:
   - **Pooled** (переключатель _Connection pooling_ включён, в хосте есть `-pooler`) → это
     будет `DATABASE_URL`, через него ходит приложение.
   - **Direct** (pooling выключен) → это `DIRECT_URL`, только для `prisma migrate deploy`.
     Миграции берут advisory lock, а пулер в режиме transaction его не удерживает.
     Обе строки должны заканчиваться на `?sslmode=require`.

Таблицы создавать не нужно: их создаст `prisma migrate deploy` при первом старте API.

## Шаг 2. Render (API)

1. https://dashboard.render.com → **New → Blueprint** → подключите GitHub-репозиторий
   `devboard`. Render найдёт `render.yaml` в корне.
2. Он спросит значения с `sync: false`:
   - `DATABASE_URL` — pooled-строка Neon;
   - `DIRECT_URL` — direct-строка Neon;
   - `CLIENT_ORIGIN` — адрес фронта на Vercel. Пока его нет, впишите тот, который
     планируете (например `https://devboard.vercel.app`) — на шаге 4 вернёмся и поправим.
     Без слеша в конце.
     `JWT_ACCESS_SECRET` и `JWT_REFRESH_SECRET` Render сгенерирует сам (`generateValue: true`).
3. **Apply**. Первый деплой запустится сразу. В логах должно быть:
   - `npm ci --include=dev && npm run build` без ошибок;
   - `All migrations have been successfully applied.` (или `No pending migrations to apply.`);
   - `API listening on http://localhost:10000 [production]`.
4. Запишите адрес сервиса из шапки (например `https://devboard-api.onrender.com`).
   Если имя `devboard-api` было занято, Render добавит суффикс — тогда этот адрес надо
   вписать в `web/vercel.json` (поле `destination` у rewrite `/api/:path*`) и закоммитить.
5. Проверка: откройте `https://<api>/health` → `{"status":"ok", ..., "commit":"<sha>"}`.
6. **Settings → Deploy Hook** → скопируйте URL (`https://api.render.com/deploy/srv-...?key=...`).
   Это секрет: с ним кто угодно может запустить деплой.

## Шаг 3. Vercel (фронт)

Проект создаётся через CLI из папки `web/`: так тот же путь использует CI.

```bash
cd web
npx vercel@68 login
npx vercel@68 link          # Create new project → имя devboard, остальное по умолчанию
```

`link` создаст `web/.vercel/project.json` (он в `.gitignore`) — в нём `orgId` и `projectId`,
они понадобятся на шаге 5.

Переменные окружения (Production). Они не секретные — `VITE_*` попадают в бандл:

```bash
npx vercel@68 env add VITE_API_URL production      # значение: /
npx vercel@68 env add VITE_SOCKET_URL production   # значение: https://<api>.onrender.com
```

- `VITE_API_URL=/` — HTTP идёт на тот же домен, Vercel проксирует его на Render.
- `VITE_SOCKET_URL` — прямой адрес Render, без слеша в конце. Если его забыть, приложение
  не стартует и покажет «DevBoard cannot start: VITE_SOCKET_URL is not set» — это сделано
  специально, чтобы не получить тихо сломанный real-time.

Первый деплой вручную, чтобы получить production-домен:

```bash
npx vercel@68 --prod
```

Vercel выведет адрес, например `https://devboard.vercel.app` (или `devboard-<scope>.vercel.app`,
если имя занято). Этот адрес — **единственный** правильный адрес приложения: preview-ссылки
вида `devboard-abc123.vercel.app` не совпадут с `CLIENT_ORIGIN`, и на них не будет real-time.

## Шаг 4. Связать фронт и API

1. Render → сервис → **Environment** → `CLIENT_ORIGIN` = production-адрес Vercel из шага 3,
   точно, со схемой и без слеша. **Save, rebuild, and deploy**.
2. Если адрес API отличается от `https://devboard-api.onrender.com` — убедитесь, что
   `web/vercel.json` исправлен (шаг 2.4).

## Шаг 5. GitHub: секреты и защита main

Repo → **Settings → Environments → New environment** → `production`.

- **Deployment branches**: _Selected branches_ → `main`. Секреты окружения получат только
  джобы, запущенные из `main`; workflow из чужого PR их не увидит.
- **Environment secrets**:

  | Имя                      | Откуда                                                           |
  | ------------------------ | ---------------------------------------------------------------- |
  | `RENDER_DEPLOY_HOOK_URL` | Render → Settings → Deploy Hook                                  |
  | `VERCEL_TOKEN`           | https://vercel.com/account/tokens → Create (scope — ваш аккаунт) |
  | `VERCEL_ORG_ID`          | `web/.vercel/project.json` → `orgId`                             |
  | `VERCEL_PROJECT_ID`      | `web/.vercel/project.json` → `projectId`                         |

- **Environment variables**:

  | Имя       | Значение                                 |
  | --------- | ---------------------------------------- |
  | `API_URL` | `https://<api>.onrender.com` (без слеша) |
  | `APP_URL` | `https://<app>.vercel.app` (без слеша)   |

Затем **Settings → Branches → Add rule** (или Rulesets) для `main`:
_Require a pull request before merging_ + _Require status checks to pass_ →
`Server — lint, typecheck, test, build` и `Web — lint, typecheck, test, build`
(они появятся в списке после первого запуска CI).

## Шаг 6. Первый деплой через пайплайн

1. Закоммитьте правки (если меняли `vercel.json`) и запушьте в `main`.
2. GitHub → **Actions** → запуск `CI`. Ожидаемо:
   - `Server` и `Web` зелёные. В логе `Server` **нет** строки про SKIPPED-тесты: в CI
     настоящий Postgres, и тест параллельного refresh действительно выполняется;
   - `Deploy`: `Trigger the Render deploy` → `Wait for the API to serve this commit`
     (несколько строк `Attempt N`, затем `API is live on <sha>`, обычно 3–6 минут) →
     `Deploy the web app to Vercel` → `Smoke-test the /api proxy` с `-> 401`.
3. В README замените `https://YOUR-APP.vercel.app` на настоящий адрес.

---

## Проверка на проде

Выполняйте после первого деплоя и после любых изменений в auth, cookie, CORS или конфиге.
Каждая проверка — что сделать и что именно должно получиться.

### 0. Базовая связность

```bash
curl https://<api>.onrender.com/health
# {"status":"ok","uptime":...,"commit":"<sha последнего коммита в main>"}

curl -i -X POST https://<app>.vercel.app/api/auth/refresh
# HTTP/2 401 — запрос дошёл через прокси Vercel до API
```

404 от Vercel вместо 401 — rewrite указывает не туда (`web/vercel.json`).
`ROUTER_EXTERNAL_TARGET_ERROR` — Render не ответил за 120 секунд (см. проверку 3).

### 1. Перезагрузка не выкидывает (first-party cookie)

1. Откройте `https://<app>.vercel.app`, зарегистрируйтесь, создайте доску.
2. DevTools → **Application → Cookies → `https://<app>.vercel.app`**. Должна быть
   `devboard_refresh`:
   - домен — **vercel.app-адрес**, а не `onrender.com`;
   - `HttpOnly` ✓, `Secure` ✓, `SameSite` = `Lax`, `Path` = `/api/auth`.
3. DevTools → **Network**, нажмите **F5** на странице доски:
   - запрос `POST /api/auth/refresh` уходит на `<app>.vercel.app` (не на onrender.com),
     статус **200**, **нет** preflight-запроса `OPTIONS` — запрос same-origin;
   - вы остаётесь на доске, логина нет.
4. Повторите в окне, где сторонние cookie заблокированы: Chrome Incognito (блокирует их
   по умолчанию), Firefox со Strict-защитой, Safari. Результат должен быть тот же. Именно
   здесь сломалась бы кросс-доменная cookie.
5. Откройте доску во второй вкладке, затем F5 в обеих одновременно — обе остаются
   залогинены (refresh сериализуется Web Lock'ом между вкладками).

Если после F5 выкидывает на логин:

- cookie лежит на `onrender.com` → фронт собран с абсолютным `VITE_API_URL`; должно быть `/`;
- cookie нет вовсе → проверьте, что открыт `https://`, а не `http://` (`Secure`);
- refresh отвечает 401 → посмотрите тело ответа: возможно, сработала защита от повторного
  использования токена (ответ `Refresh token reuse detected`), это значит, что две параллельные refresh-попытки
  ушли с одной cookie.

### 2. Real-time между двумя клиентами (VITE_SOCKET_URL)

Нужны два разных пользователя в двух изолированных окнах (обычное окно + Incognito, или
два браузера) — у них разные cookie.

1. Окно A: пользователь A создаёт доску, **Members → Invite** по email пользователя B
   (B должен быть уже зарегистрирован).
2. Окно B: обновите страницу (о том, что его добавили, B не получает события) — доска
   появилась в списке, откройте её.
3. В обоих окнах DevTools → **Network → WS**: соединение
   `wss://<api>.onrender.com/socket.io/?EIO=4&transport=websocket`, статус **101**.
   Индикатор **Live** в шапке доски — зелёный.
4. Окно A: перетащите карточку в другую колонку, создайте карточку, переименуйте колонку.
   Окно B: изменения появляются **без перезагрузки**, за доли секунды.
5. То же в обратную сторону, из B в A.
6. Окно A: удалите B из участников. Окно B: без перезагрузки доска пропадает из списка, а
   вместо неё открывается экран «не найдено» (событие `board:access-revoked` в личную
   комнату пользователя).

Если real-time не работает:

- WS-запрос идёт на `<app>.vercel.app` → `VITE_SOCKET_URL` не задан на момент сборки.
  `VITE_*` вшиваются при build: после изменения переменной нужен новый деплой фронта;
- в консоли `CORS ... socket.io/?EIO=4&transport=polling` → `CLIENT_ORIGIN` на Render не
  совпадает с адресом в адресной строке (слеш в конце, `www`, preview-домен);
- `Missing access token` / `Invalid or expired access token` в ответе handshake →
  проблема с сессией, сначала пройдите проверку 1.

### 3. Холодный старт Render

Бесплатный сервис Render засыпает после 15 минут без входящих HTTP-запросов и
WebSocket-сообщений и просыпается около минуты. Нужно убедиться, что первый запрос после
сна ждёт, а не разлогинивает.

1. Залогиньтесь, закройте все вкладки с приложением и не трогайте его **20 минут**.
   (В Render → Events/Logs должно появиться сообщение о том, что инстанс остановлен.)
2. Откройте `https://<app>.vercel.app/` с открытой вкладкой Network.
3. Ожидаемо:
   - экран **«Restoring your session…»** держится до ~60 секунд;
   - `POST /api/auth/refresh` висит в pending всё это время и завершается **200**
     (прокси Vercel ждёт ответа до 120 секунд, Render держит запрос, пока поднимает инстанс);
   - затем открывается список досок — **без** экрана логина;
   - WebSocket подключается после (`101`), индикатор Live становится зелёным.
4. В логах Render на этом старте снова видно `prisma migrate deploy` → `No pending
migrations` — это несколько секунд из времени холодного старта.

Если вместо этого показан экран логина: refresh не дождался ответа (504 от Vercel или
обрыв сети). Сессия при этом **не** потеряна — cookie на месте, и после F5, когда API
уже проснулся, пользователь снова внутри. Клиент намеренно не считает 5xx/сетевую ошибку
окончанием сессии; разлогинивает только 401.

---

## Повседневная работа

- **Изменение кода**: PR → CI зелёный → merge в `main` → деплой сам.
- **Миграции**: `npx prisma migrate dev --name ...` локально, коммит папки миграции.
  На проде их применит `migrate deploy` при старте. API выкатывается раньше фронта, но
  старый фронт какое-то время работает с новым API — меняйте схему по схеме
  expand → migrate → contract (сначала добавить, потом перестать использовать, потом удалить).
- **Откат**: Render → Events → предыдущий деплой → **Rollback**; Vercel → Deployments →
  предыдущий → **Promote to Production**. Миграции не откатываются — для этого нужна новая
  миграция.
- **Логи**: Render → Logs (API), Vercel → Logs (прокси и статика), Neon → Monitoring.

## Частые ошибки

| Симптом                                                | Причина                                        | Решение                                                            |
| ------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------------ |
| «DevBoard cannot start: VITE_API_URL is not set»       | переменные не заданы в Vercel на момент сборки | `vercel env add ...`, затем новый деплой                           |
| Render: `Invalid environment variables: CLIENT_ORIGIN` | значение не URL                                | полный адрес со схемой: `https://...`                              |
| Render: `P1001 Can't reach database server`            | неверная строка Neon или нет `sslmode=require` | скопировать заново из Neon → Connect                               |
| Миграция висит на `advisory lock`                      | `DIRECT_URL` указывает на `-pooler`            | direct-строка без `-pooler`                                        |
| Deploy: `404` от deploy hook                           | Render не видит коммит `ref`                   | проверить, что сервис подключён к этому репозиторию и ветке `main` |
| Deploy: `API did not come up`                          | сборка или старт упали                         | Render → Events → лог неудачного деплоя                            |
| Smoke-test: не 401                                     | `vercel.json` указывает на другой адрес API    | поправить `destination`, закоммитить                               |
