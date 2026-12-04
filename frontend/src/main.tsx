import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type Language = "kk" | "ru";
type TicketStatus = "Принято" | "В работе" | "Решено";
type Category =
  | "Протечка"
  | "Электричество"
  | "Отопление"
  | "Лифт"
  | "Другое";

interface Ticket {
  id: string;
  building_id: string;
  building: string;
  entrance: number;
  description: string;
  category: Category;
  summary: string;
  analysis_source: "ai" | "rules";
  status: TicketStatus;
  created_at: string;
}

interface SimilarPair {
  first: Ticket;
  second: Ticket;
  reason: string;
  signals: string[];
}

interface Building {
  id: string;
  label: string;
}

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const t = {
  kk: {
    resident: "Тұрғынға",
    dispatcher: "Диспетчерге",
    brandLine: "Үйіңізге ортақ көмек",
    eyebrow: "ҚЫЗЫЛОРДА · АҚЫЛДЫ ҚАЛА",
    title: "Мәселені айтыңыз.\nБіз бірге шешеміз.",
    intro: "Өтініміңізді жіберіп, шешім барысын жеке сілтеме арқылы бақылаңыз.",
    building: "Үй мекенжайы",
    selectBuilding: "Үйді таңдаңыз",
    entrance: "Кіреберіс",
    description: "Не болды?",
    descriptionHint: "Қазақша немесе орысша жазыңыз. Аты-жөніңіз бен телефоныңыз қажет емес.",
    placeholder: "Мысалы: Екінші подъезде төбеден су тамып тұр",
    example: "Мысалды толтыру",
    submit: "Өтінімді жіберу",
    submitting: "Жіберілуде…",
    privacy: "Жеке деректер жиналмайды",
    how: "Өтінім қалай қаралады",
    step1: "Хабарлама диспетчерге түседі",
    step2: "Ұқсас өтінімдер біріктірілуі мүмкін",
    step3: "Мәртебені сілтемеден көресіз",
    success: "Өтінім қабылданды",
    ticket: "Өтінім нөмірі",
    track: "Мәртебені тексеру",
    copyLink: "Сілтемені көшіру",
    copied: "Көшірілді",
    submitAnother: "Тағы өтінім беру",
    trackTitle: "Өтінім мәртебесі",
    loading: "Жүктеліп жатыр…",
    notFound: "Өтінім табылмады. Сілтемені тексеріңіз.",
    analysisAi: "ИИ-талдау",
    analysisRules: "Ереже бойынша талдау",
    category: "Санат",
    summary: "Қысқаша сипаттама",
    source: "Талдау түрі",
    statusAccepted: "Қабылданды",
    statusProgress: "Жұмыс барысында",
    statusResolved: "Шешілді",
    statusCaption: "Мәртебе өзгерсе, бұл бет автоматты түрде жаңарады.",
    queue: "Өтінімдер кезегі",
    queueSub: "Тұрғындардың хабарламалары және ортақ оқиғалар",
    signIn: "Диспетчер кіруі",
    password: "Құпиясөз",
    passwordPlaceholder: "Диспетчер құпиясөзі",
    signInButton: "Кіру",
    signOut: "Шығу",
    open: "Ашық",
    total: "Барлығы",
    waiting: "Қаралуда",
    resolved: "Шешілді",
    noTickets: "Әзірге өтінім жоқ",
    noTicketsHint: "Тұрғыннан келген алғашқы өтінім осы жерде көрінеді.",
    selected: "Таңдалған өтінім",
    original: "Тұрғынның бастапқы мәтіні",
    time: "Уақыты",
    setCategory: "Санатты өзгерту",
    setStatus: "Мәртебені өзгерту",
    similar: "Ұқсас өтінімдер",
    similarSub: "Үй, кіреберіс және мәселенің мазмұны бойынша",
    sameIncident: "Ортақ мәселе болуы мүмкін",
    reason: "Неліктен ұқсас",
    merge: "Біріктіру",
    keepSeparate: "Бөлек қалдыру",
    merged: "Өтінімдер бір оқиғаға біріктірілді",
    keptSeparate: "Өтінімдер бөлек қалдырылды",
    noneSimilar: "Біріктіруге ұсынылған ұқсас өтінім жоқ.",
    categoryLeak: "Протечка",
    categoryElectricity: "Электричество",
    categoryHeating: "Отопление",
    categoryElevator: "Лифт",
    categoryOther: "Другое",
    addressShort: "үй",
    entranceShort: "кіреберіс",
    heroSideTitle: "Көршілер бір мәселені әр тілде айта алады.",
    heroSideBody: "Aqyl Üy хабарламаларды бір оқиғаға біріктіріп, шешім мәртебесін әр тұрғынға жеткізеді.",
    lang: "Тіл",
    errors: {
      required: "Барлық жолақты толтырыңыз.",
      description: "Кемінде 5 таңба жазыңыз.",
      generic: "Қате шықты. Қайта көріңіз.",
      login: "Құпиясөз дұрыс емес немесе сервер бапталмаған.",
      network: "Серверге қосылу мүмкін болмады. Сервер іске қосылғанын тексеріңіз.",
      copy: "Сілтемені көшіру мүмкін болмады.",
      sameLocation: "Біріктіру үшін өтінімдер бір үй мен кіреберістен болуы керек.",
      resolved: "Шешілген өтінімді біріктіруге болмайды.",
      alreadyMerged: "Бұл өтінімдер әлдеқашан біріктірілген.",
    },
  },
  ru: {
    resident: "Жителю",
    dispatcher: "Диспетчеру",
    brandLine: "Помощь для вашего дома",
    eyebrow: "КЫЗЫЛОРДА · УМНЫЙ ГОРОД",
    title: "Расскажите о проблеме.\nРешим вместе.",
    intro: "Отправьте заявку и следите за решением по личной ссылке.",
    building: "Адрес дома",
    selectBuilding: "Выберите дом",
    entrance: "Подъезд",
    description: "Что произошло?",
    descriptionHint: "Пишите по-русски или по-казахски. Имя и телефон не нужны.",
    placeholder: "Например: На лестнице второго подъезда с потолка капает вода",
    example: "Заполнить пример",
    submit: "Отправить заявку",
    submitting: "Отправка…",
    privacy: "Без сбора персональных данных",
    how: "Как рассматривается заявка",
    step1: "Сообщение поступает диспетчеру",
    step2: "Похожие заявки можно объединить",
    step3: "Статус виден по ссылке",
    success: "Заявка принята",
    ticket: "Номер заявки",
    track: "Проверить статус",
    copyLink: "Скопировать ссылку",
    copied: "Скопировано",
    submitAnother: "Создать ещё заявку",
    trackTitle: "Статус заявки",
    loading: "Загрузка…",
    notFound: "Заявка не найдена. Проверьте ссылку.",
    analysisAi: "ИИ-анализ",
    analysisRules: "Анализ по правилам",
    category: "Категория",
    summary: "Краткое описание",
    source: "Тип анализа",
    statusAccepted: "Принято",
    statusProgress: "В работе",
    statusResolved: "Решено",
    statusCaption: "Эта страница автоматически обновится при смене статуса.",
    queue: "Очередь заявок",
    queueSub: "Сообщения жителей и объединённые инциденты",
    signIn: "Вход диспетчера",
    password: "Пароль",
    passwordPlaceholder: "Пароль диспетчера",
    signInButton: "Войти",
    signOut: "Выйти",
    open: "Открыто",
    total: "Всего",
    waiting: "В работе",
    resolved: "Решено",
    noTickets: "Заявок пока нет",
    noTicketsHint: "Новая заявка жителя появится здесь.",
    selected: "Заявка",
    original: "Исходный текст жителя",
    time: "Время",
    setCategory: "Изменить категорию",
    setStatus: "Изменить статус",
    similar: "Похожие заявки",
    similarSub: "По адресу, подъезду и смыслу сообщения",
    sameIncident: "Возможное совпадение",
    reason: "Почему похожи",
    merge: "Объединить",
    keepSeparate: "Оставить отдельно",
    merged: "Заявки объединены в один инцидент",
    keptSeparate: "Заявки оставлены отдельно",
    noneSimilar: "Нет заявок, предложенных для объединения.",
    categoryLeak: "Протечка",
    categoryElectricity: "Электричество",
    categoryHeating: "Отопление",
    categoryElevator: "Лифт",
    categoryOther: "Другое",
    addressShort: "дом",
    entranceShort: "подъезд",
    heroSideTitle: "Соседи могут описать одну проблему на разных языках.",
    heroSideBody: "Aqyl Üy связывает сообщения в один инцидент и сообщает жителям статус решения.",
    lang: "Язык",
    errors: {
      required: "Заполните все поля.",
      description: "Введите не менее 5 символов.",
      generic: "Произошла ошибка. Попробуйте ещё раз.",
      login: "Неверный пароль или сервер не настроен.",
      network: "Не удалось подключиться к серверу. Проверьте, что он запущен.",
      copy: "Не удалось скопировать ссылку.",
      sameLocation: "Для объединения заявки должны быть из одного дома и подъезда.",
      resolved: "Нельзя объединить уже решённую заявку.",
      alreadyMerged: "Эти заявки уже объединены.",
    },
  },
} as const;

