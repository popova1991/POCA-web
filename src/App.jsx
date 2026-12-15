import { useState, useEffect, lazy, Suspense } from "react";

import Header from "./components/Header";
import Footer from "./components/Footer";
import FeedbackModal from "./components/FeedbackModal";
import UpdatesModal from "./components/UpdatesModal";
import Sidebar from "./components/Sidebar";
import Main from "./components/Main";
import Snowfall from "./components/Snowfall";

import {
  getLatestRelease,
  getRecentReleases,
  getUnseenReleases,
  markReleaseSeen,
} from "./utils/releases";
import { applyTheme, getStoredTheme, saveTheme } from "./utils/theme";
import { isHolidaySeason } from "./utils/holiday";

const Junior = lazy(() => import("./pages/Junior"));
const Middle = lazy(() => import("./pages/Middle"));
const Senior = lazy(() => import("./pages/Senior"));

const BPMN = lazy(() => import("./pages/BPMN"));
const BPMNDetail = lazy(() => import("./pages/BPMNDetail"));

const UML = lazy(() => import("./pages/UML"));
const UMLDetail = lazy(() => import("./pages/UMLDetail"));

const SystemAnalysis = lazy(() => import("./pages/SystemAnalysis"));
const SystemAnalysisDetail = lazy(() => import("./pages/SystemAnalysisDetail"));

const RestApi = lazy(() => import("./pages/RestApi"));
const RestApiDetail = lazy(() => import("./pages/RestApiDetail"));

const GraphQL = lazy(() => import("./pages/GraphQL"));
const GraphQLDetail = lazy(() => import("./pages/GraphQLDetail"));

const DFD = lazy(() => import("./pages/DFD"));
const DFDDetail = lazy(() => import("./pages/DFDDetail"));

const OOP = lazy(() => import("./pages/OOP"));
const OOPDetail = lazy(() => import("./pages/OOPDetail"));

const DesignPatterns = lazy(() => import("./pages/DesignPatterns"));
const DesignPatternsDetail = lazy(() => import("./pages/DesignPatternsDetail"));

const CICD = lazy(() => import("./pages/CICD"));
const CICDDetail = lazy(() => import("./pages/CICDDetail"));

const ProjectDocumentation = lazy(() => import("./pages/ProjectDocumentation"));
const ProjectDocumentationDetail = lazy(() => import("./pages/ProjectDocumentationDetail"));

const Raci = lazy(() => import("./pages/Raci"));
const RaciDetail = lazy(() => import("./pages/RaciDetail"));

const SDLC = lazy(() => import("./pages/SDLC"));
const SDLCDetail = lazy(() => import("./pages/SDLCDetail"));

const Case1 = lazy(() => import("./pages/Case1"));
const Case2 = lazy(() => import("./pages/Case2"));
const Case3 = lazy(() => import("./pages/Case3"));
const Case4 = lazy(() => import("./pages/Case4"));
const Case5 = lazy(() => import("./pages/Case5"));
const Case6 = lazy(() => import("./pages/Case6"));
const Case7 = lazy(() => import("./pages/Case7"));
const Case8 = lazy(() => import("./pages/Case8"));

const Swagger = lazy(() => import("./pages/Swagger"));

const ARTICLE_PAGE_PREFIXES = [
  "bpmn_",
  "uml_",
  "sa_",
  "rest_",
  "graphql_",
  "dfd_",
  "oop_",
  "patterns_",
  "cicd_",
  "pd_",
  "raci_",
  "sdlc_",
];


