"use strict";
// ===========================================================================
// tutorial.js — tutorial guiado
// Roteiros curtos que levam a pessoa até a tela certa, destacam o botão e explicam o uso, passo a
// passo. Não cria nem altera nenhum dado: no máximo abre diálogos (que são fechados ao seguir).
// O painel de instruções vive fora de #app (sobrevive ao render) e, quando há um diálogo aberto,
// passa para dentro dele, porque o diálogo modal deixa o restante da página inerte.
// ===========================================================================
let tour = null; // { id, i, steps, opened }
let tourEls = null; // { ring, coach }

const firstPatientId = () => (state.patients.find((p) => p.status !== "Arquivado") || state.patients[0])?.id;

const TOURS = {
  essencial: {
    title: "Tour essencial",
    time: "cerca de 3 min",
    about: "As telas principais e como se movimentar.",
    steps: () => [
      { route: "home", sel: ".priority-panel", title: "Sua atenção do dia", text: `Este painel junta o que pede atenção: sessões sem evolução, rascunhos, documentos aguardando entrega, ${isPsiq() ? "retornos a vencer" : "pacotes perto do fim"} e o lembrete de backup.` },
      { route: "patients", sel: ".topbar .btn-voltar", title: "Botão Voltar", text: "Em toda tela, no canto superior esquerdo, o botão azul Voltar leva você à tela anterior, a que chamou a atual. Nas janelas, ele volta à janela anterior ou fecha, se for a primeira." },
      { route: "home", sel: ".home-shortcuts", title: "Atalhos", text: "Agende, cadastre um paciente ou registre uma evolução em um toque. O botão Criar, no canto da tela, faz o mesmo em qualquer lugar." },
      { route: "patients", sel: '[data-nav="patients"]', title: "Pacientes", text: isPsiq() ? "Cada pessoa tem uma ficha: cadastro, evolução, medicações, alergias, exames, escalas, sessões, consentimentos, documentos, arquivos e financeiro." : "Cada pessoa tem uma ficha: cadastro, registro documental, anotações pessoais, sessões, pacotes, consentimentos, documentos, arquivos e financeiro." },
      { route: "patients", sel: '[data-action="patient"]', title: "Novo paciente", text: "Cadastre só o que é necessário ao atendimento. Se houver nome social, os dois nomes aparecem juntos em todo o app.", tip: "O CPF é opcional e serve apenas para recibos de reembolso." },
      { route: "agenda", sel: ".calendar", title: "Agenda deste espaço", text: "Esta agenda é só sua: cada profissional tem o seu espaço, com agenda e financeiro próprios. Conflitos de horário são avisados ao agendar. Ao abrir um atendimento, o botão Pagamento lança o recebimento no Financeiro, com o nome do paciente, a data e o valor." },
      { route: "finance", sel: ".finance-period", title: "Financeiro", text: "Recebíveis, pagamentos e despesas. Em Recebível, a data do pagamento é opcional: vazia fica em aberto; preenchida, quita. As abas Por mês e Fluxo mostram o que está em aberto e o saldo dia a dia. Despesa no cartão fica em aberto até a fatura ser paga." },
      { route: "documents", sel: '[data-action="document"]', title: "Documentos", text: isPsiq() ? "Declarações, termo de consentimento, recibos e atestados, no fluxo rascunho, emitir e entregar." : "Declarações, termo de consentimento, contrato terapêutico e recibos, no fluxo rascunho, emitir e entregar." },
      { route: "settings", sel: ".backup-card", title: "Backup", text: "Os dados ficam só neste aparelho. Exporte uma cópia criptografada com frequência e guarde-a fora dele.", tip: "Limpar os dados do navegador pode apagar seus registros." },
      { route: "settings", sel: '[data-action="lock"]', title: "Bloquear o espaço", text: "Ao terminar, bloqueie. O espaço também bloqueia sozinho depois de 15 minutos sem uso." },
      { title: "Pronto", text: isPsiq() ? "Abra o tutorial de novo quando quiser. Há roteiros curtos para medicações e escalas, documentos e segurança." : "Abra o tutorial de novo quando quiser. Há roteiros curtos para o registro documental, pacotes e recibos, documentos e segurança." },
    ],
  },
  registro: {
    only: "psicologia",
    title: "Registro documental e anotação pessoal",
    time: "cerca de 2 min",
    about: "O que vai ao prontuário e o que fica só com você.",
    needsPatient: true,
    steps: (pid) => [
      { route: `patients/${pid}/notes`, sel: ".banner", title: "Registro documental", text: "É o que o acompanhamento precisa documentar: demanda, procedimentos, evolução e encaminhamentos. O paciente pode ter acesso a esse conteúdo." },
      { route: `patients/${pid}/notes`, sel: '[data-nav$="/private"]', title: "Anotações pessoais", text: "Impressões, hipóteses e material de supervisão ficam nesta aba. Só você vê, e elas nunca entram nas exportações." },
      { route: `patients/${pid}/notes`, open: "note", data: { patient: pid }, sel: 'textarea[name="report"]', title: "Evolução da sessão", text: "Aqui vai o registro documental. Escreva com a ideia de que ele pode ser lido pelo paciente." },
      { route: `patients/${pid}/notes`, open: "note", data: { patient: pid }, sel: "fieldset.private-box", title: "Anotação pessoal da sessão", text: "Este campo é separado: fica fora do registro documental e pode ser editado mesmo depois de finalizar a evolução." },
      { route: `patients/${pid}/files`, sel: ".private-box", title: "Pasta restrita", text: "Protocolos e materiais de aplicação de instrumentos de avaliação ficam aqui, de acesso exclusivo seu, fora da exportação do paciente.", tip: "Ao anexar, marque a opção de pasta restrita." },
      { route: `patients/${pid}/overview`, sel: '[data-action="portable"]', title: "Exportar registros", text: "A exportação inclui o registro documental e o que você marcar. Anotações pessoais e a pasta restrita nunca entram." },
    ],
  },
  pacotes: {
    only: "psicologia",
    title: "Pacotes de sessões e recibo",
    time: "cerca de 2 min",
    about: "“Sessão 3 de 4”, pagamento do pacote e recibo para reembolso.",
    needsPatient: true,
    steps: (pid) => [
      { route: `patients/${pid}/packages`, sel: '[data-action="package"]', title: "Pacotes", text: "Um pacote reúne um número de sessões por um valor combinado. Cria o recebível no Financeiro e, se quiser, já agenda as sessões." },
      { route: `patients/${pid}/packages`, open: "package", data: { patient: pid }, sel: 'input[name="sessions"]', title: "Quantas sessões", text: "Informe a quantidade e o valor total. Você escolhe se falta sem aviso consome uma sessão do pacote." },
      { route: `patients/${pid}/packages`, open: "package", data: { patient: pid }, sel: 'input[name="schedule"]', title: "Agendar de uma vez", text: "Marque para criar as sessões semanais na agenda, já ligadas ao pacote. Conflitos de horário são verificados." },
      { route: "agenda", sel: ".calendar", title: "Contador na agenda", text: "Cada sessão do pacote mostra “Sessão 3 de 4” na agenda e na ficha. Cancelamentos não consomem o pacote." },
      { route: "finance", sel: ".pkg-summary", title: "Pacotes em andamento", text: "O Financeiro resume os pacotes ativos, quanto já foi realizado e o saldo a receber." },
      { route: `patients/${pid}/finance`, sel: '[data-action="receipt"]', title: "Recibo para reembolso", text: "Escolha os pagamentos recebidos e o recibo sai com valor por extenso e datas das sessões, sem diagnóstico.", tip: "Informe seu CPF ou CNPJ em Meu espaço, Editar perfil, e o CPF do paciente na ficha." },
    ],
  },
  psiquiatria: {
    only: "psiquiatria",
    title: "Medicações, escalas e retorno",
    time: "cerca de 2 min",
    about: "Registro de medicações, alergias, exames, PHQ-9 e GAD-7 e retorno em dias.",
    needsPatient: true,
    steps: (pid) => [
      { route: `patients/${pid}/meds`, sel: '[data-action="psiq-med"]', title: "Medicações", text: "Registre o que o paciente usa ou usou, com dose, início e motivo. É um registro do uso, não uma receita." },
      { route: `patients/${pid}/meds`, open: "psiq-med", data: { patient: pid }, sel: 'input[name="dose"]', title: "Dose e situação", text: "Informe dose e posologia e marque se está em uso, suspenso ou encerrado. O histórico fica na ficha." },
      { route: `patients/${pid}/allergies`, sel: '[data-action="psiq-allergy"]', title: "Alergias", text: "Anote a substância e a reação informadas. Elas aparecem no resumo da visão geral." },
      { route: `patients/${pid}/scales`, sel: '[data-action="psiq-scale"]', title: "Escalas PHQ-9 e GAD-7", text: "Responda os itens na consulta e o app calcula a pontuação e a faixa.", tip: "A escala organiza o acompanhamento; não é diagnóstico." },
      { route: `patients/${pid}/overview`, sel: '[data-action="psiq-return"]', title: "Retorno em dias", text: "Defina a cada quantos dias o paciente volta. A tela inicial avisa quem está perto de retornar sem consulta marcada." },
      { route: "settings", sel: '[data-action="psiq-params"]', title: "Parâmetros do espaço", text: "Ligue ou desligue módulos, ajuste o retorno padrão e o prazo de guarda. Desligar só esconde; nada é apagado." },
    ],
  },
  documentos: {
    title: "Documentos guiados",
    time: "cerca de 2 min",
    about: "Termo, documentos guiados e o fluxo rascunho, emitir e entregar.",
    steps: () => [
      { route: "documents", sel: '[data-action="document"]', title: "Novo documento", text: "Todo documento começa como rascunho. Ao emitir, a versão fica preservada; para mudar depois, crie uma nova versão." },
      { route: "documents", open: "document", data: { patient: "" }, sel: ".chooser", title: "Escolha o tipo", text: isPsiq() ? "Há o documento livre e três guiados: termo de consentimento, recibo para reembolso e atestado ou declaração médica." : "Há o documento livre e três guiados: termo de consentimento, contrato terapêutico e recibo para reembolso." },
      { route: "documents", open: "document", data: { patient: "" }, sel: '.chooser-item[data-kind="tcle"]', title: "Termo de consentimento", text: "Você responde a poucas perguntas (modalidade, gravação, mensagens, urgências) e o texto é montado para revisão.", tip: "Ao registrar a entrega do termo assinado, o app pode lançar o consentimento na ficha do paciente." },
      ...(isPsiq() ? [{ route: "documents", open: "document", data: { patient: "" }, sel: '.chooser-item[data-kind="atestado"]', title: "Atestado ou declaração médica", text: "Comparecimento, acompanhamento ou afastamento. O diagnóstico só entra se o paciente autorizar." }] : [{ route: "documents", open: "document", data: { patient: "" }, sel: '.chooser-item[data-kind="contract"]', title: "Contrato terapêutico", text: "Frequência, valor, faltas, reajuste e encerramento. Pode usar um pacote ativo do paciente." }]),
      { route: "documents", sel: '[data-action="document"]', title: "Revisar, emitir, entregar", text: "Em cada documento, revise e imprima, emita a versão e registre a entrega com a referência do comprovante.", tip: "Os modelos são um apoio editável. Confirme as exigências com o seu CRP." },
    ],
  },
  seguranca: {
    title: "Espaços, senha e backup",
    time: "cerca de 1 min",
    about: "Como o app protege os dados e como não perdê-los.",
    steps: () => [
      { route: "settings", sel: ".space-badge", title: "Seu espaço neste aparelho", text: "O espaço tem senha própria e guarda cadastro, agenda e financeiro só neste aparelho. A profissão escolhida no primeiro acesso vale para este aparelho." },
      { route: "settings", sel: ".backup-card", title: "Backup criptografado", text: "O backup é do espaço aberto e só abre com a senha dele. Teste a cópia de tempos em tempos." },
      { route: "settings", sel: '[data-action="password"]', title: "Senha", text: "Troque a senha por aqui. Use de 5 a 50 caracteres; para mais segurança, recomendamos incluir 1 maiúscula, 1 minúscula, 1 número e 1 símbolo (não é obrigatório). Ela precisa ser diferente da senha de qualquer outro espaço neste aparelho.", tip: "Não há recuperação de senha: sem ela, os dados não abrem." },
      { route: "settings", sel: '[data-action="lock"]', title: "Bloquear", text: "Ao terminar, bloqueie o espaço. Para abrir de novo, digite a sua senha na tela de entrada." },
    ],
  },
};

