import { useEffect, useLayoutEffect, useRef, useState } from "react";

const STORAGE_LEGACY_CONTENT_KEY = "speca:swagger:content";
const STORAGE_LEGACY_STATUS_KEY = "speca:swagger:status";

const SWAGGER_UI_CSS = "https://unpkg.com/swagger-ui-dist@5/swagger-ui.css";
const SWAGGER_UI_JS = "https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js";
const JS_YAML_JS = "https://unpkg.com/js-yaml@4/dist/js-yaml.min.js";

const DEFAULT_SPEC = `openapi: 3.0.3
info:
  title: Todo API
  version: 1.0.0
paths:
  /tasks:
    get:
      summary: Список задач
      responses:
        '200':
          description: OK
`;

const BASIC_TODO_SPEC = `openapi: 3.0.3
info:
  title: Todo API
  version: 1.0.0
paths: {}
`;

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "options", "head"];

const scriptPromises = {};

function contentKey(taskId) {
  return `speca:swagger:${taskId}:content`;
}

function statusKey(taskId) {
  return `speca:swagger:${taskId}:status`;
}

function loadScript(src) {
  if (typeof document === "undefined") {
    return Promise.reject(new Error("document недоступен"));
  }

  if (scriptPromises[src]) {
    return scriptPromises[src];
  }

  scriptPromises[src] = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-speca-src="${src}"]`);

    if (existing) {
      if (existing.dataset.loaded === "true") {
        resolve();
        return;
      }

      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error(`Не удалось загрузить ${src}`))
      );
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.specaSrc = src;
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    });
    script.addEventListener("error", () =>
      reject(new Error(`Не удалось загрузить ${src}`))
    );
    document.head.appendChild(script);
  });

  return scriptPromises[src];
}

function ensureStylesheet(href) {
  if (
    typeof document === "undefined" ||
    document.querySelector(`link[data-speca-href="${href}"]`)
  ) {
    return;
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.specaHref = href;
  document.head.appendChild(link);
}

function readStoredContent(task) {
  try {
    const stored = localStorage.getItem(contentKey(task.id));

    if (stored !== null) {
      return stored;
    }

    if (task.id === "todo-basic") {
      const legacy = localStorage.getItem(STORAGE_LEGACY_CONTENT_KEY);

      if (legacy !== null) {
        return legacy;
      }
    }

    return task.defaultSpec;
  } catch {
    return task.defaultSpec;
  }
}

function readStoredStatus(task) {
  try {
    const raw =
      localStorage.getItem(statusKey(task.id)) ??
      (task.id === "todo-basic"
        ? localStorage.getItem(STORAGE_LEGACY_STATUS_KEY)
        : null);

    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseYamlText(text) {
  const jsyaml = typeof window !== "undefined" ? window.jsyaml : null;

  if (!jsyaml) {
    return {
      errorResults: [
        {
          key: "runtime",
          label: "Swagger-редактор загружен",
          ok: false,
          hint: "Дождитесь загрузки библиотек и повторите проверку.",
        },
      ],
    };
  }

  try {
    return { spec: jsyaml.load(text) };
  } catch (error) {
    return {
      errorResults: [
        {
          key: "yaml",
          label: "Корректный синтаксис YAML",
          ok: false,
          hint: error.message || "Не удалось разобрать YAML.",
        },
      ],
    };
  }
}

function getOperation(spec, path, method) {
  if (!isPlainObject(spec) || !isPlainObject(spec.paths)) {
    return null;
  }

  const pathItem = spec.paths[path];

  if (!isPlainObject(pathItem)) {
    return null;
  }

  const operation = pathItem[method];
  return isPlainObject(operation) ? operation : null;
}

function getSchemas(spec) {
  return isPlainObject(spec) &&
    isPlainObject(spec.components) &&
    isPlainObject(spec.components.schemas)
    ? spec.components.schemas
    : {};
}

function getResponseMedia(operation, code) {
  if (!isPlainObject(operation) || !isPlainObject(operation.responses)) {
    return null;
  }

  const response = operation.responses[code];

  if (!isPlainObject(response) || !isPlainObject(response.content)) {
    return null;
  }

  const media = response.content["application/json"];
  return isPlainObject(media) ? media : null;
}

function getResponseSchema(operation, code) {
  const media = getResponseMedia(operation, code);
  return isPlainObject(media) && isPlainObject(media.schema)
    ? media.schema
    : null;
}

function hasRef(schema, ref) {
  return isPlainObject(schema) && schema.$ref === ref;
}

function getComponentsSection(spec, section) {
  return isPlainObject(spec) &&
    isPlainObject(spec.components) &&
    isPlainObject(spec.components[section])
    ? spec.components[section]
    : {};
}

function resolveLocalRef(spec, ref) {
  if (typeof ref !== "string" || !ref.startsWith("#/")) {
    return null;
  }

  let current = spec;

  for (const rawPart of ref.slice(2).split("/")) {
    const part = rawPart.replace(/~1/g, "/").replace(/~0/g, "~");

    if (
      current === null ||
      current === undefined ||
      typeof current !== "object" ||
      !(part in current)
    ) {
      return null;
    }

    current = current[part];
  }

  return current;
}

function resolveSchema(spec, schema) {
  if (!isPlainObject(schema)) {
    return null;
  }

  if (typeof schema.$ref === "string") {
    const resolved = resolveLocalRef(spec, schema.$ref);
    return isPlainObject(resolved) ? resolved : null;
  }

  return schema;
}

function resolveOperationResponse(spec, operation, code) {
  if (!isPlainObject(operation) || !isPlainObject(operation.responses)) {
    return null;
  }

  const response = operation.responses[code];

  if (!isPlainObject(response)) {
    return null;
  }

  if (typeof response.$ref === "string") {
    const resolved = resolveLocalRef(spec, response.$ref);
    return isPlainObject(resolved) ? resolved : null;
  }

  return response;
}

function getResponseMediaFromResponse(response) {
  if (!isPlainObject(response) || !isPlainObject(response.content)) {
    return null;
  }

  const media = response.content["application/json"];
  return isPlainObject(media) ? media : null;
}

function getResolvedResponseMedia(spec, operation, code) {
  return getResponseMediaFromResponse(
    resolveOperationResponse(spec, operation, code)
  );
}

function getResolvedResponseSchema(spec, operation, code) {
  const media = getResolvedResponseMedia(spec, operation, code);
  return isPlainObject(media) && isPlainObject(media.schema)
    ? media.schema
    : null;
}

function getResolvedRequestBody(spec, operation) {
  if (!isPlainObject(operation) || !isPlainObject(operation.requestBody)) {
    return null;
  }

  const requestBody = operation.requestBody;

  if (typeof requestBody.$ref === "string") {
    const resolved = resolveLocalRef(spec, requestBody.$ref);
    return isPlainObject(resolved) ? resolved : null;
  }

  return requestBody;
}

function getResolvedRequestBodySchema(spec, operation) {
  const requestBody = getResolvedRequestBody(spec, operation);
  const media = getResponseMediaFromResponse(requestBody);
  return isPlainObject(media) && isPlainObject(media.schema)
    ? media.schema
    : null;
}

function getOperationParameters(operation) {
  return isPlainObject(operation) && Array.isArray(operation.parameters)
    ? operation.parameters
    : [];
}

function findParameter(spec, operation, name, location) {
  for (const rawParameter of getOperationParameters(operation)) {
    const parameter =
      isPlainObject(rawParameter) && typeof rawParameter.$ref === "string"
        ? resolveLocalRef(spec, rawParameter.$ref)
        : rawParameter;

    if (
      isPlainObject(parameter) &&
      parameter.name === name &&
      parameter.in === location
    ) {
      return parameter;
    }
  }

  return null;
}

function getParameterSchema(parameter) {
  return isPlainObject(parameter) && isPlainObject(parameter.schema)
    ? parameter.schema
    : null;
}

function collectOperations(spec) {
  const operations = [];

  if (!isPlainObject(spec) || !isPlainObject(spec.paths)) {
    return operations;
  }

  for (const [path, pathItem] of Object.entries(spec.paths)) {
    if (!isPlainObject(pathItem)) {
      continue;
    }

    for (const [method, operation] of Object.entries(pathItem)) {
      if (HTTP_METHODS.includes(method) && isPlainObject(operation)) {
        operations.push({ path, method, operation });
      }
    }
  }

  return operations;
}

function getComponentResponseUsage(spec, code) {
  return collectOperations(spec).some(({ operation }) => {
    if (!isPlainObject(operation.responses)) {
      return false;
    }

    const response = operation.responses[code];

    return (
      isPlainObject(response) &&
      typeof response.$ref === "string" &&
      response.$ref.startsWith("#/components/responses/")
    );
  });
}

function schemaHasFields(spec, schema, fieldNames) {
  const resolved = resolveSchema(spec, schema);

  if (!isPlainObject(resolved)) {
    return false;
  }

  const properties = isPlainObject(resolved.properties)
    ? resolved.properties
    : {};
  const items = isPlainObject(resolved.items)
    ? resolveSchema(spec, resolved.items)
    : null;
  const itemProperties =
    isPlainObject(items) && isPlainObject(items.properties)
      ? items.properties
      : {};

  return fieldNames.every(
    (field) => field in properties || field in itemProperties
  );
}

function responseUsesComponentExample(spec, operation, code) {
  const media = getResolvedResponseMedia(spec, operation, code);

  if (!isPlainObject(media) || !isPlainObject(media.examples)) {
    return false;
  }

  return Object.values(media.examples).some(
    (example) =>
      isPlainObject(example) &&
      typeof example.$ref === "string" &&
      example.$ref.startsWith("#/components/examples/")
  );
}

function collectRefs(value, refs = []) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectRefs(item, refs));
    return refs;
  }

  if (!isPlainObject(value)) {
    return refs;
  }

  for (const [key, nested] of Object.entries(value)) {
    if (key === "$ref" && typeof nested === "string") {
      refs.push(nested);
    } else {
      collectRefs(nested, refs);
    }
  }

  return refs;
}

function hasExtensionKey(value) {
  if (Array.isArray(value)) {
    return value.some((item) => hasExtensionKey(item));
  }

  if (!isPlainObject(value)) {
    return false;
  }

  return Object.entries(value).some(
    ([key, nested]) => key.startsWith("x-") || hasExtensionKey(nested)
  );
}

function validateTaskBasic(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const openapi =
    isPlainObject(spec) && typeof spec.openapi === "string"
      ? spec.openapi
      : "";
  const info = isPlainObject(spec) && spec.info ? spec.info : null;
  const paths =
    isPlainObject(spec) && isPlainObject(spec.paths) ? spec.paths : {};

  const pathEntries = Object.entries(paths);
  const methods = pathEntries.flatMap(([, pathItem]) =>
    isPlainObject(pathItem)
      ? Object.keys(pathItem).filter((key) => HTTP_METHODS.includes(key))
      : []
  );

  const hasResponses = pathEntries.some(([, pathItem]) =>
    isPlainObject(pathItem)
      ? Object.entries(pathItem).some(
          ([method, operation]) =>
            HTTP_METHODS.includes(method) &&
            isPlainObject(operation) &&
            isPlainObject(operation.responses) &&
            Object.keys(operation.responses).length > 0
        )
      : false
  );

  const schemas = getSchemas(spec);

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "openapi",
      label: "Указана версия OpenAPI 3.x",
      ok: /^3\.\d+\.\d+$/.test(openapi),
      hint: "Добавьте строку вида: openapi: 3.0.3",
    },
    {
      key: "info",
      label: "Заполнены info.title и info.version",
      ok: Boolean(info && info.title && info.version),
      hint: "Добавьте блок info с полями title и version.",
    },
    {
      key: "paths",
      label: "Определён хотя бы один path",
      ok: pathEntries.length > 0,
      hint: "Добавьте блок paths, например /tasks.",
    },
    {
      key: "get",
      label: "Есть операция GET (получение списка)",
      ok: methods.includes("get"),
      hint: "Опишите метод get для пути, например /tasks.",
    },
    {
      key: "post",
      label: "Есть операция POST (создание задачи)",
      ok: methods.includes("post"),
      hint: "Опишите метод post и ответ 201.",
    },
    {
      key: "responses",
      label: "У операций описан блок responses",
      ok: hasResponses,
      hint: "Опишите responses (например, '200' и '201').",
    },
    {
      key: "schemas",
      label: "Определена схема в components.schemas",
      ok: Object.keys(schemas).length > 0,
      hint: "Опишите модель Task в components.schemas.",
    },
  ];
}

function validateTaskGet(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const openapi =
    isPlainObject(spec) && typeof spec.openapi === "string"
      ? spec.openapi
      : "";
  const info = isPlainObject(spec) && isPlainObject(spec.info) ? spec.info : null;
  const getTasks = getOperation(spec, "/tasks", "get");
  const schemas = getSchemas(spec);
  const taskSchema = schemas.Task;
  const taskProperties = isPlainObject(taskSchema)
    ? taskSchema.properties
    : null;
  const responseSchema = getResponseSchema(getTasks, "200");

  const taskFieldsOk =
    isPlainObject(taskProperties) &&
    taskProperties.id?.type === "integer" &&
    taskProperties.title?.type === "string" &&
    taskProperties.done?.type === "boolean";

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "openapi",
      label: "Указана версия OpenAPI 3.0.3 или 3.1.0",
      ok: openapi === "3.0.3" || openapi === "3.1.0",
      hint: "Добавьте строку openapi: 3.0.3 (или 3.1.0).",
    },
    {
      key: "info",
      label: "Заполнены info.title, info.version и info.description",
      ok: Boolean(
        info &&
          info.title &&
          info.version &&
          typeof info.description === "string" &&
          info.description.trim()
      ),
      hint: "Добавьте блок info с полями title, version и description.",
    },
    {
      key: "get-tasks",
      label: "Описана операция GET /tasks",
      ok: Boolean(getTasks),
      hint: "Добавьте путь /tasks и метод get.",
    },
    {
      key: "tags",
      label: "У GET /tasks указан tags: [Tasks]",
      ok: Boolean(
        getTasks &&
          Array.isArray(getTasks.tags) &&
          getTasks.tags.includes("Tasks")
      ),
      hint: "Добавьте в операцию get поле tags: [Tasks].",
    },
    {
      key: "response-200",
      label: "Ответ 200 возвращает массив Task",
      ok: Boolean(
        isPlainObject(responseSchema) &&
          responseSchema.type === "array" &&
          hasRef(responseSchema.items, "#/components/schemas/Task")
      ),
      hint: "Опишите ответ 200 с application/json и схемой type: array, items: { $ref: '#/components/schemas/Task' }.",
    },
    {
      key: "task-schema",
      label: "Модель Task описана в components.schemas",
      ok: isPlainObject(taskSchema),
      hint: "Добавьте Task в components.schemas.",
    },
    {
      key: "task-fields",
      label: "Task содержит поля id (integer), title (string), done (boolean)",
      ok: taskFieldsOk,
      hint: "Опишите свойства Task: id: integer, title: string, done: boolean.",
    },
  ];
}

function validateTaskPost(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const postTasks = getOperation(spec, "/tasks", "post");
  const schemas = getSchemas(spec);
  const requestBody = postTasks && isPlainObject(postTasks.requestBody)
    ? postTasks.requestBody
    : null;
  const requestMedia = requestBody && isPlainObject(requestBody.content)
    ? requestBody.content["application/json"]
    : null;
  const requestSchema =
    isPlainObject(requestMedia) && isPlainObject(requestMedia.schema)
      ? requestMedia.schema
      : null;

  const taskCreateSchema = schemas.TaskCreate;
  const taskCreateProperties = isPlainObject(taskCreateSchema)
    ? taskCreateSchema.properties
    : null;
  const taskCreateRequired = isPlainObject(taskCreateSchema) &&
    Array.isArray(taskCreateSchema.required)
    ? taskCreateSchema.required
    : [];
  const taskCreateKeys = isPlainObject(taskCreateProperties)
    ? Object.keys(taskCreateProperties)
    : [];
  const taskCreateOk =
    isPlainObject(taskCreateProperties) &&
    isPlainObject(taskCreateProperties.title) &&
    taskCreateProperties.title.type === "string" &&
    taskCreateKeys.every(
      (key) => key === "title" || key === "description"
    ) &&
    (!taskCreateProperties.description ||
      isPlainObject(taskCreateProperties.description)) &&
    taskCreateRequired.includes("title") &&
    !taskCreateRequired.includes("description");

  const response201Schema = getResponseSchema(postTasks, "201");
  const response400Schema = getResponseSchema(postTasks, "400");
  const errorSchema = schemas.Error;
  const errorProperties = isPlainObject(errorSchema)
    ? errorSchema.properties
    : null;

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "post-tasks",
      label: "Описана операция POST /tasks",
      ok: Boolean(postTasks),
      hint: "Добавьте метод post для пути /tasks.",
    },
    {
      key: "operation-id",
      label: "У POST /tasks указан operationId: createTask",
      ok: Boolean(postTasks && postTasks.operationId === "createTask"),
      hint: "Добавьте в операцию post поле operationId: createTask.",
    },
    {
      key: "request-body",
      label: "Есть requestBody (required: true) с content application/json",
      ok: Boolean(
        requestBody &&
          requestBody.required === true &&
          isPlainObject(requestBody.content) &&
          isPlainObject(requestBody.content["application/json"])
      ),
      hint: "Добавьте requestBody с required: true и content: application/json.",
    },
    {
      key: "request-schema",
      label: "Схема запроса ссылается на TaskCreate",
      ok: hasRef(requestSchema, "#/components/schemas/TaskCreate"),
      hint: "Укажите schema: { $ref: '#/components/schemas/TaskCreate' }.",
    },
    {
      key: "task-create-schema",
      label: "TaskCreate содержит title и опциональное description",
      ok: taskCreateOk,
      hint: "Опишите TaskCreate: обязательное title (string) и опциональное description (string).",
    },
    {
      key: "response-201",
      label: "Ответ 201 возвращает созданную задачу Task",
      ok: hasRef(response201Schema, "#/components/schemas/Task"),
      hint: "Опишите ответ 201 с application/json и схемой Task.",
    },
    {
      key: "response-400",
      label: "Ответ 400 возвращает ошибку Error",
      ok: hasRef(response400Schema, "#/components/schemas/Error"),
      hint: "Опишите ответ 400 с application/json и схемой Error.",
    },
    {
      key: "error-schema",
      label: "Схема Error содержит поля code и message",
      ok: Boolean(
        isPlainObject(errorProperties) &&
          isPlainObject(errorProperties.code) &&
          isPlainObject(errorProperties.message)
      ),
      hint: "Опишите Error в components.schemas с полями code и message.",
    },
  ];
}

function validateTaskParameters(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const getTasks = getOperation(spec, "/tasks", "get");
  const getTaskById = getOperation(spec, "/tasks/{taskId}", "get");

  const taskIdParam = findParameter(spec, getTaskById, "taskId", "path");
  const taskIdSchema = getParameterSchema(taskIdParam);
  const taskIdExampleOk = Boolean(
    taskIdParam &&
      (taskIdParam.example !== undefined ||
        (taskIdSchema && taskIdSchema.example !== undefined))
  );

  const statusSchema = getParameterSchema(
    findParameter(spec, getTasks, "status", "query")
  );
  const limitSchema = getParameterSchema(
    findParameter(spec, getTasks, "limit", "query")
  );
  const offsetSchema = getParameterSchema(
    findParameter(spec, getTasks, "offset", "query")
  );

  const statusOk = Boolean(
    statusSchema &&
      statusSchema.type === "string" &&
      Array.isArray(statusSchema.enum) &&
      ["all", "active", "done"].every((value) =>
        statusSchema.enum.includes(value)
      ) &&
      statusSchema.default === "all"
  );
  const limitOk = Boolean(
    limitSchema &&
      limitSchema.type === "integer" &&
      limitSchema.minimum === 1 &&
      limitSchema.maximum === 100 &&
      limitSchema.default === 20
  );
  const offsetOk = Boolean(
    offsetSchema &&
      offsetSchema.type === "integer" &&
      offsetSchema.minimum === 0 &&
      offsetSchema.default === 0
  );

  const response200 = getResolvedResponseSchema(spec, getTaskById, "200");
  const response404 = getResolvedResponseSchema(spec, getTaskById, "404");

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "get-by-id",
      label: "Описана операция GET /tasks/{taskId}",
      ok: Boolean(getTaskById),
      hint: "Добавьте путь /tasks/{taskId} и метод get.",
    },
    {
      key: "path-param",
      label: "Path-параметр taskId (integer, required, example)",
      ok: Boolean(
        taskIdParam &&
          taskIdSchema &&
          taskIdSchema.type === "integer" &&
          taskIdParam.required === true &&
          taskIdExampleOk
      ),
      hint: "Опишите taskId с in: path, required: true, schema.type: integer и example.",
    },
    {
      key: "response-200",
      label: "Ответ 200 возвращает Task",
      ok: hasRef(response200, "#/components/schemas/Task"),
      hint: "Опишите ответ 200 с application/json и схемой Task.",
    },
    {
      key: "response-404",
      label: "Ответ 404 возвращает Error",
      ok: hasRef(response404, "#/components/schemas/Error"),
      hint: "Опишите ответ 404 с application/json и схемой Error.",
    },
    {
      key: "operation-parameters",
      label: "Параметры описаны на уровне операций",
      ok:
        getOperationParameters(getTaskById).length > 0 &&
        getOperationParameters(getTasks).length > 0,
      hint: "Добавьте блок parameters в операции GET /tasks и GET /tasks/{taskId}.",
    },
    {
      key: "status-param",
      label: "Query-параметр status (enum, default all)",
      ok: statusOk,
      hint: "Опишите в GET /tasks query-параметр status с enum: [all, active, done] и default: all.",
    },
    {
      key: "limit-param",
      label: "Query-параметр limit (1..100, default 20)",
      ok: limitOk,
      hint: "Опишите limit: integer, minimum: 1, maximum: 100, default: 20.",
    },
    {
      key: "offset-param",
      label: "Query-параметр offset (>= 0, default 0)",
      ok: offsetOk,
      hint: "Опишите offset: integer, minimum: 0, default: 0.",
    },
  ];
}

function validateTaskCrud(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const operations = {
    getList: getOperation(spec, "/tasks", "get"),
    postCreate: getOperation(spec, "/tasks", "post"),
    getById: getOperation(spec, "/tasks/{taskId}", "get"),
    putById: getOperation(spec, "/tasks/{taskId}", "put"),
    patchById: getOperation(spec, "/tasks/{taskId}", "patch"),
    deleteById: getOperation(spec, "/tasks/{taskId}", "delete"),
  };

  const operationLabels = {
    getList: "GET /tasks",
    postCreate: "POST /tasks",
    getById: "GET /tasks/{taskId}",
    putById: "PUT /tasks/{taskId}",
    patchById: "PATCH /tasks/{taskId}",
    deleteById: "DELETE /tasks/{taskId}",
  };
  const missingOperations = Object.entries(operations)
    .filter(([, operation]) => !operation)
    .map(([name]) => operationLabels[name]);

  const hasStatus = (operation, code) =>
    Boolean(resolveOperationResponse(spec, operation, code));
  const hasStatuses = (operation, codes) =>
    Boolean(operation) && codes.every((code) => hasStatus(operation, code));

  const schemas = getSchemas(spec);
  const updateSchema = schemas.TaskUpdate;
  const updateProperties =
    isPlainObject(updateSchema) && isPlainObject(updateSchema.properties)
      ? Object.keys(updateSchema.properties)
      : [];
  const updateRequired =
    isPlainObject(updateSchema) && Array.isArray(updateSchema.required)
      ? updateSchema.required
      : [];
  const updateSchemaOk =
    updateProperties.length > 0 &&
    updateProperties.every((key) => updateRequired.includes(key));

  const patchSchema = schemas.TaskPatch;
  const patchProperties =
    isPlainObject(patchSchema) && isPlainObject(patchSchema.properties)
      ? Object.keys(patchSchema.properties)
      : [];
  const patchRequired =
    isPlainObject(patchSchema) && Array.isArray(patchSchema.required)
      ? patchSchema.required
      : [];
  const patchSchemaOk =
    patchProperties.length > 0 && patchRequired.length === 0;

  const delete204 = resolveOperationResponse(
    spec,
    operations.deleteById,
    "204"
  );
  const delete204NoBody =
    isPlainObject(delete204) &&
    (!delete204.content ||
      (isPlainObject(delete204.content) &&
        Object.keys(delete204.content).length === 0));

  const responseRefsOk =
    hasRef(
      getResolvedResponseSchema(spec, operations.getById, "200"),
      "#/components/schemas/Task"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.getById, "404"),
      "#/components/schemas/Error"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.putById, "200"),
      "#/components/schemas/Task"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.putById, "400"),
      "#/components/schemas/Error"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.putById, "404"),
      "#/components/schemas/Error"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.patchById, "200"),
      "#/components/schemas/Task"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.patchById, "400"),
      "#/components/schemas/Error"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.patchById, "404"),
      "#/components/schemas/Error"
    ) &&
    hasRef(
      getResolvedResponseSchema(spec, operations.deleteById, "404"),
      "#/components/schemas/Error"
    );

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "all-operations",
      label: "Описаны все 6 CRUD-операций",
      ok: missingOperations.length === 0,
      hint: missingOperations.length
        ? `Не хватает: ${missingOperations.join(", ")}.`
        : undefined,
    },
    {
      key: "post-201",
      label: "POST /tasks возвращает 201",
      ok: hasStatus(operations.postCreate, "201"),
      hint: "Добавьте ответ 201 для POST /tasks.",
    },
    {
      key: "get-statuses",
      label: "GET /tasks/{taskId} описывает 200 и 404",
      ok: hasStatuses(operations.getById, ["200", "404"]),
      hint: "Добавьте ответы 200 и 404.",
    },
    {
      key: "put-statuses",
      label: "PUT /tasks/{taskId} описывает 200, 400 и 404",
      ok: hasStatuses(operations.putById, ["200", "400", "404"]),
      hint: "Добавьте ответы 200, 400 и 404.",
    },
    {
      key: "put-schema",
      label: "PUT использует TaskUpdate, все поля обязательны",
      ok:
        hasRef(
          getResolvedRequestBodySchema(spec, operations.putById),
          "#/components/schemas/TaskUpdate"
        ) && updateSchemaOk,
      hint: "Сошлитесь на TaskUpdate в requestBody и укажите все свойства в required.",
    },
    {
      key: "patch-statuses",
      label: "PATCH /tasks/{taskId} описывает 200, 400 и 404",
      ok: hasStatuses(operations.patchById, ["200", "400", "404"]),
      hint: "Добавьте ответы 200, 400 и 404.",
    },
    {
      key: "patch-schema",
      label: "PATCH использует TaskPatch, все поля опциональны",
      ok:
        hasRef(
          getResolvedRequestBodySchema(spec, operations.patchById),
          "#/components/schemas/TaskPatch"
        ) && patchSchemaOk,
      hint: "Сошлитесь на TaskPatch в requestBody; required не должен перечислять поля.",
    },
    {
      key: "delete-statuses",
      label: "DELETE /tasks/{taskId} описывает 204 и 404",
      ok: hasStatuses(operations.deleteById, ["204", "404"]),
      hint: "Добавьте ответы 204 и 404.",
    },
    {
      key: "delete-204-body",
      label: "Ответ 204 описан без тела",
      ok: delete204NoBody,
      hint: "У ответа 204 не должно быть content.",
    },
    {
      key: "response-refs",
      label: "Схемы ответов переиспользуются через $ref",
      ok: responseRefsOk,
      hint: "Сошлитесь на Task и Error через $ref в ответах операций.",
    },
  ];
}

function validateTaskReusable(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const parameterComponents = getComponentsSection(spec, "parameters");
  const responseComponents = getComponentsSection(spec, "responses");
  const exampleComponents = getComponentsSection(spec, "examples");

  const parameterOk = (name, location) => {
    const parameter = parameterComponents[name];
    const schema = getParameterSchema(parameter);

    return Boolean(
      isPlainObject(parameter) &&
        parameter.in === location &&
        schema &&
        schema.type === "integer"
    );
  };

  const responseSchema = (response) => {
    const media = getResponseMediaFromResponse(response);
    return isPlainObject(media) && isPlainObject(media.schema)
      ? media.schema
      : null;
  };

  const usedParameterRefs = new Set();
  const usedResponseRefs = new Set();

  for (const { operation } of collectOperations(spec)) {
    for (const parameter of getOperationParameters(operation)) {
      if (isPlainObject(parameter) && typeof parameter.$ref === "string") {
        usedParameterRefs.add(parameter.$ref);
      }
    }

    if (isPlainObject(operation.responses)) {
      for (const response of Object.values(operation.responses)) {
        if (isPlainObject(response) && typeof response.$ref === "string") {
          usedResponseRefs.add(response.$ref);
        }
      }
    }
  }

  const parametersUsedOk = ["TaskIdParam", "LimitParam", "OffsetParam"].every(
    (name) => usedParameterRefs.has(`#/components/parameters/${name}`)
  );

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "task-id-param",
      label: "components.parameters.TaskIdParam (path, integer)",
      ok: parameterOk("TaskIdParam", "path"),
      hint: "Добавьте TaskIdParam в components.parameters с in: path и schema.type: integer.",
    },
    {
      key: "limit-param",
      label: "components.parameters.LimitParam (query, integer)",
      ok: parameterOk("LimitParam", "query"),
      hint: "Добавьте LimitParam в components.parameters с in: query и schema.type: integer.",
    },
    {
      key: "offset-param",
      label: "components.parameters.OffsetParam (query, integer)",
      ok: parameterOk("OffsetParam", "query"),
      hint: "Добавьте OffsetParam в components.parameters с in: query и schema.type: integer.",
    },
    {
      key: "not-found-response",
      label: "components.responses.NotFound (404 с Error)",
      ok: hasRef(
        responseSchema(responseComponents.NotFound),
        "#/components/schemas/Error"
      ),
      hint: "Добавьте NotFound в components.responses со схемой Error.",
    },
    {
      key: "bad-request-response",
      label: "components.responses.BadRequest (400 с Error)",
      ok: hasRef(
        responseSchema(responseComponents.BadRequest),
        "#/components/schemas/Error"
      ),
      hint: "Добавьте BadRequest в components.responses со схемой Error.",
    },
    {
      key: "parameters-refs",
      label: "Операции используют $ref на components.parameters",
      ok: parametersUsedOk,
      hint: "Используйте $ref на TaskIdParam, LimitParam и OffsetParam в операциях.",
    },
    {
      key: "responses-refs",
      label: "Операции используют $ref на components.responses",
      ok:
        usedResponseRefs.has("#/components/responses/NotFound") &&
        usedResponseRefs.has("#/components/responses/BadRequest"),
      hint: "Используйте $ref на NotFound и BadRequest в ответах операций.",
    },
    {
      key: "examples",
      label: "components.examples содержит пример ошибки",
      ok: Object.keys(exampleComponents).length > 0,
      hint: "Добавьте пример ошибки 404 в components.examples.",
    },
  ];
}