type Copy = (typeof t)[Language];

function getLanguage(): Language {
  return localStorage.getItem("aqyl_language") === "ru" ? "ru" : "kk";
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error("network");
  }
  if (!response.ok) {
    let detail = "";
    try {
      const body: { detail?: unknown } = await response.json();
      detail = typeof body.detail === "string" ? body.detail : "";
    } catch {
      detail = "";
    }
    throw new Error(detail || "generic");
  }
  return response.json() as Promise<T>;
}

function statusLabel(status: TicketStatus, copy: Copy): string {
  if (status === "Принято") return copy.statusAccepted;
  if (status === "В работе") return copy.statusProgress;
  return copy.statusResolved;
}

function categoryLabel(category: Category, copy: Copy): string {
  const labels: Record<Category, string> = {
    Протечка: copy.categoryLeak,
    Электричество: copy.categoryElectricity,
    Отопление: copy.categoryHeating,
    Лифт: copy.categoryElevator,
    Другое: copy.categoryOther,
  };
  return labels[category];
}

function errorText(error: unknown, copy: Copy): string {
  const message = error instanceof Error ? error.message : "generic";
  const normalized = message.toLowerCase();
  if (normalized === "network" || normalized.includes("connect")) return copy.errors.network;
  if (normalized.includes("password") || normalized.includes("sign-in") || normalized.includes("session")) {
    return copy.errors.login;
  }
  if (normalized.includes("not configured")) return copy.errors.login;
  if (normalized.includes("same building") || normalized.includes("same house")) return copy.errors.sameLocation;
  if (normalized.includes("resolved reports")) return copy.errors.resolved;
  if (normalized.includes("already part of the same incident")) return copy.errors.alreadyMerged;
  return copy.errors.generic;
}

