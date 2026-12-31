# Фонотека

Playlist browser built with Next.js, TypeScript, TanStack Query, Tailwind, Drizzle and Neon PostgreSQL. Browsing and search require no visitor login.

## Run locally

Use Node 24 and run `npm ci`. Create an ignored `.env` in the project root with `NEON_CONN_STRING`, `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`. Keep all three server-side. Run `npm run dev` and open http://localhost:3000.

## Optional Telegram login

Set `TG_CLIENT_ID` and `TG_CLIENT_SECRET` from BotFather's Login Widget in the ignored `.env`. For local testing, set `APP_URL=http://127.0.0.1:3210` and register `http://127.0.0.1:3210/auth/telegram/callback` in BotFather. Run `npm run dev -- -p 3210` and open the exact `APP_URL` so the callback and the app share cookies. Use HTTPS for deployment.

Login requests only `openid profile`. The server verifies Telegram's ID token at login, then issues a random HTTP-only session cookie valid for 30 days. Neon stores only a hash of the session token. Signing out revokes that session. Each sign-in refreshes the name and avatar in Neon using the verified Telegram subject. A unique case-insensitive match between the current Telegram username and an imported member links the two once. Username changes cannot transfer an existing link. A recycled username can still claim an unlinked member, so check the imported handles before enabling sign-in.

Signed-in users can like tracks and comment on tracks or playlists. Linked users can also mark tracks as listened to. Activity follows the track ID across playlists. Bulk marking fills gaps and bulk removal clears only indirect marks on the playlist's tracks. Playlist titles, membership, and track order remain read-only.

Open your name or the mobile profile tab to visit `/profile`. Listening and like percentages use distinct track IDs across the library. Listening counts separate individual marks from playlist marks. Playback alone creates no marks. The likes and comments lists link to playlist entries with `#track-<entryId>` or open a discussion at `#comment-<commentId>`.

Listening, likes and comments start private. Choose a default audience for each category in the profile. For each track, likes and comments can independently follow the default, stay private, or be public to everyone including guests. Explicit choices apply across playlists and to future activity, even after the default changes. Each comment can also have its own audience. A track comment inherits from the track and a playlist comment inherits from the profile. Explicitly private or public comments keep their audience across changes to either default. Open the exception count in the profile and choose «По умолчанию» on a track or comment to restore inheritance. The server filters activity for each viewer and only sends exceptions to their author.

## Database

- Run `npm run db:migrate` to apply checked-in migrations. After changing db/schema.ts, use `npm run db:generate` and review the SQL first.
- On a fresh database run `npm run db:import`. The importer reads data/playlists.csv for membership, order and credits, the individual exports in data/csv for album names, playlist names and ISRCs, and data/cache.json for fallback artwork. These files are migration fixtures only.
- The initial inserts run in a single transaction. With existing members the importer verifies the original snapshot and only fills missing artwork. It never resets or synchronizes edited playlists.
- Run `npm run db:links` after importing to attach the verified Spotify IDs, cover URLs and slugs from data/links.json. The UI shows each member's first playlist at /playlists/[slug]. Use /search for global search. Identical Spotify track IDs share one track. Artist names and album titles with primary artist are provisional identities from the exports.

## Spotify

The server uses client credentials for catalog requests. Only Spotify IDs already in the database can be requested. Opening a playlist loads up to 50 tracks per batch. Successful metadata is cached in Neon for 24 hours and expired records are removed on subsequent catalog access. Spotify rate limits persist in provider_limits across restarts. While paused the app uses available cached metadata and imported album names and images. No background sync or Spotify user login is required.

Run `npm run spotify:check` to check one track through the same cache and cooldown. Playback uses Spotify embeds, YouTube or local audio under data/files. YouTube video search depends on external page markup.

## Checks

Run `npm run build`, `npm run typecheck`, then `npm test`. Playwright uses the migrated snapshot and mocks external music requests. Install Chromium with `npx playwright install chromium` or set CHROME to an existing executable.

## Совпадения

Visit `/matches` for collection statistics, `/matches/matrix` for the pairwise matrix, and `/matches/ilya` for an individual ranking. Compare two playlists at `/matches/ilya/sasha` or a group at `/matches/ilya?with=sasha,seva,polina&mode=all`. The group default includes matches between any two selected playlists.