function validateTaskConstraints(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const schemas = getSchemas(spec);
  const taskSchema = schemas.Task;
  const createSchema = schemas.TaskCreate;

  const taskProperties =
    isPlainObject(taskSchema) && isPlainObject(taskSchema.properties)
      ? taskSchema.properties
      : null;
  const createProperties =
    isPlainObject(createSchema) && isPlainObject(createSchema.properties)
      ? createSchema.properties
      : null;

  const titleSchema = isPlainObject(createProperties)
    ? createProperties.title
    : null;
  const descriptionSchema = isPlainObject(createProperties)
    ? createProperties.description
    : null;
  const idSchema = isPlainObject(taskProperties) ? taskProperties.id : null;
  const createdAtSchema = isPlainObject(taskProperties)
    ? taskProperties.createdAt
    : null;
  const prioritySchema = isPlainObject(taskProperties)
    ? taskProperties.priority
    : null;

  const titleOk = Boolean(
    isPlainObject(titleSchema) &&
      titleSchema.minLength === 1 &&
      titleSchema.maxLength === 120 &&
      typeof titleSchema.pattern === "string" &&
      titleSchema.pattern.length > 0
  );
  const descriptionOk = Boolean(
    isPlainObject(descriptionSchema) && descriptionSchema.maxLength === 1000
  );
  const idOk = Boolean(
    isPlainObject(idSchema) &&
      idSchema.minimum === 1 &&
      idSchema.readOnly === true
  );
  const createdAtOk = Boolean(
    isPlainObject(createdAtSchema) &&
      createdAtSchema.type === "string" &&
      createdAtSchema.format === "date-time" &&
      createdAtSchema.readOnly === true
  );
  const priorityOk = Boolean(
    isPlainObject(prioritySchema) &&
      Array.isArray(prioritySchema.enum) &&
      ["low", "medium", "high"].every((value) =>
        prioritySchema.enum.includes(value)
      ) &&
      prioritySchema.default === "medium"
  );
  const additionalPropertiesOk = Boolean(
    isPlainObject(createSchema) && createSchema.additionalProperties === false
  );
  const readOnlyNotInCreate =
    isPlainObject(createProperties) &&
    !("id" in createProperties) &&
    !("createdAt" in createProperties) &&
    !Object.values(createProperties).some(
      (property) => isPlainObject(property) && property.readOnly === true
    );

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "title-constraints",
      label: "TaskCreate.title: minLength 1, maxLength 120, pattern",
      ok: titleOk,
      hint: "Добавьте title minLength: 1, maxLength: 120 и pattern (например, \\S).",
    },
    {
      key: "description-constraints",
      label: "TaskCreate.description: maxLength 1000",
      ok: descriptionOk,
      hint: "Добавьте description с maxLength: 1000.",
    },
    {
      key: "task-id-constraints",
      label: "Task.id: minimum 1, readOnly true",
      ok: idOk,
      hint: "Добавьте id minimum: 1 и readOnly: true.",
    },
    {
      key: "task-created-at",
      label: "Task.createdAt: string, format date-time, readOnly true",
      ok: createdAtOk,
      hint: "Добавьте createdAt со type: string, format: date-time, readOnly: true.",
    },
    {
      key: "task-priority",
      label: "Task.priority: enum low/medium/high, default medium",
      ok: priorityOk,
      hint: "Добавьте priority с enum: [low, medium, high] и default: medium.",
    },
    {
      key: "additional-properties",
      label: "TaskCreate: additionalProperties: false",
      ok: additionalPropertiesOk,
      hint: "Добавьте additionalProperties: false в TaskCreate.",
    },
    {
      key: "readonly-not-in-request",
      label: "readOnly-поля не описаны в TaskCreate",
      ok: readOnlyNotInCreate,
      hint: "Уберите id, createdAt и другие readOnly-поля из схемы создания.",
    },
  ];
}