const BUILDING_LABELS: Record<Language, Record<string, string>> = {
  kk: {
    "12": "Қызылорда қ., Самал шағын ауданы, 12-үй",
    "18": "Қызылорда қ., Ақмешіт көшесі, 18-үй",
    "7": "Қызылорда қ., Достық көшесі, 7-үй",
    "25": "Қызылорда қ., Сырдария көшесі, 25-үй",
  },
  ru: {
    "12": "Кызылорда, микрорайон Самал, дом 12",
    "18": "Кызылорда, улица Акмешит, дом 18",
    "7": "Кызылорда, улица Достык, дом 7",
    "25": "Кызылорда, улица Сырдарья, дом 25",
  },
};

function buildingLabel(id: string, language: Language): string {
  return BUILDING_LABELS[language][id] ?? id;
}

function LanguageSwitch({ language, onChange }: { language: Language; onChange: (value: Language) => void }) {
  return (
    <div className="language-switch" aria-label="Language">
      <button className={language === "kk" ? "active" : ""} onClick={() => onChange("kk")}>Қазақша</button>
      <button className={language === "ru" ? "active" : ""} onClick={() => onChange("ru")}>Русский</button>
    </div>
  );
}

function Header({
  language,
  onLanguage,
  copy,
  dispatcher = false,
}: {
  language: Language;
  onLanguage: (value: Language) => void;
  copy: Copy;
  dispatcher?: boolean;
}) {
  return (
    <header className="topbar">
      <a className="brand" href="/">
        <span className="brand-mark">A</span>
        <span><strong>Aqyl Üy</strong><small>{copy.brandLine}</small></span>
      </a>
      <nav className="top-actions">
        <a className={!dispatcher ? "nav-link selected" : "nav-link"} href="/"><span className="nav-long">{copy.resident}</span><span className="nav-short">{language === "kk" ? "Тұрғын" : "Житель"}</span></a>
        <a className={dispatcher ? "nav-link selected" : "nav-link"} href="/dispatcher"><span className="nav-long">{copy.dispatcher}</span><span className="nav-short">{language === "kk" ? "Диспетчер" : "Диспетчер"}</span></a>
        <LanguageSwitch language={language} onChange={onLanguage} />
      </nav>
    </header>
  );
}

function Footer({ copy }: { copy: Copy }) {
  return <footer className="footer"><span>Aqyl Üy · Kyzylorda</span><span>{copy.privacy}</span></footer>;
}

