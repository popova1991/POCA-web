import { useEffect, useLayoutEffect, useRef, useState } from "react";

const STORAGE_CONTENT_KEY = "speca:swagger:content";
const STORAGE_STATUS_KEY = "speca:swagger:status";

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

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "options", "head"];

const scriptPromises = {};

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

function readStoredContent() {
  try {
    const stored = localStorage.getItem(STORAGE_CONTENT_KEY);
    return stored === null ? DEFAULT_SPEC : stored;
  } catch {
    return DEFAULT_SPEC;
  }
}

function readStoredStatus() {
  try {
    const raw = localStorage.getItem(STORAGE_STATUS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function validateSpecText(text) {
  const jsyaml = typeof window !== "undefined" ? window.jsyaml : null;

  if (!jsyaml) {
    return [
      {
        key: "runtime",
        label: "Swagger-редактор загружен",
        ok: false,
        hint: "Дождитесь загрузки библиотек и повторите проверку.",
      },
    ];
  }

  let spec;

  try {
    spec = jsyaml.load(text);
  } catch (error) {
    return [
      {
        key: "yaml",
        label: "Корректный синтаксис YAML",
        ok: false,
        hint: error.message || "Не удалось разобрать YAML.",
      },
    ];
  }

  const isObject =
    spec !== null && typeof spec === "object" && !Array.isArray(spec);

  const openapi =
    isObject && typeof spec.openapi === "string" ? spec.openapi : "";
  const info = isObject && spec.info ? spec.info : null;
  const paths =
    isObject && spec.paths && typeof spec.paths === "object" ? spec.paths : {};

  const pathEntries = Object.entries(paths);
  const methods = pathEntries.flatMap(([, pathItem]) =>
    pathItem && typeof pathItem === "object"
      ? Object.keys(pathItem).filter((key) => HTTP_METHODS.includes(key))
      : []
  );

  const hasResponses = pathEntries.some(([, pathItem]) =>
    pathItem && typeof pathItem === "object"
      ? Object.entries(pathItem).some(
          ([method, operation]) =>
            HTTP_METHODS.includes(method) &&
            operation &&
            operation.responses &&
            typeof operation.responses === "object" &&
            Object.keys(operation.responses).length > 0
        )
      : false
  );

  const schemas =
    isObject &&
    spec.components &&
    spec.components.schemas &&
    typeof spec.components.schemas === "object"
      ? spec.components.schemas
      : {};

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
  const [yaml, setYaml] = useState(readStoredContent);
  const [runtimeStatus, setRuntimeStatus] = useState("loading");
  const [runtimeError, setRuntimeError] = useState("");
  const [specError, setSpecError] = useState(null);
  const [checkResults, setCheckResults] = useState(null);
  const [checkedAt, setCheckedAt] = useState("");
  const [savedStatus, setSavedStatus] = useState(readStoredStatus);

  const previewRef = useRef(null);
  const previewInstanceRef = useRef(null);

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
        localStorage.setItem(STORAGE_CONTENT_KEY, yaml);
      } catch {
        /* localStorage может быть недоступен */
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [yaml]);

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
      setSpecError(error.message || "Не удалось разобрать YAML.");
      return;
    }

    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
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

  const handleCheck = () => {
    if (runtimeStatus !== "ready") {
      return;
    }

    const results = validateSpecText(yaml);
    const passed = results.filter((result) => result.ok).length;
    const status = {
      allPassed: passed === results.length,
      passed,
      total: results.length,
      checkedAt: new Date().toISOString(),
    };

    setCheckResults(results);
    setCheckedAt(
      new Date().toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
      })
    );
    setSavedStatus(status);

    try {
      localStorage.setItem(STORAGE_STATUS_KEY, JSON.stringify(status));
    } catch {
      /* localStorage может быть недоступен */
    }
  };

  const handleReset = () => {
    setYaml(DEFAULT_SPEC);
    setCheckResults(null);
    setCheckedAt("");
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
          <div className="swagger-task-head">
            <h2>Задание: API для списка задач</h2>
            {savedStatus?.allPassed && (
              <span className="swagger-badge-pass">Выполнено</span>
            )}
          </div>

          <p className="swagger-task-text">
            Опишите REST API сервиса задач (To-Do) в формате{" "}
            <strong>OpenAPI 3.x</strong> на языке YAML. Слева — редактор, справа
            — живой предпросмотр Swagger UI.
          </p>

          <ul className="swagger-task-list">
            <li>Укажите версию OpenAPI и блок info с title и version.</li>
            <li>Опишите resource /tasks с методом GET для получения списка.</li>
            <li>Добавьте метод POST для создания задачи.</li>
            <li>Опишите блоки responses для операций.</li>
            <li>Опишите модель Task в components.schemas.</li>
          </ul>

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
              onChange={(event) => setYaml(event.target.value)}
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