function validateTaskSecurity(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const securitySchemes = getComponentsSection(spec, "securitySchemes");
  const responseComponents = getComponentsSection(spec, "responses");
  const bearerAuth = securitySchemes.bearerAuth;

  const getTasks = getOperation(spec, "/tasks", "get");
  const getTaskById = getOperation(spec, "/tasks/{taskId}", "get");
  const deleteTask = getOperation(spec, "/tasks/{taskId}", "delete");

  const isAnonymous = (operation) =>
    Boolean(
      operation &&
        Array.isArray(operation.security) &&
        operation.security.length === 0
    );

  const unauthorizedEntry = Object.entries(responseComponents).find(
    ([key]) => /unauth/i.test(key)
  );

  const globalSecurityOk = Boolean(
    isPlainObject(spec) &&
      Array.isArray(spec.security) &&
      spec.security.some(
        (entry) => isPlainObject(entry) && "bearerAuth" in entry
      )
  );

  const unauthorizedOk = Boolean(
    unauthorizedEntry &&
      isPlainObject(unauthorizedEntry[1]) &&
      getComponentResponseUsage(spec, "401")
  );

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "bearer-auth",
      label: "securitySchemes.bearerAuth (http, bearer, JWT)",
      ok: Boolean(
        isPlainObject(bearerAuth) &&
          bearerAuth.type === "http" &&
          bearerAuth.scheme === "bearer" &&
          bearerAuth.bearerFormat === "JWT"
      ),
      hint: "Опишите bearerAuth: type: http, scheme: bearer, bearerFormat: JWT.",
    },
    {
      key: "global-security",
      label: "Глобально применён security: [{ bearerAuth: [] }]",
      ok: globalSecurityOk,
      hint: "Добавьте на верхний уровень security: [{ bearerAuth: [] }].",
    },
    {
      key: "anonymous-get-list",
      label: "GET /tasks разрешает анонимный доступ (security: [])",
      ok: isAnonymous(getTasks),
      hint: "Добавьте в GET /tasks поле security: [].",
    },
    {
      key: "anonymous-get-by-id",
      label: "GET /tasks/{taskId} разрешает анонимный доступ",
      ok: isAnonymous(getTaskById),
      hint: "Добавьте в GET /tasks/{taskId} поле security: [].",
    },
    {
      key: "unauthorized-response",
      label: "Ответ 401 описан через components.responses",
      ok: unauthorizedOk,
      hint: "Добавьте Unauthorized в components.responses и используйте $ref в ответе 401.",
    },
    {
      key: "delete-403",
      label: "DELETE /tasks/{taskId} описывает ответ 403",
      ok: Boolean(resolveOperationResponse(spec, deleteTask, "403")),
      hint: "Добавьте ответ 403 для DELETE /tasks/{taskId}.",
    },
  ];
}