export default function App() {
  const [page, setPage] = useState("main");
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [theme, setTheme] = useState(getStoredTheme);
  const [holidayEnabled, setHolidayEnabled] = useState(isHolidaySeason);

  const isDarkTheme = theme === "dark";

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    const refreshHoliday = () => setHolidayEnabled(isHolidaySeason());

    const interval = window.setInterval(refreshHoliday, 60 * 60 * 1000);

    document.addEventListener("visibilitychange", refreshHoliday);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshHoliday);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.holiday = holidayEnabled ? "on" : "off";
  }, [holidayEnabled]);

  const toggleTheme = () => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  };

  const [updatesReleases, setUpdatesReleases] = useState(() =>
      getUnseenReleases()
  );
  const latestRelease = getLatestRelease();

  const isArticlePage = ARTICLE_PAGE_PREFIXES.some((prefix) =>
    page.startsWith(prefix)
  );
  const showEdgeSnow =
    holidayEnabled && (page === "main" || isArticlePage);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarItems, setSidebarItems] = useState([]);
  const [sidebarTitle, setSidebarTitle] = useState("");


  const closeUpdates = () => {
    if (updatesReleases.length) {
      markReleaseSeen(updatesReleases[0].id);
    }

    setUpdatesReleases([]);
  };

  const openUpdates = () => {
    setUpdatesReleases(getRecentReleases());
  };

  const handleUpdateNavigate = (targetPage) => {
    closeUpdates();
    setPage(targetPage);
  };


  const sidebarContent = {
    "Грейды системного аналитика": [
      "Junior",
      "Middle",
      "Senior"
    ],

    "Обучающие материалы": [
      "BPMN",
      "UML",
      "Методология системного анализа. Системное мышление.",
      "Объектно-ориентированный подход - основные понятия",
      "Паттерны проектирования",
      "Суть концепции CI/CD. Релизные циклы",
      "Виды проектной документации и ее назначение",
      "Зоны ответственности по ролям в проектной команде. RACI - матрица",
      "SDLC: этапы и процессы разработки ПО",
      "Rest API: рекомендации по дизайну, блокировкам, кешированию и версионированию",
      "GraphQL",
      // "Диаграммы потоков данных DFD"
    ],

    "Hard скилы": [
      "Методология системного анализа. Системное мышление.",
      "SDLC: этапы и процессы разработки ПО",
      "BPMN",
      "UML",
      "Диаграммы потоков данных DFD",
      "Виды проектной документации и ее назначение",
      "Rest API: рекомендации по дизайну, блокировкам, кешированию и версионированию",
      "GraphQL",
      "Объектно-ориентированный подход - основные понятия",
      "Паттерны проектирования",
      "Суть концепции CI/CD. Релизные циклы"
    ],

    "Кейсы для разбора": [
      "Кейс: «Автоматизация согласования отпусков»",
      "Кейс: «Заказ завис в статусе»",
      "Кейс: «Интеграция с внешним сервисом»",
      "Кейс: «У клиента три идентификатора»",
      "Кейс: «Монолит нужно разделить»",
      "Кейс: «Система работает, но пользователи жалуются»",
      "Кейс: «Новая система обработки заявок»",
      "Кейс-встреча: «Изменение тарифа клиента»",
      "Swagger"
    ]
  };


  const openSidebar = (title) => {
    setSidebarTitle(title);
    setSidebarItems(sidebarContent[title] || []);
    setSidebarOpen(true);
  };


  const handleSelect = (item) => {
    setSidebarOpen(false);


    // Грейды

    if (item === "Junior") {
      setPage("junior");
    }

    if (item === "Middle") {
      setPage("middle");
    }

    if (item === "Senior") {
      setPage("senior");
    }


    // Обучающие материалы

    if (item === "BPMN") {
      setPage("bpmn");
    }

    if (item === "UML") {
      setPage("uml");
    }

    if (
        item ===
        "Методология системного анализа. Системное мышление."
    ) {
      setPage("system_analysis");
    }

    if (
        item ===
        "Объектно-ориентированный подход - основные понятия"
    ) {
      setPage("oop");
    }

    if (item === "Паттерны проектирования") {
      setPage("patterns");
    }

    if (item === "Суть концепции CI/CD. Релизные циклы") {
      setPage("cicd");
    }

    if (item === "Виды проектной документации и ее назначение") {
      setPage("project_documentation");
    }

    if (
        item ===
        "Зоны ответственности по ролям в проектной команде. RACI - матрица"
    ) {
      setPage("raci");
    }

    if (item === "SDLC: этапы и процессы разработки ПО") {
      setPage("sdlc");
    }

    if (
        item ===
        "Rest API: рекомендации по дизайну, блокировкам, кешированию и версионированию"
    ) {
      setPage("rest_api");
    }

    if (item === "GraphQL") {
      setPage("graphql");
    }

    if (item === "Диаграммы потоков данных DFD") {
      setPage("dfd");
    }


    // Кейсы

    if (
        item ===
        "Кейс: «Автоматизация согласования отпусков»"
    ) {
      setPage("case1");
    }
    if (
      item ===
      "Кейс: «Заказ завис в статусе»"
    ) {
      setPage("case2");
    }
    if (
      item ===
      "Кейс: «Интеграция с внешним сервисом»"
    ) {
      setPage("case3");
    }
    if (
      item ===
      "Кейс: «У клиента три идентификатора»"
    ) {
      setPage("case4");
    }
    if (
      item ===
      "Кейс: «Монолит нужно разделить»"
    ) {
      setPage("case5");
    }

    if (
      item ===
      "Кейс: «Система работает, но пользователи жалуются»"
    ) {
      setPage("case6");
    }

    if (
      item ===
      "Кейс: «Новая система обработки заявок»"
    ) {
      setPage("case7");
    }
    if (
        item ===
        "Кейс-встреча: «Изменение тарифа клиента»"
    ) {
      setPage("case8");
    }

    if (item === "Swagger") {
      setPage("swagger");
    }
  };


  const renderPage = () => {


    // Главная

    if (page === "main") {
      return (
          <Main
              openSidebar={openSidebar}
              openPage={setPage}
              holidayEnabled={holidayEnabled}
          />
      );
    }


    // Грейды

    if (page === "junior") {
      return <Junior setPage={setPage} />;
    }

    if (page === "middle") {
      return <Middle setPage={setPage} />;
    }

    if (page === "senior") {
      return <Senior setPage={setPage} />;
    }


    // Кейсы

    if (page === "case1") {
      return <Case1 setPage={setPage} />;
    }

    if (page === "case2") {
      return <Case2 setPage={setPage} />;
    }

    if (page === "case3") {
      return <Case3 setPage={setPage} />;
    }

    if (page === "case4") {
      return <Case4 setPage={setPage} />;
    }

    if (page === "case5") {
      return <Case5 setPage={setPage} />;
    }

    if (page === "case6") {
      return <Case6 setPage={setPage} />;
    }

    if (page === "case7") {
      return <Case7 setPage={setPage} />;
    }

    if (page === "case8") {
      return <Case8 setPage={setPage} />;
    }

    if (page === "swagger") {
      return <Swagger setPage={setPage} />;
    }


    // BPMN

    if (page === "bpmn") {
      return <BPMN setPage={setPage} />;
    }

    if (page.startsWith("bpmn_")) {
      return (
          <BPMNDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // UML

    if (page === "uml") {
      return <UML setPage={setPage} />;
    }

    if (page.startsWith("uml_")) {
      return (
          <UMLDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Методология системного анализа.
    // Системное мышление.

    if (page === "system_analysis") {
      return <SystemAnalysis setPage={setPage} />;
    }
    if (page.startsWith("sa_")) {
      return (
          <SystemAnalysisDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Rest API

    if (page === "rest_api") {
      return <RestApi setPage={setPage} />;
    }
    if (page.startsWith("rest_")) {
      return (
          <RestApiDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // GraphQL

    if (page === "graphql") {
      return <GraphQL setPage={setPage} />;
    }
    if (page.startsWith("graphql_")) {
      return (
          <GraphQLDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Диаграммы потоков данных DFD

    if (page === "dfd") {
      return <DFD setPage={setPage} />;
    }
    if (page.startsWith("dfd_")) {
      return (
          <DFDDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Объектно-ориентированный подход

    if (page === "oop") {
      return <OOP setPage={setPage} />;
    }
    if (page.startsWith("oop_")) {
      return (
          <OOPDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Паттерны проектирования

    if (page === "patterns") {
      return <DesignPatterns setPage={setPage} />;
    }
    if (page.startsWith("patterns_")) {
      return (
          <DesignPatternsDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Суть концепции CI/CD. Релизные циклы

    if (page === "cicd") {
      return <CICD setPage={setPage} />;
    }
    if (page.startsWith("cicd_")) {
      return (
          <CICDDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Виды проектной документации и ее назначение

    if (page === "project_documentation") {
      return <ProjectDocumentation setPage={setPage} />;
    }
    if (page.startsWith("pd_")) {
      return (
          <ProjectDocumentationDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // Зоны ответственности по ролям в проектной команде. RACI - матрица

    if (page === "raci") {
      return <Raci setPage={setPage} />;
    }
    if (page.startsWith("raci_")) {
      return (
          <RaciDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    // SDLC: этапы и процессы разработки ПО

    if (page === "sdlc") {
      return <SDLC setPage={setPage} />;
    }
    if (page.startsWith("sdlc_")) {
      return (
          <SDLCDetail
              setPage={setPage}
              page={page}
          />
      );
    }


    return (
        <div>
          Страница не найдена
        </div>
    );
  };


  return (
      <>
        <Header
            onHome={() => setPage("main")}
            onUpdates={openUpdates}
            hasUpdates={Boolean(latestRelease)}
            isDarkTheme={isDarkTheme}
            onToggleTheme={toggleTheme}
            holidayEnabled={holidayEnabled}
        />

        {showEdgeSnow && <Snowfall />}

        <Sidebar
            open={sidebarOpen}
            items={sidebarItems}
            title={sidebarTitle}
            onClose={() => setSidebarOpen(false)}
            onSelect={handleSelect}
        />

        <Suspense fallback={<div>Загрузка...</div>}>
          {renderPage()}
        </Suspense>

        <Footer onFeedback={() => setFeedbackOpen(true)} />
        <FeedbackModal
            open={feedbackOpen}
            onClose={() => setFeedbackOpen(false)}
        />
        <UpdatesModal
            open={updatesReleases.length > 0}
            releases={updatesReleases}
            onClose={closeUpdates}
            onNavigate={handleUpdateNavigate}
        />
      </>
  );
}
