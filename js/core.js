"use strict";
// ===========================================================================
// core.js — base do aplicativo
// Constantes, utilitários, estado global em memória, ícones, componentes de HTML
// (btn, field, select…), consultas ao estado e os registros ACTIONS/SUBMITS.
// Não acessa o banco nem a rede.
// ===========================================================================
const VERSION = "1.07.1",
  DB_NAME = "psicologia-local-v1",
  STORE = "vault",
  ITER = 310000;
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    ),
  uid = () => crypto.randomUUID(),
  money = (n) => (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  },
  now = () => new Date().toISOString(),
  fmt = (d) => (d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR") : "Não informado"),
  initials = (n) =>
    (n || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join("")
      .toUpperCase();
let state = null,
  db = null,
  key = null,
  envelope = null,
  rev = 0,
  demo = false,
  busy = false,
  selectedDay = today(),
  calendarMonth = today().slice(0, 7),
  financeMonth = today().slice(0, 7),
  query = "",
  statusFilter = "",
  recorder = null,
  recordChunks = [],
  recordTimer = null,
  recognizer = null,
  lastActivity = Date.now(),
  installPrompt = null,
  pageDirty = false,
  routeTrail = [], // telas visitadas (para o botão Voltar)
  modalStack = [], // janelas abertas por baixo da atual
  spaceKey = "main", // chave do espaço aberto no IndexedDB ("main" ou "space:<id>")
  hasSpaces = false, // existe ao menos um espaço neste navegador (tela de senha)
  authMode = "auto"; // "auto" | "new" (criar outro espaço)

/** Tipos de espaço. Cada espaço pertence a um único profissional e não compartilha dados. */
const SPACE_KINDS = {
  psicologia: {
    label: "Psicologia", title: "Psicólogo(a)", council: "CRP", enabled: true, brand: "Psicologia",
    tagline: "Espaço de cuidado", person: "psicólogo(a)", retentionYears: 5,
    retentionNote: "Um modelo do CRP-PR cita 5 anos para registros documentais e 20 anos para prontuários.",
    pick: "Sou psicólogo(a)", pickNote: "Registro documental, pacotes, documentos e tutorial.",
  },
  psiquiatria: {
    label: "Psiquiatria", title: "Médico(a) psiquiatra", council: "CRM", enabled: true, brand: "Psiquiatria",
    tagline: "Espaço de cuidado", person: "médico(a) psiquiatra", retentionYears: 20,
    retentionNote: "Para prontuário médico, a regra usualmente citada é de 20 anos.",
    pick: "Sou médico(a) psiquiatra", pickNote: "Evolução, medicações, escalas, atestado e consentimento.",
  },
};
/** Permite criar mais de um espaço no aparelho. Fica desligado: um espaço por aparelho. */
let ALLOW_MULTI_SPACE = false;
const DEVICE_KEY = "psi-device-kind";
/** Profissão fixada neste aparelho (conveniência, não segurança: quem limpa o navegador recomeça). */
function deviceKind() {
  try {
    const k = localStorage.getItem(DEVICE_KEY);
    return SPACE_KINDS[k]?.enabled ? k : "";
  } catch {
    return "";
  }
}
function setDeviceKind(k) {
  try {
    if (SPACE_KINDS[k]) localStorage.setItem(DEVICE_KEY, k);
  } catch {}
}
function clearDeviceKind() {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {}
}
/** Tipo do espaço aberto (ou do aparelho, na tela de entrada). */
const kindOf = () => (typeof state !== "undefined" && state?.profile?.kind) || deviceKind() || "psicologia";
const KI = () => SPACE_KINDS[kindOf()];
const isPsiq = () => kindOf() === "psiquiatria";
const MODULES = {
  medications: "Medicações em uso",
  allergies: "Alergias",
  exams: "Exames",
  scales: "Escalas PHQ-9 e GAD-7",
  returns: "Retorno em dias",
  certificates: "Atestado e declaração médica",
};
const modOn = (m) => !isPsiq() || state?.profile?.modules?.[m] !== false;


const icons = {
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
  patients:
    '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
  wallet: '<path d="M20 7H4a2 2 0 0 1 0-4h14v4M3 5v14a2 2 0 0 0 2 2h15V7"/><path d="M15 12h6v5h-6z"/>',
  doc: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6"/>',
  ai: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5zM20 2v4m-2-2h4"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="8" cy="7" r="3"/><circle cx="16" cy="17" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  back: '<path d="M19 12H5m5-5-5 5 5 5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  edit: '<path d="m4 16-1 5 5-1L20 8l-4-4zM13 7l4 4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  folder: '<path d="M3 6h7l2 3h9v11H3z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  logout: '<path d="M9 3H4v18h5m4-9h8m-4-4 4 4-4 4"/>',
  package:
    '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
  heart: '<path d="M12 21S1 14 3 7c2-6 8-4 9 0 1-4 7-6 9 0 2 7-9 14-9 14z"/>',
};
const icon = (n) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[n] || icons.doc}</svg>`,
  btn = (label, act, data = "", cls = "") =>
    `<button class="btn ${cls}" data-action="${act}" ${data}>${label}</button>`,
  empty = (title, txt = "", ic = "folder") => `<div class="empty">${icon(ic)}<b>${title}</b>${txt}</div>`;
const routes = [
  ["home", "home", "Visão geral"],
  ["patients", "patients", "Pacientes"],
  ["agenda", "calendar", "Agenda"],
  ["finance", "wallet", "Financeiro"],
  ["documents", "doc", "Documentos"],
  ["settings", "settings", "Configurações"],
];
const pBy = (id) => state.patients.find((p) => p.id === id),
  dName = (p) => { const n = (p?.name || "").trim(), s = (p?.social || "").trim(); return s && s.toLowerCase() !== n.toLowerCase() ? n + " (" + s + ")" : n; },
  pName = (id) => (pBy(id) ? dName(pBy(id)) : "Paciente não encontrado"),
  appointmentsFor = (d) =>
    state.appointments.filter((a) => a.date === d).sort((a, b) => a.time.localeCompare(b.time)),
  balance = (c) => c.amount - c.payments.reduce((a, p) => a + p.amount, 0);

// ---------------------------------------------------------------------------
// Consultas compartilhadas sobre o estado
// ---------------------------------------------------------------------------

/** Situação documental. Documentos antigos, sem campo `status`, contam como rascunho. */
const docStatus = (d) => d.status || "Rascunho";

/**
 * Atendimentos concluídos que ainda não têm evolução.
 * O vínculo é por sessão (`appointmentId`) ou, em registros antigos, por paciente + data.
 */
function missingSessions() {
  return state.appointments.filter(
    (a) =>
      a.status === "Concluído" &&
      !state.notes.some(
        (n) =>
          !n.parentId &&
          (n.appointmentId === a.id ||
            (!n.appointmentId && n.patientId === a.patientId && n.date === a.date)),
      ),
  );
}

// ---------------------------------------------------------------------------
// Registros de tratadores. Cada módulo acrescenta os seus; actions.js despacha.
//   ACTIONS["nome"] = (botão) => ...   ← elemento com data-action="nome"
//   SUBMITS["nome"] = (valores, formulário) => ...   ← <form data-form="nome">
// ---------------------------------------------------------------------------
const ACTIONS = {};
const SUBMITS = {};

const PASS_MIN = 5,
  PASS_MAX = 50,
  PASS_TIP =
    "Use de 5 a 50 caracteres. Para melhorar a segurança, recomendamos incluir 1 letra maiúscula, 1 minúscula, 1 número e 1 símbolo.";
/** Regra da senha NOVA: só o tamanho é obrigatório; mistura de caracteres é recomendação. */
function passwordProblem(p) {
  p = String(p ?? "");
  if (p.length < PASS_MIN) return `Use uma senha com pelo menos ${PASS_MIN} caracteres.`;
  if (p.length > PASS_MAX) return `Use uma senha com no máximo ${PASS_MAX} caracteres.`;
  return "";
}
const SCHEMA = 3;

function blank(kind = "psicologia") {
  return {
    app: "PsicologiaLocal",
    schema: SCHEMA,
    profile: { name: "", crp: "", city: "", email: "", kind, modules: {}, returnDays: 30, retentionYears: SPACE_KINDS[kind]?.retentionYears || 5 },
    patients: [],
    appointments: [],
    notes: [],
    privateNotes: [], // anotações pessoais do profissional: fora do registro documental e das exportações
    packages: [], // pacotes de sessões
    charges: [],
    expenses: [],
    documents: [],
    files: [],
    medications: [], // psiquiatria: medicações em uso (registro, não é receita)
    allergies: [],
    exams: [],
    scales: [], // psiquiatria: PHQ-9 e GAD-7
    audit: [],
    lastBackup: null,
  };
}

/** Atualiza dados de esquemas antigos (1 e 2) para o 3. Só acrescenta; nada é removido. */
function migrate(d) {
  if (!d || d.app !== "PsicologiaLocal") return d;
  if (d.schema === 1) {
    d.schema = 2;
    d.privateNotes = d.privateNotes || [];
    d.packages = d.packages || [];
    if (d.profile) d.profile.kind = d.profile.kind || "psicologia";
    for (const f of d.files || []) if (typeof f.restricted !== "boolean") f.restricted = false;
  }
  if (d.schema === 2) {
    d.schema = 3;
    for (const c of ["medications", "allergies", "exams", "scales"]) d[c] = d[c] || [];
    if (d.profile) {
      const k = d.profile.kind || "psicologia";
      d.profile.modules = d.profile.modules || {};
      if (typeof d.profile.returnDays !== "number") d.profile.returnDays = 30;
      if (typeof d.profile.retentionYears !== "number") d.profile.retentionYears = SPACE_KINDS[k]?.retentionYears || 5;
    }
  }
  return d;
}
function audit(d, action, entity) {
  d.audit.push({ id: uid(), at: now(), action, entity });
  if (d.audit.length > 1000) d.audit = d.audit.slice(-1000);
}
function backBtn(cls = "") {
  return `<button type="button" class="btn-voltar ${cls}" ${cls.includes("off") ? "disabled" : ""} data-action="go-back" aria-label="Voltar para a tela anterior">${icon("back")}<span>Voltar</span></button>`;
}
function field(label, name, value = "", type = "text", extra = "") {
  return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
}
function area(label, name, value = "", extra = "") {
  return `<label class="full">${label}<textarea name="${name}" ${extra}>${esc(value)}</textarea></label>`;
}
function select(label, name, options, value = "") {
  return `<label>${label}<select name="${name}">${options
    .map((x) => {
      const [v, t] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(v)}" ${v === value ? "selected" : ""}>${esc(t)}</option>`;
    })
    .join("")}</select></label>`;
}
function patientSelect(id = "", allowBlank = false) {
  return select(
    "Paciente",
    "patientId",
    [
      ...(allowBlank ? [["", "Selecione o paciente"]] : []),
      ...state.patients.filter((p) => p.status !== "Arquivado" || p.id === id).map((p) => [p.id, p.name]),
    ],
    id,
  );
}
function getForm(f) {
  return Object.fromEntries(new FormData(f));
}
// ---------------------------------------------------------------------------
// Rotinas do financeiro, adaptadas do modelo corsyncimoveis (só a lógica de
// "em aberto x realizado"; nada de licença, teste grátis ou cartão de crédito):
//  • um recebível sem pagamento (ou com saldo) está EM ABERTO;
//  • com a data do pagamento informada, o pagamento é gravado e o saldo zera (QUITADO);
//  • "atrasados" = vencimento anterior a hoje; "próximos" = de hoje até hoje + 3 dias.
// ---------------------------------------------------------------------------
/** Dias de hoje até a data ISO (negativo = já passou, 0 = hoje). */
function daysUntil(iso) {
  const a = new Date(today() + "T12:00:00"),
    b = new Date(iso + "T12:00:00");
  return Math.round((b - a) / 86400000);
}
/** Frase curta sobre o vencimento: "venceu há 3 dias", "vence hoje", "vence amanhã"... */
function dueText(iso) {
  const n = daysUntil(iso);
  if (n < 0) return n === -1 ? "venceu ontem" : `venceu há ${-n} dias`;
  if (n === 0) return "vence hoje";
  return n === 1 ? "vence amanhã" : `vence em ${n} dias`;
}
/** Separa os recebíveis com saldo em atrasados e próximos 3 dias (ordenados por data). */
function openCharges(list) {
  const byDate = (a, b) => a.date.localeCompare(b.date),
    open = list.filter((c) => balance(c) > 0);
  return {
    late: open.filter((c) => daysUntil(c.date) < 0).sort(byDate),
    soon: open.filter((c) => daysUntil(c.date) >= 0 && daysUntil(c.date) <= 3).sort(byDate),
  };
}
/** Confere a data de um pagamento: formato válido e nunca no futuro. Vazio é aceito (em aberto). */
function checkPayDate(d) {
  if (!d) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(new Date(d + "T12:00:00"))) throw Error("Data do pagamento inválida.");
  if (d > today()) throw Error("A data do pagamento não pode ser futura. Deixe em branco se ainda não recebeu.");
  return d;
}
function amount(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 1e8) throw Error("Informe um valor positivo válido.");
  return Math.round(n * 100);
}