function validateTaskList(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const schemas = getSchemas(spec);
  const getTasks = getOperation(spec, "/tasks", "get");
  const taskListSchema = schemas.TaskList;
  const taskListProperties =
    isPlainObject(taskListSchema) && isPlainObject(taskListSchema.properties)
      ? taskListSchema.properties
      : null;

  const taskListOk = Boolean(
    isPlainObject(taskListProperties) &&
      taskListProperties.items &&
      taskListProperties.items.type === "array" &&
      hasRef(taskListProperties.items.items, "#/components/schemas/Task") &&
      taskListProperties.total?.type === "integer" &&
      taskListProperties.limit?.type === "integer" &&
      taskListProperties.offset?.type === "integer"
  );

  const response200Schema = getResolvedResponseSchema(spec, getTasks, "200");
  const response200Media = getResolvedResponseMedia(spec, getTasks, "200");

  const statusSchema = getParameterSchema(
    findParameter(spec, getTasks, "status", "query")
  );
  const prioritySchema = getParameterSchema(
    findParameter(spec, getTasks, "priority", "query")
  );
  const searchSchema = getParameterSchema(
    findParameter(spec, getTasks, "search", "query")
  );
  const sortSchema = getParameterSchema(
    findParameter(spec, getTasks, "sort", "query")
  );
  const orderSchema = getParameterSchema(
    findParameter(spec, getTasks, "order", "query")
  );
  const limitSchema = getParameterSchema(
    findParameter(spec, getTasks, "limit", "query")
  );
  const offsetSchema = getParameterSchema(
    findParameter(spec, getTasks, "offset", "query")
  );

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "task-list-schema",
      label: "TaskList описан в components.schemas",
      ok: taskListOk,
      hint: "Опишите TaskList с полями items ([Task]), total, limit, offset.",
    },
    {
      key: "response-task-list",
      label: "GET /tasks возвращает TaskList",
      ok: hasRef(response200Schema, "#/components/schemas/TaskList"),
      hint: "Укажите в ответе 200 схему TaskList через $ref.",
    },
    {
      key: "status-param",
      label: "Query-параметр status (enum)",
      ok: Boolean(
        statusSchema &&
          Array.isArray(statusSchema.enum) &&
          statusSchema.enum.length > 0
      ),
      hint: "Добавьте status с enum значений.",
    },
    {
      key: "priority-param",
      label: "Query-параметр priority (enum low/medium/high)",
      ok: Boolean(
        prioritySchema &&
          Array.isArray(prioritySchema.enum) &&
          ["low", "medium", "high"].every((value) =>
            prioritySchema.enum.includes(value)
          )
      ),
      hint: "Добавьте priority с enum: [low, medium, high].",
    },
    {
      key: "search-param",
      label: "Query-параметр search (string, minLength 1)",
      ok: Boolean(
        searchSchema &&
          searchSchema.type === "string" &&
          searchSchema.minLength === 1
      ),
      hint: "Добавьте search: type: string, minLength: 1.",
    },
    {
      key: "sort-param",
      label: "Query-параметр sort (enum createdAt/priority/title)",
      ok: Boolean(
        sortSchema &&
          Array.isArray(sortSchema.enum) &&
          ["createdAt", "priority", "title"].every((value) =>
            sortSchema.enum.includes(value)
          )
      ),
      hint: "Добавьте sort с enum: [createdAt, priority, title].",
    },
    {
      key: "order-param",
      label: "Query-параметр order (enum asc/desc, default asc)",
      ok: Boolean(
        orderSchema &&
          Array.isArray(orderSchema.enum) &&
          ["asc", "desc"].every((value) => orderSchema.enum.includes(value)) &&
          orderSchema.default === "asc"
      ),
      hint: "Добавьте order с enum: [asc, desc] и default: asc.",
    },
    {
      key: "limit-param",
      label: "Query-параметр limit (1..100)",
      ok: Boolean(
        limitSchema &&
          limitSchema.type === "integer" &&
          limitSchema.minimum === 1 &&
          limitSchema.maximum === 100
      ),
      hint: "Добавьте limit: integer, minimum: 1, maximum: 100.",
    },
    {
      key: "offset-param",
      label: "Query-параметр offset (>= 0)",
      ok: Boolean(
        offsetSchema &&
          offsetSchema.type === "integer" &&
          offsetSchema.minimum === 0
      ),
      hint: "Добавьте offset: integer, minimum: 0.",
    },
    {
      key: "response-examples",
      label: "Пример ответа 200 описан через examples",
      ok: Boolean(
        isPlainObject(response200Media) &&
          isPlainObject(response200Media.examples) &&
          Object.keys(response200Media.examples).length > 0
      ),
      hint: "Добавьте пример ответа в content.application/json.examples.",
    },
    {
      key: "response-400",
      label: "Для некорректных параметров описан ответ 400",
      ok: Boolean(resolveOperationResponse(spec, getTasks, "400")),
      hint: "Добавьте ответ 400 для GET /tasks.",
    },
  ];
}