The comparison index uses imported titles and primary artist credits, independent of live metadata. It groups spelling variants and some editions using the normalization rules in lib/music.ts. This can merge distinct recordings. Similarity is the size of the intersection of primary artist sets divided by the size of their union. Directional percentages use the corresponding playlist's artist count. Discovery lists tracks exclusive to the second playlist by artists in the first.

## Вкусы

После миграции и импорта коллекции выполните `npm run db:features` для заполнения таблицы `audio_features`. Скрипт отправляет в ReccoBeats только идентификаторы треков Spotify и коды ISRC партиями до 40 штук. Повторный запуск запрашивает только пропуски. Для работы с сохранённым массивом записей из поля `content` можно выполнить `npm run db:features -- /path/to/records.json`. Скрипт пропускает неполные характеристики, конфликты идентификаторов и неоднозначные совпадения по ISRC. При ошибке сервиса импорт останавливается до записи в базу. После ответа 429 дождитесь указанного в Retry-After срока перед повторным запуском.

Вкладка «Вкусы» открывает профиль (`/matches/ilya?view=taste`), сравнение двух плейлистов (`/matches/ilya/dasha?view=taste`) или рейтинг выбранной группы (`/matches/ilya?with=sasha,seva&view=taste`). Матрица доступна по адресу `/matches/matrix?metric=taste`. Обработчик `/taste` читает данные из Neon, без запросов к музыкальным сервисам. Оценка относится к подборке треков и не использует действия посетителей.

Для каждой композиции берём первую версию с данными. Нужны хотя бы пять композиций и покрытие от 50%. Для каждого из семи признаков распределяем вес трека между двумя соседними точками шкалы с шагом 0,2 (для темпа — 20 BPM в диапазоне 50–210). Оценка — взвешенная сумма пересечений нормированных распределений. Веса заданы в `lib/taste.ts`. Близость трека к профилю определяем по взвешенной сумме абсолютных отклонений от средних значений и медианного темпа. Разнообразие — удвоенное среднее отклонение по этой шкале. Рекомендации исключают все композиции первого плейлиста, включая версии без характеристик.