const tourSeen = () => {
  try {
    return localStorage.getItem("psi-tour-seen") === "1";
  } catch {
    return true;
  }
};
const tourMark = () => {
  try {
    localStorage.setItem("psi-tour-seen", "1");
  } catch {}
};

/** Convite na visão geral enquanto o tutorial ainda não foi visto. */
function tourBanner() {
  if (tourSeen()) return "";
  return `<div class="banner tour-banner"><b>Primeira vez por aqui?</b> Um tour de 3 minutos mostra as telas principais, sem alterar nenhum dado.<div class="actions" style="margin-top:10px">${btn("Fazer o tour", "tour-start", 'data-tour="essencial"', "small")}${btn("Agora não", "tour-dismiss", "", "secondary small")}</div></div>`;
}

function tourMenu() {
  modal(
    "Tutorial guiado",
    `<p class="small muted">Escolha um roteiro. O tutorial só mostra e explica: não cria nem altera registros.</p><div class="chooser">${Object.entries(TOURS)
      .filter(([, t]) => !t.only || t.only === kindOf())
      .map(([id, t]) => `<button type="button" class="chooser-item" data-action="tour-start" data-tour="${id}">${icon("help")}<span><b>${esc(t.title)}</b><small>${esc(t.about)} · ${esc(t.time)}</small></span></button>`)
      .join("")}</div>`,
  );
}