function validateTaskNested(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const schemas = getSchemas(spec);
  const getComments = getOperation(
    spec,
    "/tasks/{taskId}/comments",
    "get"
  );
  const postComment = getOperation(
    spec,
    "/tasks/{taskId}/comments",
    "post"
  );
  const postBatch = getOperation(spec, "/tasks/batch", "post");
  const deleteBatch = getOperation(spec, "/tasks/batch", "delete");

  const commentSchema = schemas.Comment;
  const commentProperties =
    isPlainObject(commentSchema) && isPlainObject(commentSchema.properties)
      ? commentSchema.properties
      : null;
  const createCommentSchema = schemas.CommentCreate;
  const createCommentProperties =
    isPlainObject(createCommentSchema) &&
    isPlainObject(createCommentSchema.properties)
      ? createCommentSchema.properties
      : null;

  const commentsResponseSchema = getResolvedResponseSchema(
    spec,
    getComments,
    "200"
  );
  const getCommentsOk = Boolean(
    getComments &&
      commentsResponseSchema &&
      commentsResponseSchema.type === "array" &&
      hasRef(commentsResponseSchema.items, "#/components/schemas/Comment")
  );

  const commentRequestBodySchema = getResolvedRequestBodySchema(
    spec,
    postComment
  );
  const postCommentOk = Boolean(
    postComment &&
      hasRef(commentRequestBodySchema, "#/components/schemas/CommentCreate") &&
      resolveOperationResponse(spec, postComment, "201")
  );

  const batchCreateSchema = resolveSchema(
    spec,
    getResolvedRequestBodySchema(spec, postBatch)
  );
  const batchCreateOk = Boolean(
    postBatch &&
      isPlainObject(batchCreateSchema) &&
      batchCreateSchema.type === "array" &&
      batchCreateSchema.maxItems === 50 &&
      hasRef(batchCreateSchema.items, "#/components/schemas/TaskCreate")
  );

  const batchResponseSchema = resolveSchema(
    spec,
    getResolvedResponseSchema(spec, postBatch, "207")
  );
  const batchResponseOk = Boolean(
    postBatch &&
      isPlainObject(batchResponseSchema) &&
      schemaHasFields(spec, batchResponseSchema, ["created", "errors"])
  );

  const batchDeleteSchema = resolveSchema(
    spec,
    getResolvedRequestBodySchema(spec, deleteBatch)
  );
  const batchDeleteOk = Boolean(
    deleteBatch &&
      isPlainObject(batchDeleteSchema) &&
      batchDeleteSchema.type === "array" &&
      isPlainObject(batchDeleteSchema.items) &&
      batchDeleteSchema.items.type === "integer" &&
      resolveOperationResponse(spec, deleteBatch, "204") &&
      resolveOperationResponse(spec, deleteBatch, "400")
  );

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "get-comments",
      label: "GET /tasks/{taskId}/comments возвращает Comment[]",
      ok: getCommentsOk,
      hint: "Опишите GET /tasks/{taskId}/comments с ответом 200 — массивом Comment.",
    },
    {
      key: "post-comment",
      label: "POST /tasks/{taskId}/comments принимает CommentCreate и возвращает 201",
      ok: postCommentOk,
      hint: "Опишите POST комментария с requestBody CommentCreate и ответом 201.",
    },
    {
      key: "comment-schema",
      label: "Comment содержит id, taskId, text, author, createdAt",
      ok: Boolean(
        isPlainObject(commentProperties) &&
          ["id", "taskId", "text", "author", "createdAt"].every(
            (field) => isPlainObject(commentProperties[field])
          )
      ),
      hint: "Опишите Comment в components.schemas с полями id, taskId, text, author, createdAt.",
    },
    {
      key: "comment-create-schema",
      label: "CommentCreate содержит text и author",
      ok: Boolean(
        isPlainObject(createCommentProperties) &&
          isPlainObject(createCommentProperties.text) &&
          isPlainObject(createCommentProperties.author)
      ),
      hint: "Опишите CommentCreate с полями text и author.",
    },
    {
      key: "post-batch",
      label: "POST /tasks/batch принимает массив TaskCreate (maxItems 50)",
      ok: batchCreateOk,
      hint: "Опишите POST /tasks/batch с requestBody — массивом TaskCreate и maxItems: 50.",
    },
    {
      key: "batch-207",
      label: "Ответ 207 содержит результаты created и errors",
      ok: batchResponseOk,
      hint: "Опишите ответ 207 (Multi-Status) со схемой результатов created и errors.",
    },
    {
      key: "delete-batch",
      label: "DELETE /tasks/batch принимает массив id и возвращает 204/400",
      ok: batchDeleteOk,
      hint: "Опишите DELETE /tasks/batch с массивом integer id и ответами 204 и 400.",
    },
  ];
}

