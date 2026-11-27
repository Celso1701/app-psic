"use strict";
// ===========================================================================
// actions.js — ações do aplicativo e despachantes
// Ações gerais (menu Criar, bloquear, calendário, instalar, ajuda) e os despachantes
// action()/submit(), que consultam ACTIONS/SUBMITS preenchidos pelos outros módulos.
// ===========================================================================
function help() {
  modal(
    "Primeiros passos",
    `<div class="stack"><p><b>1. Cadastre os pacientes.</b><br><span class="small muted">Abra Pacientes e preencha somente os dados necessários.</span></p><p><b>2. Organize os encontros.</b><br><span class="small muted">Na Agenda, escolha mês e ano. Novos horários são verificados para evitar sobreposição.</span></p><p><b>3. Registre a evolução.</b><br><span class="small muted">Salve como rascunho, revise e finalize. Depois de finalizado, use um adendo.</span></p><p><b>4. Registre os pagamentos.</b><br><span class="small muted">Crie um recebível e dê baixa no valor efetivamente recebido, inclusive parcialmente.</span></p><p><b>5. Exporte seu backup.</b><br><span class="small muted">O app não sincroniza aparelhos. Guarde uma cópia criptografada fora do navegador e conserve a senha.</span></p><div class="actions">${btn(icon("help") + "Abrir o tutorial guiado", "tour-menu", "", "secondary")}</div><div class="banner">Minha IA conecta o Ollama instalado no computador, testa uma resposta e organiza texto dentro do app. Consulte Como instalar na tela Minha IA.</div><div class="art-strip"><img src="./assets/ideias.jpg" alt="Ilustração de cérebro e lâmpada"><p>Modelos e organização apoiam o trabalho. O registro e a avaliação permanecem sob responsabilidade profissional.</p></div><img class="support-quote" src="./assets/acolhimento.jpg" alt="Você não precisa estar no limite para procurar ajuda. Cuidar da mente também é autocuidado."></div>`,
  );
}

// ---------------------------------------------------------------------------
// Ações do aplicativo: navegação do calendário, sessão (bloquear/demonstração),
// instalação e ajuda.
// ---------------------------------------------------------------------------
function shiftCalendarMonth(delta) {
  const [y, m] = calendarMonth.split("-").map(Number),
    d = new Date(y, m - 1 + delta, 1);
  calendarMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  render();
}

/** Bloqueia o espaço: limpa memória (estado, chave, IA) e volta à tela de senha. */
async function lockSpace() {
  if (pageDirty && !confirm("Bloquear sem salvar as alterações do formulário?")) return;
  pageDirty = false;
  if (recorder) {
    toast("Encerre e salve a gravação primeiro.");
    return;
  }
  if ($("#dialog").open && !confirm("Fechar a edição e bloquear? Alterações ainda não salvas serão descartadas."))
    return;
  closeModal();
  resetAI();
  state = null;
  key = null;
  demo = false;
  envelope = null;
  spaceKey = "main";
  authMode = "auto";
  hasSpaces = (await vaultKeys()).length > 0;
  if (typeof tourStop === "function") tourStop();
  authScreen();
}

