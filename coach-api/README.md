# FormaOptima: сервер умного бота-тренера

Маленький сервер (Cloudflare Worker) между приложением formaoptima.com/app/ и ИИ Claude.
Ключ ИИ хранится только здесь, в секрете Cloudflare: на сайте его нет, и украсть его со страницы нельзя.

- Бесплатный тариф Cloudflare Workers: 100 000 запросов в день.
- Код без зависимостей (обычный fetch к Claude API), `dist/worker.js` — одна строка ~8 КБ для вставки в редактор Cloudflare.
- Развёрнут 12.12.2026: https://formaoptima-coach.6481112.workers.dev (аккаунт Cloudflare Игоря).
- Модель по умолчанию: Claude Haiku 5.5, около $0,001 за ответ (1000 ответов ≈ $1).
  Смена модели без правки кода: переменная `MODEL` (например `claude-opus-5-5`, около $0,02–0,04 за ответ).
- Бот собирает план только из упражнений, которые приложение передаёт из `app/data.js`.
  Чужие id сервер выбрасывает, приложение проверяет ещё раз.
- Защита: запросы принимаются только с formaoptima.com, лимит 12 вопросов в минуту и 150 в день с одного IP,
  длина сообщений ограничена. Главная страховка — месячный лимит расходов в консоли Anthropic.

## Что сделать Игорю (один раз, ~15 минут)

1. **Ключ ИИ.** Зайти на https://platform.claude.com (аккаунт Anthropic Console, отдельный от claude.ai).
   - Billing: пополнить на $5 (минимум).
   - Limits: поставить месячный лимит расходов, например $20.
   - API keys → Create key, имя `formaoptima-coach`. Ключ скопировать, **никому не присылать, в чат не вставлять**.
2. **Сервер.** Зайти на https://dash.cloudflare.com (бесплатная регистрация).
   - Workers & Pages → Create → Worker → имя `formaoptima-coach` → Deploy.
   - Edit code → удалить всё → вставить содержимое файла `coach-api/dist/worker.js` → Deploy.
   - Settings → Variables and Secrets → Add → тип **Secret**, имя `ANTHROPIC_API_KEY`, значение — ключ из шага 1 → Deploy.
3. Прислать Claude адрес воркера вида `https://formaoptima-coach.<имя>.workers.dev` (он не секретный).
   Claude впишет его в `app/coach.js` (`COACH_API`), и бот на сайте станет умным.

Проверить до этого можно в своём браузере: открыть formaoptima.com/app/, в консоли выполнить
`localStorage['fo-coach-api'] = 'https://formaoptima-coach.<имя>.workers.dev'` и обновить страницу.
Адрес `<воркер>/health` показывает, видит ли сервер ключ.

## Для разработчика

```
npm test          # воркер против поддельного API Claude
npm run build     # dist/worker.js — один файл для вставки в панель Cloudflare
npx wrangler deploy && npx wrangler secret put ANTHROPIC_API_KEY   # вариант через CLI
```

Запрос: `POST /chat {lang, profile, catalog, messages}` → `{reply, plan:{title, items:[{id, dose}]}, goals, inv}`.
Без `COACH_API`, офлайн или при ошибке приложение отвечает встроенным движком (`app/coach.js`): план по цели и месту и частые вопросы.