function tourBuild() {
  if (tourEls) return;
  const ring = document.createElement("div"),
    coach = document.createElement("div");
  ring.className = "tour-ring";
  ring.hidden = true;
  coach.className = "tour-coach";
  coach.setAttribute("role", "dialog");
  coach.setAttribute("aria-label", "Tutorial guiado");
  coach.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tour]");
    if (!b || b.disabled) return;
    e.stopPropagation();
    if (b.dataset.tour === "next") tourGo(tour.i + 1);
    else if (b.dataset.tour === "back") tourGo(tour.i - 1);
    else tourStop(false);
  });
  tourEls = { ring, coach };
}

/** O painel fica no diálogo quando há um aberto; senão, no corpo da página. */
function tourMount() {
  const dlg = $("#dialog"),
    host = dlg.open ? dlg : document.body;
  if (tourEls.coach.parentNode !== host) host.append(tourEls.ring, tourEls.coach);
}

function tourTarget(st) {
  if (!st?.sel) return null;
  const scope = $("#dialog").open ? $("#dialog") : document,
    list = [...scope.querySelectorAll(st.sel)];
  for (const el of list) {
    const c = el.closest("details:not([open])");
    if (c) c.open = true;
  }
  return list.find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

function tourPlace() {
  if (!tour || !tourEls) return;
  const st = tour.steps[tour.i],
    el = tourTarget(st),
    { ring, coach } = tourEls;
  if (!el) {
    ring.hidden = true;
    coach.classList.remove("at-top");
    return;
  }
  const r = el.getBoundingClientRect(),
    pad = 6,
    box = { top: r.top - pad, bottom: r.bottom + pad, left: r.left - pad, right: r.right + pad },
    over = (c) => !(c.bottom <= box.top || box.bottom <= c.top || c.right <= box.left || box.right <= c.left),
    put = (atTop) => {
      coach.classList.toggle("at-top", atTop);
      return coach.getBoundingClientRect();
    };
  // O painel vai para o lado da tela com mais espaço; se ainda cobrir o alvo, o destaque é recortado.
  const preferTop = r.top + r.height / 2 > window.innerHeight / 2;
  let c = put(preferTop),
    atTop = preferTop;
  if (over(c)) {
    const c2 = put(!preferTop);
    if (!over(c2)) {
      c = c2;
      atTop = !preferTop;
    } else {
      const room = (cc, top) => (top ? box.bottom - cc.bottom : cc.top - box.top);
      const a = room(c, preferTop),
        b = room(c2, !preferTop);
      if (b > a) {
        c = c2;
        atTop = !preferTop;
      } else c = put(preferTop);
    }
  }
  if (over(c)) {
    if (atTop) box.top = Math.min(box.bottom - 24, c.bottom + 8);
    else box.bottom = Math.max(box.top + 24, c.top - 8);
  }
  ring.hidden = false;
  ring.style.top = box.top + "px";
  ring.style.left = box.left + "px";
  ring.style.width = box.right - box.left + "px";
  ring.style.height = box.bottom - box.top + "px";
}

function tourRender() {
  const st = tour.steps[tour.i],
    n = tour.steps.length,
    last = tour.i === n - 1;
  tourEls.coach.innerHTML = `<div class="tour-head"><span class="tour-count">Passo ${tour.i + 1} de ${n}</span><button type="button" class="tour-x" data-tour="stop" aria-label="Encerrar tutorial">×</button></div><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p>${st.tip ? `<p class="tour-tip"><b>Dica:</b> ${esc(st.tip)}</p>` : ""}<div class="tour-progress"><i style="width:${Math.round(((tour.i + 1) / n) * 100)}%"></i></div><div class="tour-actions"><button type="button" class="btn secondary small" data-tour="back" ${tour.i === 0 ? "disabled" : ""}>← Voltar</button><button type="button" class="btn small" data-tour="next">${last ? "Concluir" : "Próximo →"}</button></div>`;
}

const tourFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));