function ResidentPage({ language, copy }: { language: Language; copy: Copy }) {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [building, setBuilding] = useState("12");
  const [entrance, setEntrance] = useState("2");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ id: string; token: string; category: Category; summary: string; analysis_source: "ai" | "rules" } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    request<{ buildings: Building[] }>("/api/config")
      .then((config) => setBuildings(config.buildings))
      .catch(() => setBuildings([
        { id: "12", label: "Кызылорда, микрорайон Самал, дом 12" },
        { id: "18", label: "Кызылорда, улица Акмешит, дом 18" },
        { id: "7", label: "Кызылорда, улица Достык, дом 7" },
        { id: "25", label: "Кызылорда, улица Сырдарья, дом 25" },
      ]));
  }, []);

  function fillExample() {
    setBuilding("12");
    setEntrance("2");
    setDescription(language === "kk"
      ? "Екінші подъезде төбеден су тамып тұр"
      : "На лестнице второго подъезда с потолка капает вода");
    setError("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!building || !entrance || !description.trim()) {
      setError(copy.errors.required);
      return;
    }
    if (description.trim().length < 5) {
      setError(copy.errors.description);
      return;
    }
    setBusy(true);
    try {
      const response = await request<{
        id: string;
        status_token: string;
        category: Category;
        summary: string;
        analysis_source: "ai" | "rules";
      }>("/api/tickets", {
        method: "POST",
        body: JSON.stringify({
          building_id: building,
          entrance: Number(entrance),
          description: description.trim(),
        }),
      });
      setResult({
        id: response.id,
        token: response.status_token,
        category: response.category,
        summary: response.summary,
        analysis_source: response.analysis_source,
      });
      window.history.pushState({}, "", `/status/${response.status_token}`);
    } catch (submitError) {
      setError(errorText(submitError, copy));
    } finally {
      setBusy(false);
    }
  }

  async function copyStatusLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/status/${result?.token}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(copy.errors.copy);
    }
  }

  if (result) {
    return (
      <main className="resident-layout success-layout">
        <section className="success-card">
          <div className="success-icon"><CheckIcon /></div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.success}</h1>
          <p className="muted">{copy.ticket} <strong className="ticket-id">#{result.id}</strong></p>
          <div className="analysis-box">
            <div className="analysis-heading">
              <span>{copy.category}: <strong>{categoryLabel(result.category, copy)}</strong></span>
              <span className={`analysis-pill ${result.analysis_source}`}>{result.analysis_source === "ai" ? copy.analysisAi : copy.analysisRules}</span>
            </div>
            <p>{result.summary}</p>
          </div>
          <a className="button primary wide" href={`/status/${result.token}`}>{copy.track}<ArrowIcon /></a>
          <button className="button secondary wide" onClick={copyStatusLink}>{copied ? copy.copied : copy.copyLink}</button>
          <button className="text-button" onClick={() => {
            setResult(null);
            setDescription("");
            window.history.pushState({}, "", "/");
          }}>{copy.submitAnother}</button>
        </section>
      </main>
    );
  }

  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="live-dot" />{copy.eyebrow}</p>
          <h1>{copy.title}</h1>
          <p className="hero-intro">{copy.intro}</p>
          <div className="hero-benefits">
            <span><ShieldIcon />{copy.privacy}</span>
            <span><GlobeIcon />Қазақша · Русский</span>
          </div>
        </div>
        <div className="hero-art" aria-label="Apartment community illustration">
          <div className="sun-shape" />
          <div className="building-illustration">
            <div className="building-roof" />
            <div className="building-body">
              {Array.from({ length: 12 }, (_, index) => <span key={index} className={index === 7 ? "window lit" : "window"} />)}
              <div className="door-shape" />
            </div>
          </div>
          <div className="art-note"><span className="note-icon"><SparkleIcon /></span><span><b>Көршілер бірге</b><small>Бір үй · ортақ шешім</small></span></div>
        </div>
      </section>

      <section className="content-grid">
        <form className="form-card" onSubmit={submit}>
          <div className="section-heading">
            <div><p className="eyebrow">{copy.resident.toUpperCase()}</p><h2>{language === "kk" ? "Жаңа өтінім" : "Новая заявка"}</h2></div>
            <span className="step-count">01 <i>/ 01</i></span>
          </div>
          <label className="field-label" htmlFor="building">{copy.building}</label>
          <select id="building" value={building} onChange={(event) => setBuilding(event.target.value)} required>
            <option value="">{copy.selectBuilding}</option>
            {buildings.map((item) => <option value={item.id} key={item.id}>{buildingLabel(item.id, language)}</option>)}
          </select>

          <label className="field-label" htmlFor="entrance">{copy.entrance}</label>
          <select id="entrance" value={entrance} onChange={(event) => setEntrance(event.target.value)} required>
            {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
              <option value={value} key={value}>{value}{language === "kk" ? "-кіреберіс" : "-й подъезд"}</option>
            ))}
          </select>

          <div className="label-row">
            <label className="field-label" htmlFor="description">{copy.description}</label>
            <button type="button" className="example-button" onClick={fillExample}><SparkleIcon />{copy.example}</button>
          </div>
          <textarea
            id="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={copy.placeholder}
            minLength={5}
            maxLength={2000}
            rows={5}
            required
          />
          <p className="field-hint"><GlobeIcon />{copy.descriptionHint}</p>
          {error && <div className="error-message" role="alert">{error}</div>}
          <button className="button primary submit-button" type="submit" disabled={busy}>
            {busy ? copy.submitting : copy.submit}<ArrowIcon />
          </button>
          <div className="secure-note"><LockIcon />{copy.privacy}</div>
        </form>

        <aside className="info-column">
          <div className="info-card">
            <div className="info-icon"><LayersIcon /></div>
            <p className="eyebrow">{language === "kk" ? "ҚАРАПАЙЫМ ӘРЕКЕТ" : "ПРОСТОЙ ПРОЦЕСС"}</p>
            <h3>{copy.how}</h3>
            <ol className="steps">
              <li><span>1</span>{copy.step1}</li>
              <li><span>2</span>{copy.step2}</li>
              <li><span>3</span>{copy.step3}</li>
            </ol>
          </div>
          <div className="quote-card">
            <span className="quote-mark">“</span>
            <h3>{copy.heroSideTitle}</h3>
            <p>{copy.heroSideBody}</p>
            <div className="quote-people"><span>Ә</span><span>М</span><span>А</span><small>{language === "kk" ? "бір қауымдастық" : "одно сообщество"}</small></div>
          </div>
        </aside>
      </section>
      <Footer copy={copy} />
    </main>
  );
}