Перед публикацией проверьте права на данные. По [условиям ReccoBeats](https://reccobeats.com/docs/documentation/terms-of-service) характеристики по идентификаторам поступают из Spotify. [Правила Spotify](https://developer.spotify.com/personal/documentation/policy) ограничивают анализ контента.

## Жанры

В разделе «Совпадения → Вкусы → Жанры» доступны профиль со средним по остальным плейлистам (`/matches/ilya?view=genres`), пара (`/matches/ilya/dasha?view=genres`), группа (`/matches/ilya?with=sasha,seva&view=genres`) и матрица (`/matches/matrix?metric=genres`). В раскрытом списке жанра можно выбрать исходный тег и послушать треки. Обработчик `/genres` читает только Neon.

После миграции и импорта коллекции запустите `npm run db:genres`. Для проверки без изменения базы добавьте `-- --dry-run`. Скрипт сохраняет ответы сервисов в игнорируемом каталоге `.genre-cache/` (путь задаёт `GENRE_CACHE`). Повторный запуск использует кэш и запрашивает только недостающие ответы для треков без классификации. Режим `-- --offline` пересчитывает жанры по кэшу без запросов к музыкальным сервисам. В обоих режимах сохраняются предыдущие результаты, если новых данных нет или их надёжность ниже.

- Для MusicBrainz и Deezer отправляем ISRC. Сверяем название и исполнителя с учётом вариантов написания в `lib/music.ts`. Эти варианты используются только для поиска жанров.
- В MusicBrainz берём до четырёх жанровых тегов записи с положительными голосами и не менее трети голосов лидера. При отсутствии подходящих тегов проверяем жанры альбома Deezer. Требуем совпадения названия альбома и исключаем сборники с метками саундтреков.
- Оставшиеся песни ищем в американском каталоге iTunes по названию и исполнителю. Среди совпадений предпочитаем нужный альбом. Если жанры расходятся, результат пропускаем. Поиск идёт последовательно с паузой между запросами и может занять несколько минут.
- Среди доступных результатов выше всего оцениваем совпадение записи MusicBrainz, затем песни iTunes, затем альбома Deezer. Это оценка способа сопоставления. Даже у точной записи жанры могут быть спорными. Исходные теги сохраняются в `track_genres`, правила их группировки находятся в `scripts/genre-match.ts`.

Профиль строим при наличии жанров хотя бы у пяти композиций и у 50% плейлиста. Из повторов берём версию с наиболее надёжным источником. Каждая композиция даёт один голос, разделённый поровну между разными жанровыми группами. Неизвестные жанры исключаем из знаменателя. Оценка пары — сумма меньших долей по всем группам, от 0 до 100%. Каждый плейлист с профилем имеет одинаковый вес при расчёте среднего.

## Telegram announcements

For a user-facing release, prepend one entry to `CHANGELOG.md` with a heading like `## 0.12.1 · Новые плейлисты`. Follow it with a Russian list using one relevant emoji as the bullet for each feature or fix. Leave a blank line before each item. Only the first entry is sent, with an «Открыть Фонотеку» button linking to the live app.

Choose the version when writing the entry. Count the original «Личный профиль и приватность» announcement as 0.11.1. Each new feature announcement increments the minor number and resets the patch to 1. Small fixes alone bump the patch. Maintenance deployments without an announcement leave the changelog and version unchanged.

Preview with `node scripts/announce.mjs` and run the offline tests with `node --test scripts/announce.test.mjs`.

Use the bot's API token (`TG_API_TOKEN`) and the negative group ID (`TG_CHAT_ID`) in the ignored root `.env`. For a forum topic, also set `TG_THREAD_ID`. Run `node --env-file=.env scripts/announce.mjs --check` to verify the target without sending anything. No webhook or command handler is required. An explicit local `--send` sends to that group every time and bypasses the workflow's duplicate check.

For GitHub Actions, configure the same values as Actions secrets. Run **Telegram announcements** on main without the publish option to preview. Publishing requires a successful Vercel status on the current main commit. After validating the destination, set the Actions variable `TG_AUTO_ANNOUNCE=true` to enable automatic posts. The workflow records delivery on the most recent commit that changed `CHANGELOG.md`. Any edit to that file makes the top entry eligible again. After an interrupted or failed send, check the chat before manually retrying with the publish option.

## Тексты

Вкладка «Совпадения → Тексты» показывает топ-10 слов плейлиста и пересечения с остальными (`/matches/ilya?view=words`), пару (`/matches/ilya/dasha?view=words`) или группу (`/matches/ilya?with=sasha,seva&view=words`). Над списком для одного или двух плейлистов появилось облако слов. Размер зависит от доли песен со словом, для пары берём среднее двух долей. Нейтральный цвет означает, что меньшая доля составляет хотя бы 80% от большей. Для пары показываем слова из обоих топов одним списком по убыванию разницы в долях песен с этим словом. Для каждого плейлиста учитываем только композиции с текстом. Матрица слов находится в «Совпадения → Матрица → Слова» (`/matches/matrix?metric=words`). При переходе из «Текстов» сохраняется выбранная пара или группа. Обработчик `/words` читает только Neon.

После миграции и импорта коллекции запустите `npm run db:words`. Скрипт ищет тексты в [LRCLIB](https://lrclib.net/) по названию и исполнителю, по одному запросу в секунду. Первый запуск может занять больше получаса. Ответы сохраняются в игнорируемом каталоге `.lyrics-cache/` (путь задаёт `LYRICS_CACHE`), повторный запуск запрашивает только недостающие. Для проверки без записи в базу добавьте `-- --dry-run`, для пересчёта по кэшу без запросов — `-- --offline`. В таблицу `track_words` попадают только слова и их количество. Сами тексты защищены авторским правом, не добавляйте кэш в репозиторий.

- Одинаковые строки внутри песни считаем один раз, поэтому повторы припева не влияют на счёт. Слово засчитываем один раз на строку. Версии одной композиции в плейлисте считаем как одну.
- Служебные слова, междометия и самые общие глаголы пропускаем. Формы слова объединяем по упрощённым правилам. Списки и исключения для русского и английского находятся в `lib/lexicon.ts`, для японского, корейского и китайского — в `lib/cjk.ts`. После их изменения запустите `npm run db:words -- --offline`.
- Японский и китайский текст делит на слова `Intl.Segmenter`. В японском берём слова с иероглифами и катаканой, у корейских слов отбрасываем частицы. Слова разных языков с одним значением не объединяем. Перевод рядом со словом берём из `lib/glosses.ts`. Если в топ попало слово без перевода, добавьте его туда.

Топ строим при наличии слов хотя бы у пяти композиций и у 50% плейлиста.