function tourCloseDialog() {
  const dlg = $("#dialog");
  if (!dlg.open) return;
  if (tourEls) document.body.append(tourEls.ring, tourEls.coach);
  dlg.close();
  dlg.innerHTML = "";
}

async function tourGo(i) {
  if (!tour) return;
  if (i >= tour.steps.length) {
    tourStop(true);
    return;
  }
  i = Math.max(0, i);
  const mine = tour,
    st = tour.steps[i];
  if (pageDirty) {
    toast("Salve ou descarte o formulário aberto antes de continuar o tutorial.");
    return;
  }
  tour.i = i;
  if (!st.open) tourCloseDialog();
  const cur = location.hash.slice(1) || "home";
  if (st.route && cur !== st.route && !(st.open && $("#dialog").open)) {
    tourCloseDialog();
    location.hash = st.route;
    render();
  }
  if (st.open) {
    tourCloseDialog();
    tour.opened = true;
    try {
      await ACTIONS[st.open]({ dataset: st.data || {} });
    } catch (e) {
      console.error(e);
    }
  }
  await tourFrame();
  if (!tour || tour !== mine) return;
  tourMount();
  tourRender();
  const el = tourTarget(st);
  if (el) el.scrollIntoView({ block: "center", behavior: "instant" });
  tourPlace();
}