Object.assign(ACTIONS, {
  "quick-menu": () =>
    modal(
      "O que vamos criar?",
      `<div class="quick-grid">${[
        ["calendar", "Agendar atendimento", "appointment"],
        ["patients", "Novo paciente", "patient"],
        ["doc", "Nova evolução", "note"],
      ]
        .map(([i, t, a]) => `<button class="quick" data-action="${a}">${icon(i)}${t}</button>`)
        .join("")}</div>`,
    ),
  eye(b) {
    const i = b.parentElement.querySelector("input");
    i.type = i.type === "password" ? "text" : "password";
  },
  close: () => closeModal(),
  "pick-kind"(b) {
    const k = b.dataset.kind;
    if (!SPACE_KINDS[k]?.enabled) return;
    modal(
      "Confirmar profissão",
      `<p>Você escolheu <b>${esc(SPACE_KINDS[k].label)}</b>.</p><p class="muted">Não poderá mudar neste aparelho depois de criar o espaço.</p><div class="actions layout-end"><button class="btn secondary" data-action="close">Voltar</button><button class="btn" data-action="kind-confirm" data-kind="${k}">Confirmar</button></div>`,
    );
  },
  "kind-confirm"(b) {
    const k = b.dataset.kind;
    if (!SPACE_KINDS[k]?.enabled) return;
    setDeviceKind(k);
    closeModal();
    authScreen();
  },
  demo() {
    demo = true;
    state = makeDemo(deviceKind() || "psicologia");
    key = null;
    location.hash = "home";
    render();
  },
  lock: () => lockSpace(),
  "auth-new"() {
    if (!ALLOW_MULTI_SPACE) return;
    authMode = "new";
    authScreen();
  },
  "wipe-device"() {
    if (demo) {
      toast("Na demonstração não há dados reais para apagar.");
      return;
    }
    modal(
      "Apagar todos os dados deste aparelho",
      `<p><b>Isto apaga o espaço, todos os registros e a profissão escolhida.</b> Não há como desfazer. Exporte um backup antes e guarde-o fora do aparelho.</p><div class="fields">${field("Digite APAGAR para confirmar", "word", "", "text", 'required autocomplete="off"')}<label>Sua senha<div class="password"><input name="password" type="password" required autocomplete="current-password"></div></label></div>`,
      "wipe-device",
      "Apagar tudo",
    );
  },
  "auth-back"() {
    authMode = "auto";
    authScreen();
  },
  "go-back"() {
    if ($("#dialog").open) {
      if (recorder) {
        toast("Encerre a gravação antes de voltar.");
        return;
      }
      if (modalStack.length) {
        $("#dialog").innerHTML = modalStack.pop();
        if (typeof tourSync === "function") tourSync();
      } else closeModal();
      return;
    }
    if (!state) {
      if (authMode === "new") {
        authMode = "auto";
        authScreen();
      }
      return;
    }
    const prev = routeTrail[routeTrail.length - 2];
    if (prev) navTo(prev);
  },
  "ai-nav"() {
    closeModal();
    navTo("assistant");
  },
  day(b) {
    selectedDay = b.dataset.date;
    render();
  },
  "month-prev": () => shiftCalendarMonth(-1),
  "month-next": () => shiftCalendarMonth(1),
  today() {
    selectedDay = today();
    calendarMonth = today().slice(0, 7);
    render();
  },
  async persist() {
    const ok = await navigator.storage?.persist?.();
    toast(
      ok
        ? "Persistência concedida. Mantenha seus backups."
        : "O navegador não concedeu persistência. Mantenha backups externos.",
    );
  },
  audit: () =>
    modal(
      "Histórico local",
      state.audit.length
        ? state.audit
            .slice(-60)
            .reverse()
            .map(
              (x) =>
                `<div class="appointment"><div class="info"><b>${esc(x.action)}</b><small>${new Date(x.at).toLocaleString("pt-BR")}</small></div></div>`,
            )
            .join("")
        : empty("Nenhuma alteração registrada."),
    ),
  async install() {
    if (installPrompt) {
      await installPrompt.prompt();
      installPrompt = null;
    } else
      modal(
        "Instalar no aparelho",
        `<p>No Android, abra pelo Chrome e procure <b>Instalar aplicativo</b> ou <b>Adicionar à tela inicial</b> no menu.</p><p>No iPhone, abra pelo Safari, toque em Compartilhar e em <b>Adicionar à Tela de Início</b>.</p><p class="small muted">A instalação exige o app servido por HTTPS e depende do navegador. Abrir um arquivo HTML local não instala a PWA.</p>`,
      );
  },
  help: () => help(),
});

// ---------------------------------------------------------------------------
// Despachantes: encaminham cliques (data-action) e envios (data-form) ao tratador
// registrado em ACTIONS / SUBMITS por cada módulo.
// ---------------------------------------------------------------------------

/** Ações da IA têm controle próprio de espera (podem durar minutos) e ignoram `busy`. */
const AI_ACTIONS = ["ai-help", "ai-detect", "ai-test", "ai-cancel", "ai-disconnect"];

async function action(name, b) {
  if (AI_ACTIONS.includes(name)) {
    await aiAction(name);
    return;
  }
  if (busy) {
    toast("Aguarde o salvamento em andamento.");
    return;
  }
  const handler = ACTIONS[name];
  if (handler) await handler(b);
}

async function submit(type, f) {
  const handler = SUBMITS[type];
  if (!handler) throw Error("Formulário não reconhecido.");
  await handler(getForm(f), f);
}