function validateTaskExpert(text) {
  const { spec, errorResults } = parseYamlText(text);

  if (errorResults) {
    return errorResults;
  }

  const openapi =
    isPlainObject(spec) && typeof spec.openapi === "string"
      ? spec.openapi
      : "";
  const operations = collectOperations(spec);
  const schemas = getSchemas(spec);
  const schemaEntries = Object.entries(schemas);
  const componentExamples = getComponentsSection(spec, "examples");

  const serversOk = Boolean(
    isPlainObject(spec) &&
      Array.isArray(spec.servers) &&
      spec.servers.length >= 2 &&
      spec.servers.every((server) => isPlainObject(server)) &&
      spec.servers.some(
        (server) =>
          isPlainObject(server.variables) &&
          Object.keys(server.variables).length > 0
      )
  );

  const usedTags = new Set();
  for (const { operation } of operations) {
    if (Array.isArray(operation.tags)) {
      operation.tags.forEach((tag) => usedTags.add(tag));
    }
  }
  const requiredTags = ["Tasks", "Comments", "Batch", "Auth"];
  const missingTags = requiredTags.filter((tag) => !usedTags.has(tag));

  const hasOperationMeta = (operation) =>
    typeof operation.summary === "string" &&
    operation.summary.trim().length > 0 &&
    typeof operation.description === "string" &&
    operation.description.trim().length > 0 &&
    typeof operation.operationId === "string" &&
    operation.operationId.trim().length > 0 &&
    Array.isArray(operation.tags) &&
    operation.tags.length > 0;

  const incompleteOperations = operations.filter(
    ({ operation }) => !hasOperationMeta(operation)
  );

  const incompleteSchemas = schemaEntries.filter(
    ([, schema]) =>
      !(
        isPlainObject(schema) &&
        typeof schema.description === "string" &&
        schema.description.trim().length > 0 &&
        (schema.example !== undefined ||
          (isPlainObject(schema.examples) &&
            Object.keys(schema.examples).length > 0))
      )
  );

  const requiredExampleCodes = ["200", "201", "400", "404", "401"];
  const missingExampleCodes = requiredExampleCodes.filter(
    (code) =>
      !operations.some(({ operation }) =>
        responseUsesComponentExample(spec, operation, code)
      )
  );

  const externalDocsOk = Boolean(
    isPlainObject(spec) &&
      isPlainObject(spec.externalDocs) &&
      typeof spec.externalDocs.url === "string" &&
      spec.externalDocs.url.trim().length > 0
  );

  const allRefs = collectRefs(spec);
  const brokenRefs = [...new Set(allRefs)].filter(
    (ref) => ref.startsWith("#/") && resolveLocalRef(spec, ref) === null
  );

  const combinedOperations = [
    ["/tasks", "get"],
    ["/tasks", "post"],
    ["/tasks/{taskId}", "get"],
    ["/tasks/{taskId}", "put"],
    ["/tasks/{taskId}", "patch"],
    ["/tasks/{taskId}", "delete"],
  ];
  const missingCombined = combinedOperations
    .filter(([path, method]) => !getOperation(spec, path, method))
    .map(([path, method]) => `${method.toUpperCase()} ${path}`);

  return [
    {
      key: "yaml",
      label: "Корректный синтаксис YAML",
      ok: true,
    },
    {
      key: "openapi-version",
      label: "Указана версия OpenAPI 3.x",
      ok: /^3\.\d+\.\d+$/.test(openapi),
      hint: "Укажите openapi: 3.0.3 или другую версию 3.x.",
    },
    {
      key: "servers",
      label: "Добавлены servers (dev/prod) с variables",
      ok: serversOk,
      hint: "Добавьте минимум два servers и опишите переменные в variables.",
    },
    {
      key: "tags",
      label: "Операции разбиты по тегам Tasks, Comments, Batch, Auth",
      ok: missingTags.length === 0,
      hint: missingTags.length
        ? `Не хватает тегов: ${missingTags.join(", ")}.`
        : undefined,
    },
    {
      key: "operation-meta",
      label: "У каждой операции есть summary, description, operationId и tags",
      ok: operations.length > 0 && incompleteOperations.length === 0,
      hint: incompleteOperations.length
        ? `Проверьте: ${incompleteOperations
            .slice(0, 3)
            .map(({ method, path }) => `${method.toUpperCase()} ${path}`)
            .join(", ")}.`
        : "Добавьте хотя бы одну операцию.",
    },
    {
      key: "schema-meta",
      label: "У каждой схемы есть description и example",
      ok: schemaEntries.length > 0 && incompleteSchemas.length === 0,
      hint: incompleteSchemas.length
        ? `Добавьте description и example схемам: ${incompleteSchemas
            .slice(0, 3)
            .map(([name]) => name)
            .join(", ")}.`
        : "Добавьте схемы в components.schemas.",
    },
    {
      key: "component-examples",
      label: "components.examples используется для 200/201/400/404/401",
      ok:
        Object.keys(componentExamples).length > 0 &&
        missingExampleCodes.length === 0,
      hint: missingExampleCodes.length
        ? `Добавьте именованные примеры через $ref для ответов: ${missingExampleCodes.join(", ")}.`
        : "Добавьте components.examples.",
    },
    {
      key: "external-docs",
      label: "Добавлен externalDocs",
      ok: externalDocsOk,
      hint: "Добавьте externalDocs с полем url.",
    },
    {
      key: "extensions",
      label: "Добавлены расширения x-",
      ok: hasExtensionKey(spec),
      hint: "Добавьте расширение, например x-audit: true или x-rate-limit.",
    },
    {
      key: "refs",
      label: "Все локальные $ref корректно разрешаются",
      ok: brokenRefs.length === 0,
      hint: brokenRefs.length
        ? `Проверьте ссылки: ${brokenRefs.slice(0, 3).join(", ")}.`
        : undefined,
    },
    {
      key: "combined-operations",
      label: "Контракт объединяет CRUD-операции из заданий 1–9",
      ok: missingCombined.length === 0,
      hint: missingCombined.length
        ? `Не хватает: ${missingCombined.join(", ")}.`
        : undefined,
    },
  ];
}