function StatusPage({ token, language, copy }: { token: string; language: Language; copy: Copy }) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const updated = await request<Ticket>(`/api/status/${encodeURIComponent(token)}`);
      setTicket(updated);
      setError("");
    } catch (statusError) {
      setError(errorText(statusError, copy));
    }
  }, [token, copy]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  if (!ticket && !error) {
    return <main className="centered-page"><div className="loading-spinner" /><p>{copy.loading}</p></main>;
  }
  if (!ticket) {
    return <main className="centered-page"><div className="empty-icon"><AlertIcon /></div><h1>{copy.notFound}</h1><a className="button secondary" href="/">{copy.resident}</a></main>;
  }
  const statusClass = ticket.status === "Принято" ? "accepted" : ticket.status === "В работе" ? "progress" : "resolved";
  return (
    <main className="status-page">
      <div className="status-card">
        <div className="status-top"><span className="eyebrow">{copy.eyebrow}</span><span className="ticket-id">#{ticket.id}</span></div>
        <h1>{copy.trackTitle}</h1>
        <div className={`status-banner ${statusClass}`}><span className="status-dot" /><strong>{statusLabel(ticket.status, copy)}</strong></div>
        <p className="status-caption">{copy.statusCaption}</p>
        <div className="status-progress">
          {(["Принято", "В работе", "Решено"] as TicketStatus[]).map((item, index) => {
            const activeIndex = ticket.status === "Принято" ? 0 : ticket.status === "В работе" ? 1 : 2;
            return <div key={item} className={`progress-step ${index <= activeIndex ? "done" : ""}`}><span>{index < activeIndex ? <CheckIcon /> : index + 1}</span><small>{statusLabel(item, copy)}</small></div>;
          })}
        </div>
        <div className="ticket-details">
          <div><span>{copy.building}</span><strong>{buildingLabel(ticket.building_id, language)}</strong></div>
          <div><span>{copy.entrance}</span><strong>{ticket.entrance} {copy.entranceShort}</strong></div>
          <div><span>{copy.category}</span><strong>{categoryLabel(ticket.category, copy)}</strong></div>
          <div><span>{copy.original}</span><strong className="original-message">{ticket.description}</strong></div>
          <div><span>{copy.source}</span><strong>{ticket.analysis_source === "ai" ? copy.analysisAi : copy.analysisRules}</strong></div>
        </div>
        {error && <div className="error-message" role="alert">{error}</div>}
        <a className="text-button back-link" href="/">{copy.resident}</a>
      </div>
    </main>
  );
}

