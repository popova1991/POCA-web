export const graphqlPageOrder = [
    "graphql_playground",
    "graphql_user_stories",
    "graphql_query_requirements",
    "graphql_schema_requirements",
    "graphql_read_schema",
    "graphql_errors",
    "graphql_self_written",
    "graphql_security",
    "graphql_basics",
    "graphql_dfd",
    "graphql_performance",
    "graphql_versioning",
    "graphql_what_is",
    "graphql_federation",
];

export const graphqlPages = {

    graphql_playground: {
        title: "🧪 GraphQL Playground и Postman: работа с тестированием запросов",
        content: [
            {
                type: "text",
                value: `**Цель:** Научиться осознанно выбирать инструмент и освоить ключевые приёмы тестирования GraphQL-запросов в обоих инструментах.`
            },
            {
                type: "text",
                value: `# 1. Введение: почему для GraphQL нужны специальные инструменты

GraphQL — это не REST. В REST каждый ресурс имеет свой URL, и тестирование сводится к «дёрнуть endpoint и посмотреть ответ». В GraphQL один endpoint (/graphql), а всё разнообразие операций достигается за счёт тела запроса: query, mutation, variables, fragments, directives.

Отсюда — два принципиальных требования к инструменту тестирования GraphQL:
\t•\t**Schema awareness.** Инструмент должен уметь получать схему через introspection и подсказывать доступные поля, аргументы и типы. Без этого написание запросов превращается в угадывание.
\t•\t**Разделение query и variables.** GraphQL-запросы параметризуются через отдельный JSON-объект variables. Инструмент должен предоставлять для этого отдельное поле, а не заставлять вручную склеивать строки.

GraphQL Playground и Postman решают эти задачи по-разному. Playground — это специализированная IDE для исследования схемы, Postman — универсальная платформа для тестирования API, в которую GraphQL встроен как один из протоколов.
**Ключевой вывод:** Playground сильнее в «понять API», Postman сильнее в «автоматизировать проверку API». Опытный аналитик использует оба инструмента на разных этапах.`
            },
            {
                type: "text",
                value: `# 2. GraphQL Playground: среда исследования

## 2.1. Что это и когда использовать

GraphQL Playground — open-source веб-IDE, которая обычно встраивается в GraphQL-сервер и доступна по тому же адресу (часто /graphql или /playground). Она предоставляет:
\t•\tавтодополнение на основе живой схемы;
\t•\tинтерактивную документацию по типам и полям;
\t•\tредактор HTTP-заголовков;
\t•\tвкладки для параллельной работы с несколькими запросами;
\t•\tисторию запросов.

**Когда выбирать Playground:**
\t•\tвы впервые видите API и хотите понять его структуру;
\t•\tнужно быстро проверить гипотезу: «а есть ли поле createdAt у типа Order?»;
\t•\tвы отлаживаете конкретный запрос в изоляции;
\t•\tAPI закрыт корпоративным контуром, и данные не должны покидать инфраструктуру.

**Когда НЕ выбирать Playground:**
\t•\tнужно автоматизировать регрессионные проверки;
\t•\tтребуется сохранять наборы запросов и передавать их команде;
\t•\tвы тестируете GraphQL вместе с REST в одном проекте.`
            },
            {
                type: "text",
                value: `## 2.2. Практический пример: исследование схемы и первый запрос

Предположим, вы получили задачу: «Проверить, что API возвращает список заказов пользователя с пагинацией».
**Шаг 1.** Откройте Playground. Обычно он доступен по адресу вашего GraphQL-сервера. Если сервер работает локально на порту 3000, Playground может быть на http://localhost:3000/graphql-playground.

**Шаг 2.** Изучите схему. Справа в Playground отображается панель документации. Найдите тип Query и поле orders (или аналогичное). Вы увидите аргументы, которые оно принимает: first, after, filter и т.д.

**Шаг 3.** Настройте авторизацию. В нижней части левой панели нажмите HTTP HEADERS и добавьте:`
            },
            {
                type: "code",
                value: `{
  "Authorization": "Bearer <ваш_токен>"
}`
            },
            {
                type: "text",
                value: `Именно так, например, устроена авторизация в API Cato Networks.

**Шаг 4.** Напишите запрос. Вставьте в левую панель:`
            },
            {
                type: "code",
                value: `query GetUserOrders($first: Int!, $after: String) {
  orders(first: $first, after: $after) {
    edges {
      node {
        id
        status
        totalAmount
        createdAt
      }
      cursor
    }
    pageInfo {
      hasNextPage
      endCursor
    }
  }
}`
            },
            {
                type: "text",
                value: `**Шаг 5.** Задайте переменные. В панели Query Variables (обычно внизу слева) введите:`
            },
            {
                type: "code",
                value: `{
  "first": 10,
  "after": null
}`
            },
            {
                type: "text",
                value: `**Шаг 6.** Выполните запрос. Нажмите кнопку ▶. В правой панели появится ответ:`
            },
            {
                type: "code",
                value: `{
  "data": {
    "orders": {
      "edges": [
        {
          "node": {
            "id": "ord_123",
            "status": "PAID",
            "totalAmount": 4500.00,
            "createdAt": "2026-12-01T10:30:00Z"
          },
          "cursor": "eyJpZCI6Im9yZF8xMjMifQ=="
        }
      ],
      "pageInfo": {
        "hasNextPage": true,
        "endCursor": "eyJpZCI6Im9yZF8xMjMifQ=="
      }
    }
  }
}`
            },
            {
                type: "text",
                value: `**Что проверить на этом шаге:**
\t•\tdata.orders.edges — не null, массив не пуст (если заказы есть);
\t•\tpageInfo.hasNextPage — соответствует ожиданиям;
\t•\tcursor — непустая строка, пригодная для следующего запроса;
\t•\ttotalAmount — число, а не строка (тип соответствует схеме).`
            },
            {
                type: "text",
                value: `## 2.3. Типичная ошибка при переходе из Playground в Postman

Одна из самых частых проблем: запрос работает в Playground, но падает в Postman с ошибкой "no operation provided".
**Причина:** Postman по умолчанию может отправить запрос методом GET, тогда как GraphQL-сервер ожидает POST. Playground всегда использует POST.
**Решение:** в Postman явно выберите метод POST. Это неочевидно, потому что Postman не всегда автоматически переключает метод при выборе GraphQL-типа тела.`
            },
            {
                type: "text",
                value: `# 3. Postman: среда автоматизации

## 3.1. Два способа работы с GraphQL в Postman

Postman предлагает два интерфейса для GraphQL:
**Способ А: Специализированный GraphQL-клиент.** При создании запроса выберите тип GraphQL. Postman автоматически загрузит схему через introspection и отобразит её в боковой панели. Вы получаете:
\t•\tредактор запроса с автодополнением;
\t•\tотдельное поле для Variables;
\t•\tвкладку Scripts для написания тестов (assertions);
\t•\tвкладку Schema для выбора/импорта схемы.

**Способ Б: HTTP-запрос с телом GraphQL.** Создайте обычный HTTP-запрос, выберите метод POST, вкладка Body → тип GraphQL. Этот способ полезен, когда вы хотите единообразно работать с GraphQL и REST в одной коллекции.
**Рекомендация:** для чистого GraphQL используйте специализированный клиент. Для смешанных проектов (REST + GraphQL) — HTTP-интерфейс с телом GraphQL, чтобы не переключать контекст.`
            },
            {
                type: "text",
                value: `## 3.2. Практический пример: запрос с переменными и проверками

Продолжим пример с заказами. В Postman:
**Шаг 1.** Создайте новый GraphQL-запрос. В поле URL укажите endpoint, например https://api.example.com/graphql.
**Шаг 2.** В редакторе Query вставьте тот же запрос:`
            },
            {
                type: "code",
                value: `query GetUserOrders($first: Int!, $after: String) {
  orders(first: $first, after: $after) {
    edges {
      node {
        id
        status
        totalAmount
      }
      cursor
    }
    pageInfo {
      hasNextPage
      endCursor
    }
  }
}`
            },
            {
                type: "text",
                value: `**Шаг 3.** Разверните панель Variables и введите:`
            },
            {
                type: "code",
                value: `{
  "first": 10,
  "after": null
}`
            },
            {
                type: "text",
                value: `**Шаг 4.** Настройте авторизацию. Перейдите на вкладку Authorization, выберите тип Bearer Token и вставьте токен. Postman подставит заголовок Authorization: Bearer <token> автоматически.

**Шаг 5.** Добавьте проверки. Перейдите на вкладку Scripts → Post-response. Напишите:`
            },
            {
                type: "code",
                value: `pm.test("HTTP status is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response has no GraphQL errors", function () {
    const json = pm.response.json();
    pm.expect(json.errors).to.be.undefined;
});

pm.test("Orders array is not empty", function () {
    const json = pm.response.json();
    pm.expect(json.data.orders.edges).to.be.an("array").that.is.not.empty;
});

pm.test("Total amount is a number", function () {
    const json = pm.response.json();
    const firstOrder = json.data.orders.edges[0].node;
    pm.expect(firstOrder.totalAmount).to.be.a("number");
});

pm.test("PageInfo contains endCursor", function () {
    const json = pm.response.json();
    pm.expect(json.data.orders.pageInfo.endCursor).to.be.a("string");
});`
            },
            {
                type: "text",
                value: `**Шаг 6.** Нажмите Send. Вкладка Test Results покажет, какие проверки прошли, а какие упали.`
            },
            {
                type: "text",
                value: `## 3.3. Почему это важно для системного аналитика

Проверки в Postman — это исполняемая спецификация. Когда команда разработки меняет контракт (например, переименовывает поле totalAmount в total), вы узнаёте об этом не из письма, а из упавшего теста в CI.

Collection Runner позволяет запускать всю коллекцию запросов одной командой и интегрировать её в pipeline. Это превращает ручное тестирование в регрессионный контроль.`
            },
            {
                type: "text",
                value: `# 4. Сравнение инструментов: что выбрать и когда`
            },
            {
                type: "table",
                headers: [
                    "Критерий",
                    "GraphQL Playground",
                    "Postman"
                ],
                rows: [
                    ["Основное назначение", "Исследование схемы, ручное тестирование", "Автоматизация, регрессионное тестирование"],
                    ["Автодополнение по схеме", "Да, на основе introspection", "Да, в GraphQL-клиенте"],
                    ["Сохранение запросов", "История, но не коллекции", "Коллекции, папки, шаринг в команде"],
                    ["Assertions (проверки)", "Нет", "Да, JavaScript-скрипты"],
                    ["Запуск в CI/CD", "Нет", "Да, через Collection Runner / Postman CLI"],
                    ["Работа с REST + GraphQL", "Нет", "Да"],
                    ["Статус поддержки", "В режиме maintenance; GraphiQL — активный преемник", "Активно развивается"],
                    ["Стоимость", "Бесплатно (open source)", "Бесплатный план с ограничениями; платные тарифы для команд"]
                ]
            },
            {
                type: "text",
                value: `**Практическое правило:**
\t•\tДень 1–3 знакомства с API → GraphQL Playground. Быстро, наглядно, ничего не нужно настраивать.
\t•\tДень 4 и далее, когда API понятен → Postman. Сохраняйте запросы в коллекцию, добавляйте проверки, запускайте регрессию.

**Важно:** GraphQL Playground официально находится в режиме maintenance, и GraphQL Foundation рекомендует GraphiQL для новых проектов. Если вы начинаете с нуля и у вас есть выбор, рассмотрите GraphiQL или Apollo Sandbox как замену Playground. Однако Postman остаётся актуальным для автоматизации.`
            },
            {
                type: "text",
                value: `# 5. Чек-лист системного аналитика при тестировании GraphQL

Перед тем как считать запрос «проверенным», убедитесь:
\t•\t**Метод HTTP — POST.** Playground использует POST по умолчанию; в Postman проверьте явно.
\t•\t**Заголовок Content-Type.** Для GraphQL-клиента Postman выставляется автоматически. Для HTTP-интерфейса с телом GraphQL убедитесь, что Content-Type соответствует выбранному способу.
\t•\t**Авторизация передана.** Токен в Authorization или ключ в x-api-key — в зависимости от контракта API.
\t•\t**Переменные объявлены в query и заданы в Variables.** Если в запросе есть $first, но в Variables нет first — сервер вернёт ошибку валидации.
\t•\t**Проверены errors в ответе.** GraphQL может вернуть HTTP 200 и при этом errors: [...]. Это не успех.
\t•\t**Проверены типы полей.** Если схема говорит Int, а приходит "10" (строка) — это дефект контракта.
\t•\t**Проверена пагинация.** hasNextPage, endCursor — согласованы ли они с фактическими данными?
\t•\t**Проверены граничные случаи.** Пустой список, first: 0, несуществующий after — что возвращает сервер?`
            },
            {
                type: "text",
                value: `# 6. Итог

GraphQL Playground и Postman — не конкуренты, а инструменты разных этапов работы.
**Playground даёт скорость понимания:** вы открываете его, видите схему, пишете запрос, сразу получаете ответ. Это идеально для исследования и отладки.
**Postman даёт надёжность повторения:** вы сохраняете запрос, добавляете проверки, запускаете коллекцию и получаете объективный ответ «работает / сломано». Это идеально для регрессии и CI.
Системный аналитик, который владеет обоими инструментами, тратит меньше времени на выяснение «почему не работает» и больше — на проектирование контрактов и проверку требований.
**Начните с Playground, чтобы понять API. Переходите в Postman, чтобы его защитить.**`
            },
        ],
    },

    graphql_user_stories: {
        title: "🧑‍💻 Примеры пользовательских историй и требований под GraphQL API",
        content: [],
    },

    graphql_query_requirements: {
        title: "📖 Как правильно формулировать требования к paginated, nested и filterable GraphQL-запросам",
        content: [],
    },

    graphql_schema_requirements: {
        title: "📘 Проектирование требований на основе GraphQL-схем",
        content: [],
    },

    graphql_read_schema: {
        title: "📖 Как читать и интерпретировать GraphQL-схемы для проектирования взаимодействия",
        content: [],
    },

    graphql_errors: {
        title: "🚦 GraphQL-подход к ошибкам, статусам и валидациям: как не потеряться в мире без HTTP-кодов",
        content: [],
    },

    graphql_self_written: {
        title: "📜 Этот раздел ещё не написал сам себя… но мы дали ему шанс.",
        content: [],
    },

    graphql_security: {
        title: "🛡️ Безопасность GraphQL API: как аналитик проектирует защиту данных правильно",
        content: [],
    },

    graphql_basics: {
        title: "📖 Базовая структура GraphQL-запросов и схем: что должен знать аналитик",
        content: [],
    },

    graphql_dfd: {
        title: "🧩 Когда DFD устаревает: чем заменить или как дополнить BPMN, UML и Event Storming",
        content: [],
    },

    graphql_performance: {
        title: "⚡ Оптимизация производительности GraphQL API",
        content: [],
    },

    graphql_versioning: {
        title: "🔄 GraphQL и версионирование: как эволюционировать схему без боли и ломки клиентов",
        content: [],
    },

    graphql_what_is: {
        title: "🚀 Что такое GraphQL и зачем он нужен аналитикам",
        content: [],
    },

    graphql_federation: {
        title: "🚀 GraphQL Federation и микросервисная архитектура: как аналитик проектирует распределённую схему правильно",
        content: [],
    },

};