const TASKS = [
  {
    id: "todo-basic",
    title: "API для списка задач",
    description:
      "Опишите REST API сервиса задач (To-Do) в формате OpenAPI 3.x на языке YAML. Слева — редактор, справа — живой предпросмотр Swagger UI.",
    level: null,
    goal: null,
    requirements: [
      "Укажите версию OpenAPI и блок info с title и version.",
      "Опишите resource /tasks с методом GET для получения списка.",
      "Добавьте метод POST для создания задачи.",
      "Опишите блоки responses для операций.",
      "Опишите модель Task в components.schemas.",
    ],
    criteria: null,
    defaultSpec: DEFAULT_SPEC,
    validate: validateTaskBasic,
  },
  {
    id: "todo-get",
    title: "Базовый To-Do API (GET /tasks)",
    description: null,
    level: "начальный",
    goal: "научиться описывать минимальный контракт.",
    requirements: [
      "Укажите openapi: 3.0.3 (или 3.1.0).",
      "Блок info с title, version, description.",
      "Опишите GET /tasks — получение списка задач.",
      "Ответ 200 возвращает массив объектов Task.",
      "Опишите модель Task в components.schemas с полями: id (integer), title (string), done (boolean).",
      "Добавьте tags: [Tasks].",
    ],
    criteria:
      "Swagger UI отображает операцию, модель Task видна в разделе Schemas, ответ 200 ссылается на #/components/schemas/Task.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskGet,
  },
  {
    id: "todo-post",
    title: "Создание задачи (POST /tasks)",
    description: null,
    level: "начальный",
    goal: "освоить requestBody и коды ответов.",
    requirements: [
      "Добавьте POST /tasks с requestBody (required: true), content application/json.",
      "Схема запроса — TaskCreate (только title, опционально description).",
      "Ответы: 201 (созданная задача типа Task), 400 (ошибка валидации).",
      "Опишите схему Error в components.schemas (code, message).",
      "Укажите operationId: createTask.",
    ],
    criteria:
      "В UI видно тело запроса с примером, ответы 201 и 400, ссылки на схемы корректны.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskPost,
  },
  {
    id: "todo-parameters",
    title: "Работа с path- и query-параметрами",
    description: null,
    level: "начальный–средний",
    goal: "научиться описывать параметры.",
    requirements: [
      "Добавьте GET /tasks/{taskId} — получение задачи по id.",
      "Path-параметр taskId (integer, required, example).",
      "Ответы: 200 (Task), 404 (Error).",
      "Добавьте в GET /tasks query-параметры:",
      "status (enum: all, active, done), default all.",
      "limit (integer, min 1, max 100, default 20).",
      "offset (integer, min 0, default 0).",
      "Опишите parameters на уровне операции (не только inline).",
    ],
    criteria:
      "В Swagger UI параметры отображаются с типами, enum и значениями по умолчанию; 404 описан.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskParameters,
  },
  {
    id: "todo-crud",
    title: "Полный CRUD",
    description: null,
    level: "средний",
    goal: "закрепить все HTTP-методы.",
    requirements: [
      "Реализуйте в контракте:",
      "GET /tasks — список.",
      "POST /tasks — создание (201).",
      "GET /tasks/{taskId} — чтение (200/404).",
      "PUT /tasks/{taskId} — полное обновление (200/400/404).",
      "PATCH /tasks/{taskId} — частичное обновление (200/400/404).",
      "DELETE /tasks/{taskId} — удаление (204/404).",
      "Для PUT используйте схему TaskUpdate (все поля обязательны).",
      "Для PATCH — схему TaskPatch (все поля опциональны).",
      "Для DELETE ответ 204 без тела.",
    ],
    criteria:
      "Все 6 операций отображаются, коды ответов логичны, схемы переиспользуются через $ref.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskCrud,
  },
  {
    id: "todo-components",
    title: "Переиспользуемые компоненты",
    description: null,
    level: "средний",
    goal: "научиться выносить общие элементы.",
    requirements: [
      "Вынесите в components.parameters:",
      "TaskIdParam (path, integer).",
      "LimitParam, OffsetParam (query).",
      "Вынесите в components.responses:",
      "NotFound (404 с Error).",
      "BadRequest (400 с Error).",
      "Используйте $ref во всех операциях вместо inline-описаний.",
      "Добавьте components.examples с примером ошибки 404.",
    ],
    criteria:
      "В YAML нет дублирования параметров/ответов; UI корректно резолвит ссылки.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskReusable,
  },
  {
    id: "todo-constraints",
    title: "Валидация и ограничения",
    description: null,
    level: "средний",
    goal: "освоить JSON Schema-ограничения.",
    requirements: [
      "В TaskCreate.title: minLength: 1, maxLength: 120, pattern (например, запрет только пробелов).",
      "В TaskCreate.description: maxLength: 1000.",
      "В Task: id — minimum: 1, readOnly: true.",
      "Добавьте поле createdAt (string, format: date-time, readOnly: true).",
      "Добавьте поле priority (enum: low, medium, high, default medium).",
      "Добавьте additionalProperties: false в схему создания.",
    ],
    criteria:
      "UI показывает ограничения; примеры валидны; readOnly поля не попадают в requestBody.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskConstraints,
  },
  {
    id: "todo-security",
    title: "Аутентификация и безопасность",
    description: null,
    level: "средний–сложный",
    goal: "описать security-схемы.",
    requirements: [
      "Добавьте components.securitySchemes:",
      "bearerAuth (type: http, scheme: bearer, bearerFormat: JWT).",
      "Примените глобально security: [{ bearerAuth: [] }].",
      "Для GET /tasks и GET /tasks/{taskId} разрешите анонимный доступ (security: []).",
      "Опишите ответ 401 (Unauthorized) через components.responses.",
      "Добавьте 403 для DELETE /tasks/{taskId} (например, «нельзя удалить чужую задачу»).",
    ],
    criteria:
      "В UI появилась кнопка Authorize; операции корректно показывают замок/отсутствие замка.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskSecurity,
  },
  {
    id: "todo-list",
    title: "Пагинация, фильтрация и сортировка",
    description: null,
    level: "сложный",
    goal: "спроектировать «взрослый» list-endpoint.",
    requirements: [
      "GET /tasks возвращает объект TaskList:",
      "items: [Task], total: integer, limit: integer, offset: integer.",
      "Query-параметры:",
      "status (enum), priority (enum), search (string, minLength 1).",
      "sort (enum: createdAt, priority, title), order (enum: asc, desc, default asc).",
      "limit (1..100), offset (>=0).",
      "Опишите пример ответа через examples.",
      "Добавьте 400 при некорректных параметрах.",
    ],
    criteria:
      "Схема TaskList в Schemas, примеры отображаются, все параметры типизированы.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskList,
  },
  {
    id: "todo-nested",
    title: "Вложенные ресурсы и массовые операции",
    description: null,
    level: "сложный",
    goal: "освоить вложенность и batch-операции.",
    requirements: [
      "Добавьте ресурс /tasks/{taskId}/comments:",
      "GET — список комментариев (Comment[]).",
      "POST — создание комментария (CommentCreate → 201).",
      "Опишите модели Comment (id, taskId, text, author, createdAt) и CommentCreate (text, author).",
      "Добавьте POST /tasks/batch — массовое создание:",
      "requestBody — массив TaskCreate (maxItems: 50).",
      "Ответ 207 (Multi-Status) с массивом результатов (created / errors).",
      "Добавьте DELETE /tasks/batch с телом запроса (массив id) — ответ 204/400.",
    ],
    criteria:
      "Вложенные пути отображаются, batch-схемы описаны, 207 корректен.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskNested,
  },
  {
    id: "todo-expert",
    title: "Полноценный контракт с примерами, тегами и расширениями",
    description: null,
    level: "эксперт",
    goal: "собрать всё вместе и оформить «продакшн-спеку».",
    requirements: [
      "Объедините лучшее из заданий 1–9 в один файл.",
      "Добавьте servers (dev/prod) с переменными (variables).",
      "Разбейте операции по тегам: Tasks, Comments, Batch, Auth.",
      "Для каждой операции — summary, description, operationId, tags.",
      "Для каждой схемы — description и минимум один example.",
      "Используйте components.examples (именованные примеры) для 200/201/400/404/401.",
      "Добавьте externalDocs.",
      "Добавьте расширения x- (например, x-rate-limit, x-audit: true).",
      "Проверьте спеку валидатором (например, swagger-cli validate или Spectral).",
    ],
    criteria:
      "Спек проходит валидацию OpenAPI 3.x, UI отображает все теги, примеры, серверы, Authorize; нет «пустых» описаний.",
    defaultSpec: BASIC_TODO_SPEC,
    validate: validateTaskExpert,
  },
];

function CheckIcon({ ok }) {
  return (
    <span
      className={`swagger-result-icon ${ok ? "ok" : "fail"}`}
      aria-hidden="true"
    >
      {ok ? "✓" : "✕"}
    </span>
  );
}