function DispatcherPage({ language, copy }: { language: Language; copy: Copy }) {
  const [token, setToken] = useState(() => localStorage.getItem("aqyl_dispatcher_token") ?? "");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [pairs, setPairs] = useState<SimilarPair[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [loadError, setLoadError] = useState("");

  const loadData = useCallback(async (auth: string) => {
    try {
      const [nextTickets, nextPairs] = await Promise.all([
        request<Ticket[]>("/api/dispatcher/tickets", {}, auth),
        request<SimilarPair[]>("/api/dispatcher/similar", {}, auth),
      ]);
      setTickets(nextTickets);
      setPairs(nextPairs);
      setLoadError("");
      setSelectedId((current) => current && nextTickets.some((ticket) => ticket.id === current)
        ? current
        : nextTickets[0]?.id ?? "");
    } catch (loadFailure) {
      setLoadError(errorText(loadFailure, copy));
      if (loadFailure instanceof Error && loadFailure.message.includes("session")) {
        localStorage.removeItem("aqyl_dispatcher_token");
        setToken("");
      }
    }
  }, [copy]);

  useEffect(() => {
    if (!token) return;
    void loadData(token);
    const timer = window.setInterval(() => void loadData(token), 5000);
    return () => window.clearInterval(timer);
  }, [token, loadData]);

  const selected = tickets.find((ticket) => ticket.id === selectedId) ?? null;
  const openCount = tickets.filter((ticket) => ticket.status === "Принято").length;
  const progressCount = tickets.filter((ticket) => ticket.status === "В работе").length;
  const resolvedCount = tickets.filter((ticket) => ticket.status === "Решено").length;

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await request<{ access_token: string }>("/api/dispatcher/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      localStorage.setItem("aqyl_dispatcher_token", response.access_token);
      setToken(response.access_token);
      setPassword("");
    } catch (error) {
      setLoginError(errorText(error, copy));
    } finally {
      setLoginBusy(false);
    }
  }

  function signOut() {
    localStorage.removeItem("aqyl_dispatcher_token");
    setToken("");
    setTickets([]);
    setPairs([]);
  }

  async function updateTicket(id: string, patch: { category?: Category; status?: TicketStatus }) {
    try {
      await request(`/api/dispatcher/tickets/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }, token);
      setActionMessage("");
      await loadData(token);
    } catch (error) {
      setActionMessage(errorText(error, copy));
    }
  }

  async function pairAction(pair: SimilarPair, action: "merge" | "dismiss") {
    const path = action === "merge" ? "/api/dispatcher/merge" : "/api/dispatcher/dismiss";
    try {
      await request(path, {
        method: "POST",
        body: JSON.stringify({ first_ticket_id: pair.first.id, second_ticket_id: pair.second.id }),
      }, token);
      setActionMessage(action === "merge" ? copy.merged : copy.keptSeparate);
      setSelectedId(pair.first.id);
      await loadData(token);
    } catch (error) {
      setActionMessage(errorText(error, copy));
    }
  }

  if (!token) {
    return (
      <main className="login-page">
        <div className="login-card">
          <div className="login-icon"><LockIcon /></div>
          <p className="eyebrow">{copy.dispatcher.toUpperCase()}</p>
          <h1>{copy.signIn}</h1>
          <p className="muted">{language === "kk" ? "Өтінімдерді көру және мәртебесін өзгерту үшін кіріңіз." : "Войдите, чтобы просматривать заявки и менять их статус."}</p>
          <form onSubmit={signIn}>
            <label className="field-label" htmlFor="password">{copy.password}</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={copy.passwordPlaceholder} required />
            {loginError && <div className="error-message" role="alert">{loginError}</div>}
            <button className="button primary submit-button" type="submit" disabled={loginBusy}>{loginBusy ? copy.loading : copy.signInButton}<ArrowIcon /></button>
          </form>
          <a href="/" className="text-button back-link">{copy.resident}</a>
        </div>
      </main>
    );
  }

  return (
    <main className="dispatcher-page">
      <div className="dispatcher-title-row">
        <div><p className="eyebrow">{copy.eyebrow}</p><h1>{copy.queue}</h1><p className="muted">{copy.queueSub}</p></div>
        <button className="button secondary logout-button" onClick={signOut}><LogoutIcon />{copy.signOut}</button>
      </div>
      <div className="stats-row">
        <StatCard label={copy.total} value={tickets.length} icon={<InboxIcon />} tone="teal" />
        <StatCard label={copy.open} value={openCount} icon={<ClockIcon />} tone="amber" />
        <StatCard label={copy.waiting} value={progressCount} icon={<SpinnerIcon />} tone="blue" />
        <StatCard label={copy.resolved} value={resolvedCount} icon={<CheckIcon />} tone="green" />
      </div>
      {actionMessage && <div className={actionMessage === copy.merged || actionMessage === copy.keptSeparate ? "notice success-notice" : "error-message"} role="status">{actionMessage}</div>}
      {loadError && <div className="error-message" role="alert">{loadError}</div>}
      <div className="dispatcher-grid">
        <section className="queue-card">
          <div className="card-title-row"><h2>{copy.queue}</h2><span className="count-pill">{tickets.length}</span></div>
          {tickets.length === 0 ? <div className="empty-state"><div className="empty-icon"><InboxIcon /></div><strong>{copy.noTickets}</strong><p>{copy.noTicketsHint}</p></div> : (
            <div className="ticket-list">
              {tickets.map((ticket) => (
                <button className={`ticket-row ${selectedId === ticket.id ? "selected" : ""}`} onClick={() => setSelectedId(ticket.id)} key={ticket.id}>
                  <span className={`category-icon ${categoryTone(ticket.category)}`}>{categoryIcon(ticket.category)}</span>
                  <span className="ticket-row-main"><span className="ticket-row-head"><strong>#{ticket.id}</strong><span className={`status-tag ${statusTone(ticket.status)}`}>{statusLabel(ticket.status, copy)}</span></span><span className="ticket-address">{ticket.building_id} {copy.addressShort} · {ticket.entrance} {copy.entranceShort}</span><span className="ticket-snippet">{ticket.description}</span><span className="ticket-row-foot">{categoryLabel(ticket.category, copy)}<span>·</span>{formatDate(ticket.created_at, language)}</span></span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="detail-column">
          {selected ? (
            <div className="detail-card">
              <div className="card-title-row detail-heading"><div><p className="eyebrow">{copy.selected.toUpperCase()}</p><h2>#{selected.id}</h2></div><span className={`status-tag large ${statusTone(selected.status)}`}>{statusLabel(selected.status, copy)}</span></div>
              <div className="detail-meta"><span><PinIcon />{buildingLabel(selected.building_id, language)}</span><span><DoorIcon />{selected.entrance} {copy.entranceShort}</span><span><ClockIcon />{formatDate(selected.created_at, language)}</span></div>
              <div className="original-box"><span className="field-label">{copy.original}</span><p>{selected.description}</p></div>
              <div className="analysis-row"><div><span className="field-label">{copy.category}</span><strong>{categoryLabel(selected.category, copy)}</strong></div><span className={`analysis-pill ${selected.analysis_source}`}>{selected.analysis_source === "ai" ? copy.analysisAi : copy.analysisRules}</span></div>
              <p className="summary-text">{selected.summary}</p>
              <div className="controls-grid">
                <label><span className="field-label">{copy.setCategory}</span><select value={selected.category} onChange={(event) => void updateTicket(selected.id, { category: event.target.value as Category })}>{(["Протечка", "Электричество", "Отопление", "Лифт", "Другое"] as Category[]).map((category) => <option key={category} value={category}>{categoryLabel(category, copy)}</option>)}</select></label>
                <label><span className="field-label">{copy.setStatus}</span><select value={selected.status} onChange={(event) => void updateTicket(selected.id, { status: event.target.value as TicketStatus })}>{(["Принято", "В работе", "Решено"] as TicketStatus[]).map((ticketStatus) => <option key={ticketStatus} value={ticketStatus}>{statusLabel(ticketStatus, copy)}</option>)}</select></label>
              </div>
              <div className="similar-section">
                <div className="card-title-row"><div><h3>{copy.similar}</h3><p className="muted">{copy.similarSub}</p></div><span className="count-pill">{pairs.filter((pair) => pair.first.id === selected.id || pair.second.id === selected.id).length}</span></div>
                {pairs.filter((pair) => pair.first.id === selected.id || pair.second.id === selected.id).map((pair) => <SimilarCard key={`${pair.first.id}-${pair.second.id}`} pair={pair} copy={copy} onAction={pairAction} />)}
                {pairs.filter((pair) => pair.first.id === selected.id || pair.second.id === selected.id).length === 0 && <p className="no-similar">{copy.noneSimilar}</p>}
              </div>
            </div>
          ) : <div className="detail-card empty-detail"><div className="empty-icon"><InboxIcon /></div><p>{copy.noTicketsHint}</p></div>}
        </section>
      </div>
      <Footer copy={copy} />
    </main>
  );
}

function SimilarCard({ pair, copy, onAction }: { pair: SimilarPair; copy: Copy; onAction: (pair: SimilarPair, action: "merge" | "dismiss") => void }) {
  return (
    <article className="similar-card">
      <div className="similar-head"><span className="match-icon"><SparkleIcon /></span><div><strong>{copy.sameIncident}</strong><small>{pair.first.building_id} {copy.addressShort} · {pair.first.entrance} {copy.entranceShort}</small></div></div>
      <div className="compare-messages">
        {[pair.first, pair.second].map((ticket) => (
          <div className="compare-message" key={ticket.id}>
            <div className="compare-id">#{ticket.id}<span>{categoryLabel(ticket.category, copy)}</span></div>
            <p>{ticket.description}</p>
          </div>
        ))}
      </div>
      <div className="reason-box"><strong>{copy.reason}</strong><p>{pair.reason}</p></div>
      <div className="pair-actions"><button className="button primary small" onClick={() => onAction(pair, "merge")}><MergeIcon />{copy.merge}</button><button className="button secondary small" onClick={() => onAction(pair, "dismiss")}>{copy.keepSeparate}</button></div>
    </article>
  );
}

function StatCard({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone: string }) {
  return <div className="stat-card"><span className={`stat-icon ${tone}`}>{icon}</span><div><strong>{value}</strong><small>{label}</small></div></div>;
}

function categoryTone(category: Category): string {
  if (category === "Протечка") return "water";
  if (category === "Электричество") return "electric";
  if (category === "Отопление") return "heating";
  if (category === "Лифт") return "elevator";
  return "other";
}

function categoryIcon(category: Category) {
  if (category === "Протечка") return <DropIcon />;
  if (category === "Электричество") return <BoltIcon />;
  if (category === "Отопление") return <HeatIcon />;
  if (category === "Лифт") return <ElevatorIcon />;
  return <WrenchIcon />;
}

function statusTone(status: TicketStatus): string {
  if (status === "Принято") return "status-accepted";
  if (status === "В работе") return "status-progress";
  return "status-resolved";
}

function formatDate(value: string, language: Language) {
  return new Intl.DateTimeFormat(language === "kk" ? "kk-KZ" : "ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function App() {
  const [language, setLanguage] = useState<Language>(getLanguage);
  const copy = useMemo(() => t[language], [language]);
  function changeLanguage(value: Language) {
    localStorage.setItem("aqyl_language", value);
    setLanguage(value);
  }
  const path = window.location.pathname;
  const statusMatch = path.match(/^\/status\/([^/]+)$/);
  const dispatcher = path === "/dispatcher";

  return (
    <div className="app-shell">
      <Header language={language} onLanguage={changeLanguage} copy={copy} dispatcher={dispatcher} />
      {dispatcher
        ? <DispatcherPage language={language} copy={copy} />
        : statusMatch
          ? <StatusPage token={decodeURIComponent(statusMatch[1])} language={language} copy={copy} />
          : <ResidentPage language={language} copy={copy} />}
    </div>
  );
}

function CheckIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>; }
function ArrowIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7" /></svg>; }
function ShieldIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></svg>; }
function GlobeIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>; }
function SparkleIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 15l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5Z" /></svg>; }
function LockIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></svg>; }
function LayersIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" /></svg>; }
function AlertIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 3.9 2.5 17.4A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4m0 4h.01" /></svg>; }
function InboxIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16l2 11h-6l-2 3h-4l-2-3H2L4 4Z" /><path d="M2 15h6l2 3h4l2-3h6" /></svg>; }
function ClockIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>; }
function SpinnerIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" /></svg>; }
function LogoutIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg>; }
function PinIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>; }
function DoorIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21h16M6 21V3h12v18M10 12h.01" /></svg>; }
function MergeIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v5a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4v5M6 3l-3 3m3-3 3 3M18 21l-3-3m3 3 3-3" /></svg>; }
function DropIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-4-7-13-7-13S5 11 5 15a7 7 0 0 0 7 7Z" /><path d="M9 16a3 3 0 0 0 3 3" /></svg>; }
function BoltIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13 2-3 8h7l-6 12 1-9H6l7-11Z" /></svg>; }
function HeatIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v18m8-18v18M4 7h16M4 17h16" /><path d="M12 3v4m0 10v4" /></svg>; }
function ElevatorIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="m9 9 2-2 2 2m0 6-2 2-2-2" /></svg>; }
function WrenchIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 12l-2-2 2.7-3.7Z" /></svg>; }

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