function tourStart(id) {
  const def = TOURS[id];
  if (!def || !state) return;
  if (recorder) {
    toast("Encerre a gravação antes de abrir o tutorial.");
    return;
  }
  const pid = def.needsPatient ? firstPatientId() : null;
  let steps;
  if (def.needsPatient && !pid)
    steps = [{ route: "patients", sel: '[data-action="patient"]', title: "Primeiro, um paciente", text: "Este roteiro usa a ficha de um paciente. Cadastre um e abra o tutorial de novo. Na demonstração já há fichas fictícias." }];
  else steps = def.steps(pid);
  tourStop(false);
  tourBuild();
  tour = { id, i: 0, steps, opened: false };
  tourMark();
  tourGo(0);
}

function tourStop(done) {
  if (!tour) return;
  if (tour.opened) tourCloseDialog();
  tour = null;
  if (tourEls) {
    tourEls.ring.remove();
    tourEls.coach.remove();
    tourEls.coach.innerHTML = "";
  }
  if (done) toast("Tutorial concluído. Você pode reabri-lo quando quiser.");
}

/** Chamado depois de cada render ou abertura de diálogo: reposiciona o destaque. */
function tourSync() {
  if (!tour || !tourEls || !tourEls.coach.firstChild) return;
  tourMount();
  tourPlace();
}

Object.assign(ACTIONS, {
  "tour-menu": () => tourMenu(),
  "tour-start"(b) {
    closeModal();
    tourStart(b.dataset.tour);
  },
  "tour-dismiss"() {
    tourMark();
    render();
  },
});

let tourRaf = 0;
const tourLater = () => {
  if (!tour || tourRaf) return;
  tourRaf = requestAnimationFrame(() => {
    tourRaf = 0;
    tourPlace();
  });
};
window.addEventListener("resize", tourLater);
window.addEventListener("scroll", tourLater, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && tour) tourStop(false);
});