export default function Swagger({ setPage }) {
  const [activeTaskId, setActiveTaskId] = useState(TASKS[0].id);
  const [taskStates, setTaskStates] = useState(() =>
    Object.fromEntries(
      TASKS.map((task) => [
        task.id,
        {
          yaml: readStoredContent(task),
          checkResults: null,
          checkedAt: "",
        },
      ])
    )
  );
  const [taskStatuses, setTaskStatuses] = useState(() =>
    Object.fromEntries(TASKS.map((task) => [task.id, readStoredStatus(task)]))
  );
  const [runtimeStatus, setRuntimeStatus] = useState("loading");
  const [runtimeError, setRuntimeError] = useState("");
  const [specError, setSpecError] = useState(null);

  const previewRef = useRef(null);
  const previewInstanceRef = useRef(null);

  const activeTaskIndex = TASKS.findIndex((task) => task.id === activeTaskId);
  const activeTask =
    TASKS[activeTaskIndex >= 0 ? activeTaskIndex : 0];
  const activeState = taskStates[activeTask.id];
  const yaml = activeState.yaml;
  const checkResults = activeState.checkResults;
  const checkedAt = activeState.checkedAt;
  const savedStatus = taskStatuses[activeTask.id];

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  useEffect(() => {
    let cancelled = false;

    ensureStylesheet(SWAGGER_UI_CSS);

    Promise.all([loadScript(JS_YAML_JS), loadScript(SWAGGER_UI_JS)])
      .then(() => {
        if (!cancelled) {
          setRuntimeStatus("ready");
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setRuntimeError(error.message);
          setRuntimeStatus("error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(contentKey(activeTask.id), yaml);
      } catch {
        /* localStorage может быть недоступен */
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [activeTask.id, yaml]);

  useEffect(() => {
    if (runtimeStatus !== "ready") {
      return;
    }

    const jsyaml = window.jsyaml;
    const SwaggerUIBundle = window.SwaggerUIBundle;

    if (!jsyaml || !SwaggerUIBundle) {
      return;
    }

    let spec;

    try {
      spec = jsyaml.load(yaml);
    } catch (error) {
      if (previewRef.current) {
        previewRef.current.innerHTML = "";
      }
      setSpecError(error.message || "Не удалось разобрать YAML.");
      return;
    }

    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      if (previewRef.current) {
        previewRef.current.innerHTML = "";
      }
      setSpecError("Спецификация должна быть YAML-объектом.");
      return;
    }

    setSpecError(null);

    const timer = setTimeout(() => {
      const node = previewRef.current;

      if (!node) {
        return;
      }

      node.innerHTML = "";

      try {
        previewInstanceRef.current = SwaggerUIBundle({
          dom_id: "#swagger-preview",
          spec,
          docExpansion: "list",
          defaultModelsExpandDepth: 1,
          tryItOutEnabled: false,
          supportedSubmitMethods: [],
          deepLinking: false,
          filter: true,
        });
      } catch (error) {
        setSpecError(error.message || "Swagger UI не смог отрисовать спецификацию.");
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [yaml, runtimeStatus]);

  const allPassed = Boolean(checkResults && checkResults.every((r) => r.ok));

  const updateActiveState = (patch) => {
    setTaskStates((prev) => ({
      ...prev,
      [activeTask.id]: {
        ...prev[activeTask.id],
        ...patch,
      },
    }));
  };

  const handleYamlChange = (value) => {
    updateActiveState({ yaml: value });
  };

  const handleCheck = () => {
    if (runtimeStatus !== "ready") {
      return;
    }

    const results = activeTask.validate(yaml);
    const passed = results.filter((result) => result.ok).length;
    const status = {
      allPassed: passed === results.length,
      passed,
      total: results.length,
      checkedAt: new Date().toISOString(),
    };
    const formattedCheckedAt = new Date().toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });

    updateActiveState({
      checkResults: results,
      checkedAt: formattedCheckedAt,
    });
    setTaskStatuses((prev) => ({
      ...prev,
      [activeTask.id]: status,
    }));

    try {
      localStorage.setItem(statusKey(activeTask.id), JSON.stringify(status));
    } catch {
      /* localStorage может быть недоступен */
    }
  };

  const handleReset = () => {
    updateActiveState({
      yaml: activeTask.defaultSpec,
      checkResults: null,
      checkedAt: "",
    });
    setTaskStatuses((prev) => ({
      ...prev,
      [activeTask.id]: null,
    }));

    try {
      localStorage.removeItem(statusKey(activeTask.id));
    } catch {
      /* localStorage может быть недоступен */
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(yaml);
    } catch {
      /* буфер обмена может быть недоступен */
    }
  };

  return (
    <div className="swagger-page">
      <div className="grade-header">
        <button className="back-btn" onClick={() => setPage("main")}>
          ←
        </button>
        <h1>Swagger</h1>
      </div>

      <div className="swagger-layout">
        <section className="swagger-task">
          <div className="swagger-task-nav" role="tablist" aria-label="Задания">
            <div className="swagger-task-tabs">
              {TASKS.map((task, index) => {
                const isActive = task.id === activeTask.id;
                const isDone = Boolean(taskStatuses[task.id]?.allPassed);

                return (
                  <button
                    key={task.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`swagger-task-tab ${isActive ? "active" : ""} ${
                      isDone ? "done" : ""
                    }`}
                    onClick={() => setActiveTaskId(task.id)}
                  >
                    <span>Задание {index + 1}</span>
                    {isDone && (
                      <span className="swagger-task-tab-check" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="swagger-task-head">
            <h2>
              Задание {activeTaskIndex + 1}: {activeTask.title}
            </h2>
            {savedStatus?.allPassed && (
              <span className="swagger-badge-pass">Выполнено</span>
            )}
          </div>

          {activeTask.description && (
            <p className="swagger-task-text">{activeTask.description}</p>
          )}

          {activeTask.level && (
            <div className="swagger-task-meta">
              <p className="swagger-task-text">
                <strong>Уровень:</strong> {activeTask.level}
              </p>
              <p className="swagger-task-text">
                <strong>Цель:</strong> {activeTask.goal}
              </p>
            </div>
          )}

          <p className="swagger-task-text swagger-task-subtitle">
            <strong>Требования:</strong>
          </p>

          <ul className="swagger-task-list">
            {activeTask.requirements.map((requirement) => (
              <li key={requirement}>{requirement}</li>
            ))}
          </ul>

          {activeTask.criteria && (
            <p className="swagger-task-criteria">
              <strong>Критерии проверки:</strong> {activeTask.criteria}
            </p>
          )}

          <div className="swagger-task-actions">
            <button
              type="button"
              className="swagger-check-btn"
              onClick={handleCheck}
              disabled={runtimeStatus !== "ready"}
            >
              Проверить
            </button>
            <button
              type="button"
              className="swagger-reset-btn"
              onClick={handleReset}
            >
              Сбросить
            </button>
            {runtimeStatus === "loading" && (
              <span className="swagger-task-status">Загрузка библиотек…</span>
            )}
            {runtimeStatus === "error" && (
              <span className="swagger-task-status error">
                Не удалось загрузить Swagger UI.
              </span>
            )}
            {checkedAt && (
              <span className="swagger-task-status">
                Проверено в {checkedAt}
              </span>
            )}
          </div>

          {checkResults && (
            <div className="swagger-results">
              <div
                className={`swagger-results-summary ${allPassed ? "ok" : "fail"}`}
              >
                {allPassed
                  ? "Отлично! Все требования выполнены."
                  : `Выполнено ${
                      checkResults.filter((r) => r.ok).length
                    } из ${checkResults.length} требований.`}
              </div>

              <ul className="swagger-results-list">
                {checkResults.map((result) => (
                  <li
                    key={result.key}
                    className={`swagger-result-item ${
                      result.ok ? "ok" : "fail"
                    }`}
                  >
                    <CheckIcon ok={result.ok} />
                    <div className="swagger-result-body">
                      <span className="swagger-result-label">
                        {result.label}
                      </span>
                      {!result.ok && result.hint && (
                        <span className="swagger-result-hint">
                          {result.hint}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="swagger-split">
          <div className="swagger-pane swagger-editor-pane">
            <div className="swagger-pane-head">
              <span>YAML</span>
              <button
                type="button"
                className="swagger-copy-btn"
                onClick={handleCopy}
              >
                Копировать
              </button>
            </div>
            <textarea
              className="swagger-editor"
              value={yaml}
              onChange={(event) => handleYamlChange(event.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="Редактор OpenAPI спецификации"
            />
          </div>

          <div className="swagger-pane swagger-preview-pane">
            <div className="swagger-pane-head">
              <span>Предпросмотр Swagger UI</span>
            </div>
            <div className="swagger-preview-body">
              {runtimeStatus === "loading" && (
                <div className="swagger-preview-state">
                  Загрузка Swagger UI…
                </div>
              )}
              {runtimeStatus === "error" && (
                <div className="swagger-preview-state error">
                  {runtimeError}
                </div>
              )}
              {runtimeStatus === "ready" && specError && (
                <div className="swagger-spec-error">
                  Ошибка спецификации: {specError}
                </div>
              )}
              <div
                id="swagger-preview"
                ref={previewRef}
                className="swagger-preview-ui"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
