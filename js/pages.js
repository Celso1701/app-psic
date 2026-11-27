"use strict";
// ===========================================================================
// pages.js — telas
// Funções que devolvem o HTML de cada tela: início, pacientes, ficha, agenda, financeiro,
// arquivos e configurações. (Documentos: documents.js.)
// ===========================================================================
function appointmentRow(a) {
  return `<div class="appointment"><div class="time">${esc(a.time)}<small>${a.duration} min</small></div><span class="avatar">${initials(pName(a.patientId))}</span><div class="info"><b>${esc(pName(a.patientId))}</b><small>${esc(a.mode)} · <span>${esc(a.status)}</span>${pkgLabel(a) ? " · " + pkgLabel(a) : ""}</small></div>${btn(icon("arrow"), "appointment", `data-id="${a.id}" aria-label="Abrir atendimento de ${esc(pName(a.patientId))}"`, "secondary small")}</div>`;
}
function homePage() {
  const ap = appointmentsFor(today()),
    missing = missingSessions(),
    drafts = state.notes.filter((n) => n.status === "Rascunho"),
    waiting = state.documents.filter((d) => docStatus(d) === "Emitido"),
    lowPk = lowPackages(),
    backupDue = !demo && (!state.lastBackup || Date.now() - new Date(state.lastBackup) > 7 * 86400000);
  const row = (count, title, act) =>
    count
      ? `<button data-action="${act}">${icon("doc")}<span><b>${count} ${title}</b><small>Ver pendências e continuar</small></span>${icon("arrow")}</button>`
      : "";
  const backupRow = backupDue
    ? `<button data-nav="settings">${icon("shield")}<span><b>Seu backup merece atenção</b><small>Exporte uma cópia fora deste aparelho</small></span>${icon("arrow")}</button>`
    : "";
  const pendingPanel = `<section class="priority-panel" aria-label="Pendências"><div class="eyebrow">Sua atenção • todos os períodos</div>${row(missing.length, "sessão(ões) sem evolução", "missing-sessions")}${row(drafts.length, "rascunho(s) de evolução", "drafts")}${row(waiting.length, "documento(s) aguardando entrega", "waiting-docs")}${row(lowPk.length, "pacote(s) perto do fim", "low-packages")}${backupRow}${!missing.length && !drafts.length && !waiting.length && !lowPk.length ? "<p>Sem pendências nestas quatro categorias.</p>" : ""}<p class="form-note">Registros antigos sem vínculo de sessão são conferidos por paciente e data.</p></section>`;
  return `<div class="welcome"><div><div class="eyebrow">${new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</div><h1>Um olhar atento.<br>Um dia bem organizado.</h1><p>Olá, ${esc(state.profile.name.split(" ")[0] || "profissional")}. Espaço para o que importa.</p></div><img src="./assets/equilibrio.jpg" alt=""></div>${tourBanner()}${pendingPanel}${psiqHomePanel()}<div class="home-shortcuts" aria-label="Acesso rápido">${[
    ["calendar", "Agendar", "appointment"],
    ["patients", "Paciente", "patient"],
    ["doc", "Evolução", "note"],
  ]
    .map(([i, t, a]) => `<button data-action="${a}">${icon(i)}<span>${t}</span></button>`)
    .join(
      "",
    )}</div><div class="metrics home-metrics">${metric("Atendimentos hoje", ap.filter((a) => a.status !== "Cancelado").length, "Na agenda", "calendar")}${metric("Concluídos", ap.filter((a) => a.status === "Concluído").length, "Hoje", "check")}${metric("Pacientes ativos", state.patients.filter((p) => ["Em acompanhamento", "Em avaliação"].includes(p.status)).length, "Em acompanhamento / avaliação", "patients")}</div><section class="card"><div class="section-head"><h2>Agenda de hoje</h2><button class="btn secondary small" data-nav="agenda">Ver agenda ${icon("arrow")}</button></div>${ap.length ? ap.map(appointmentRow).join("") : empty("Um dia com espaço.", "Agende um atendimento para começar.", "calendar")}</section><div class="quiet-footer">Presença no encontro. Organização nos bastidores.</div>`;
}
function metric(label, value, small, ic, featured = false) {
  return `<div class="metric ${featured ? "featured" : ""}"><div class="metric-top">${label}${icon(ic)}</div><strong>${value}</strong><small>${small}</small></div>`;
}
function patientsPage() {
  const list = state.patients.filter(
    (p) =>
      (!query || p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())) &&
      (!statusFilter || p.status === statusFilter),
  );
  return `<div class="page-head"><div><div class="eyebrow">Cada pessoa, uma história</div><h1>Pacientes</h1><p>${state.patients.length} cadastro(s) no seu espaço</p></div>${btn(icon("plus") + "Novo paciente", "patient")}</div><div class="toolbar"><div class="search">${icon("search")}<input id="patient-search" aria-label="Buscar paciente" placeholder="Buscar pelo nome…" value="${esc(query)}"></div><select id="patient-filter" aria-label="Filtrar situação" style="max-width:210px">${["", "Em acompanhamento", "Em avaliação", "Pausa", "Alta", "Arquivado"].map((v) => `<option value="${v}" ${v === statusFilter ? "selected" : ""}>${v || "Todas as situações"}</option>`).join("")}</select></div><div class="patient-grid">${list
    .map((p) => {
      const next = state.appointments
        .filter(
          (a) =>
            a.patientId === p.id &&
            a.date >= today() &&
            !["Cancelado", "Concluído", "Faltou"].includes(a.status),
        )
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
      return `<button class="patient-card" data-nav="patients/${p.id}/overview"><div class="patient-top"><span class="avatar">${initials(p.name)}</span><span class="chip ${["Pausa", "Arquivado", "Alta"].includes(p.status) ? "gray" : ""}">${esc(p.status)}</span></div><h3>${esc(dName(p))}</h3><p>${p.birth ? "Nascimento: " + fmt(p.birth) : "Nascimento não informado"}</p><div class="patient-bottom"><span>${next ? fmt(next.date) + " · " + next.time : "Sem próximo agendamento"}</span>${icon("arrow")}</div></button>`;
    })
    .join(
      "",
    )}</div>${!list.length ? empty("Nenhum paciente encontrado.", "Crie um cadastro ou ajuste sua busca.", "patients") : ""}`;
}
function patientPage(id, tab) {
  const p = pBy(id);
  if (!p) return empty("Paciente não encontrado.");
  const psq = isPsiq();
  let tabs = [
    ["overview", "Visão geral"],
    ["registration", "Cadastro"],
    ["anamnesis", "Anamnese"],
    ["notes", "Registro documental"],
    ["private", "Anotações pessoais"],
    ["plan", "Plano"],
    ["appointments", "Sessões"],
    ["packages", "Pacotes"],
    ["medications", "Saúde"],
    ["consents", "Consentimentos"],
    ["documents", "Documentos"],
    ["files", "Arquivos"],
    ["finance", "Financeiro"],
  ];
  if (psq) {
    tabs = tabs.filter(([r]) => !["private", "packages", "medications"].includes(r));
    tabs.find(([r]) => r === "notes")[1] = "Evolução";
    const at = tabs.findIndex(([r]) => r === "consents");
    tabs.splice(at, 0, ...psiqTabs());
  }
  if (!tabs.some(([r]) => r === tab)) tab = "overview";
  let body = "";
  const notes = state.notes
      .filter((n) => n.patientId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    aps = state.appointments
      .filter((a) => a.patientId === id)
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  if (tab === "overview")
    body = `<div class="grid2"><div class="card"><div class="section-head"><h2>Sobre o acompanhamento</h2>${btn(icon("edit"), "patient", `data-id="${id}" aria-label="Editar paciente"`, "secondary small")}</div><div class="detail-list">${detail("Situação", p.status)}${detail("Nascimento", fmt(p.birth))}${detail("Contato", p.phone || "Não informado")}${detail("Cadastro", new Date(p.createdAt).toLocaleDateString("pt-BR"))}</div><div class="hr"></div><h3>Plano de acompanhamento</h3><p class="note-text muted">${esc(p.plan || "Registre objetivos e próximos passos na aba Plano.")}</p></div><div class="stack"><div class="card"><h2>Próximos passos</h2><div class="actions">${btn(icon("calendar") + "Agendar", "appointment", `data-patient="${id}"`, "secondary")}${btn(icon("doc") + "Nova evolução", "note", `data-patient="${id}"`, "secondary")}${btn(icon("folder") + "Anexar arquivo", "upload", `data-patient="${id}"`, "secondary")}</div></div><div class="card"><div class="eyebrow">Histórico do acompanhamento</div><h2>${notes.length} evolução(ões)</h2><p class="muted small">${aps.filter((a) => a.status === "Concluído").length} atendimento(s) concluído(s) · ${notes.filter((n) => n.status === "Rascunho").length} rascunho(s)</p></div>${psq ? psiqOverview(p) : ""}</div></div>`;
  if (tab === "registration")
    body = `<div class="card"><div class="section-head"><h2>Dados cadastrais</h2>${btn("Editar cadastro", "patient", `data-id="${id}"`, "secondary")}</div><div class="detail-list">${[
      ["Nome", p.name],
      ["Nome social", p.social],
      ["Nascimento", fmt(p.birth)],
      ["CPF", p.cpf ? fmtDoc(p.cpf) : ""],
      ["Telefone", p.phone],
      ["E-mail", p.email],
      ["Ocupação", p.occupation],
      ["Grau de risco", p.risk || "Não avaliado"],
      ["Endereço", p.address],
      ["Responsável legal / vínculo", p.guardian],
      ["Contato de emergência", p.emergency],
      ["Preferência de contato", p.contact],
    ]
      .map(([k, v]) => detail(k, v || "Não informado"))
      .join("")}</div></div>`;
  if (["anamnesis", "plan", "medications"].includes(tab)) {
    const labels = {
      anamnesis: [
        "Anamnese",
        "Demanda, contexto, história relevante e informações necessárias ao acompanhamento.",
      ],
      plan: ["Plano de acompanhamento", "Objetivos acordados, intervenções e revisões pelo profissional."],
      medications: [
        "Saúde e medicações informadas",
        "Registre a fonte e o prescritor externo. Este aplicativo não emite prescrição de medicamentos.",
      ],
    };
    body = `<div class="card"><h2>${labels[tab][0]}</h2><p class="muted small">${labels[tab][1]}</p><form data-form="patient-text"><input type="hidden" name="patientId" value="${id}"><input type="hidden" name="section" value="${tab}">${area("Registro", "text", p[tab] || "", 'rows="10" maxlength="30000"')}<div class="error" role="alert"></div><div class="actions layout-end"><button class="btn" type="submit">Salvar registro</button><span class="muted small">${p.updatedAt ? "Última atualização: " + new Date(p.updatedAt).toLocaleString("pt-BR") : ""}</span></div></form></div>`;
  }
  if (tab === "notes")
    body = `<div class="section-head"><h2>${psq ? "Evolução" : "Registro documental"}</h2>${btn(icon("plus") + "Nova evolução", "note", `data-patient="${id}"`)}</div>${recordGuide()}${notes.length ? notes.map(noteCard).join("") : empty("Nenhuma evolução registrada.", "Comece pela primeira sessão.", "doc")}`;
  if (tab === "appointments")
    body = `<div class="card"><div class="section-head"><h2>Sessões e agenda</h2>${btn(icon("plus") + "Agendar", "appointment", `data-patient="${id}"`)}</div>${aps.length ? aps.map((a) => `<div class="small muted" style="margin-top:16px">${fmt(a.date)}</div>${appointmentRow(a)}`).join("") : empty("Nenhum atendimento agendado.", "", "calendar")}</div>`;
  if (tab === "consents")
    body = `<div class="card"><div class="section-head"><h2>Registro de consentimentos</h2>${btn(icon("plus") + "Registrar", "consent", `data-patient="${id}"`)}</div><p class="muted small">Registre o consentimento obtido e anexe o termo na aba Arquivos. Este registro não é uma assinatura do paciente.</p>${p.consents.length ? p.consents.map((c) => `<div class="consent-row">${icon(c.revoked ? "close" : "check")}<div class="info"><b>${esc(c.purpose)}</b><small>${fmt(c.date)} · ${c.revoked ? "Revogado em " + new Date(c.revoked).toLocaleDateString("pt-BR") : "Registrado pelo profissional"}</small><p class="small">${esc(c.detail)}</p></div>${!c.revoked ? btn("Revogar", "revoke-consent", `data-patient="${id}" data-id="${c.id}"`, "secondary small") : ""}</div>`).join("") : empty("Nenhum consentimento registrado.")}</div>`;
  if (psq && ["meds", "allergies", "exams", "scales"].includes(tab)) body = psiqTab(id, tab);
  if (tab === "private") body = privatePage(id);
  if (tab === "packages") body = packagesPage(id);
  if (tab === "documents") body = documentsPage(id);
  if (tab === "files") body = filesPage(id);
  if (tab === "finance") body = financePage(id);
  return `<div class="patient-hero"><span class="avatar">${initials(p.name)}</span><div><h1>${esc(dName(p))}</h1><p>${esc(p.status)} · Ficha individual</p></div><div class="spacer"></div><div class="actions">${btn(icon("plus") + "Nova evolução", "note", `data-patient="${id}"`)}${p.phone ? btn("WhatsApp", "whatsapp", `data-patient="${id}"`, "secondary") : ""}</div></div><nav class="tabs" aria-label="Abas da ficha">${tabs.map(([r, t]) => `<button data-nav="patients/${id}/${r}" class="${tab === r ? "active" : ""}">${t}</button>`).join("")}</nav>${body}<section class="card layout-end"><h3>Portabilidade deste paciente</h3><p class="small">Exporte um arquivo legível ou dados estruturados. Escolha os conteúdos antes de baixar.</p>${btn("Exportar registros", "portable", `data-patient="${esc(id)}"`, "secondary")}</section>`;
}
function detail(k, v) {
  return `<div><span>${k}</span><b>${esc(v)}</b></div>`;
}
function noteCard(n) {
  const pn = privateOf(n.id);
  return `<article class="card note-card"><header><div><b>${fmt(n.date)} · ${esc(n.theme || "Evolução de sessão")}</b><div class="small muted">${esc(n.author)}</div></div><span class="chip ${n.status === "Rascunho" ? "amber" : ""}">${n.status}</span></header>${n.parentId ? '<p class="small muted">Adendo vinculado a registro anterior.</p>' : ""}${[
    ["Relato", n.report],
    ["Procedimentos e observações", n.intervention],
    ["Próximos passos", n.plan],
  ]
    .filter((x) => x[1])
    .map(([k, v]) => `<div class="note-label">${k}</div><div class="note-text">${esc(v)}</div>`)
    .join(
      "",
    )}${pn ? `<details class="private-box"><summary>${icon("lock")} Anotação pessoal · só você vê</summary><div class="note-text">${esc(pn.text)}</div></details>` : ""}<footer><div class="actions">${btn(icon("lock") + (pn ? "Anotação pessoal" : "Adicionar anotação pessoal"), "private-note", `data-patient="${n.patientId}" data-note="${n.id}" ${pn ? `data-id="${pn.id}"` : ""}`, "secondary small")}${n.status === "Rascunho" ? btn("Editar rascunho", "note", `data-id="${n.id}"`, "secondary small") + btn("Finalizar", "finalize-note", `data-id="${n.id}"`, "small") : btn("Acrescentar adendo", "note", `data-patient="${n.patientId}" data-parent="${n.id}"`, "secondary small")}<span>${n.finalizedAt ? "Finalizado em " + new Date(n.finalizedAt).toLocaleString("pt-BR") : "Salvo em " + new Date(n.createdAt).toLocaleString("pt-BR")}</span></div></footer></article>`;
}
function agendaPage() {
  let [y, m] = calendarMonth.split("-").map(Number),
    first = new Date(y, m - 1, 1).getDay(),
    count = new Date(y, m, 0).getDate();
  const ap = appointmentsFor(selectedDay);
  return `<div class="page-head"><div><div class="eyebrow">Tempo para cada encontro</div><h1>Agenda</h1><p>Organize seus horários e acompanhe os atendimentos.</p></div>${btn(icon("plus") + "Agendar", "appointment")}</div><div class="calendar-layout"><section class="card"><div class="calendar-head">${btn(icon("back"), "month-prev", 'aria-label="Mês anterior"', "secondary small")}<select id="cal-month" aria-label="Mês">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === m ? "selected" : ""}>${new Date(2026, i, 1).toLocaleDateString("pt-BR", { month: "long" })}</option>`).join("")}</select><input id="cal-year" type="number" min="1900" max="2200" value="${y}" aria-label="Ano">${btn(icon("arrow"), "month-next", 'aria-label="Próximo mês"', "secondary small")}${btn("Hoje", "today", "", "secondary small")}</div><div class="calendar">${["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((x) => `<div class="weekday">${x}</div>`).join("")}${"<span></span>".repeat(first)}${Array.from(
    { length: count },
    (_, i) => {
      const d = calendarMonth + "-" + String(i + 1).padStart(2, "0"),
        n = appointmentsFor(d).filter((a) => a.status !== "Cancelado").length;
      return `<button class="day ${d === selectedDay ? "selected" : ""} ${d === today() ? "today" : ""}" data-action="day" data-date="${d}" aria-label="${fmt(d)}, ${n} atendimento(s)">${i + 1}${n ? `<small>${n} sessão${n > 1 ? "s" : ""}</small>` : ""}</button>`;
    },
  ).join(
    "",
  )}</div></section><section class="card"><div class="section-head"><div><div class="eyebrow">Dia selecionado</div><h2>${fmt(selectedDay)}</h2></div>${icon("calendar")}</div>${ap.length ? ap.map(appointmentRow).join("") : empty("Nenhum atendimento neste dia.", "Escolha um horário para agendar.", "calendar")}<div class="layout-end">${btn(icon("plus") + "Novo horário", "appointment", `data-date="${selectedDay}"`, "secondary")}</div></section></div>`;
}
function financePage(patientId = "") {
  // Visões extras (só no financeiro geral, não na ficha do paciente): ver finance2.js
  if (!patientId && financeView === "mes") return mesView();
  if (!patientId && financeView === "fluxo") return fluxoView();
  const all = state.charges.filter((c) => !patientId || c.patientId === patientId),
    charges = all.filter((c) => c.date.slice(0, 7) === financeMonth),
    payments = all
      .flatMap((c) => c.payments.map((p) => ({ ...p, patientId: c.patientId, description: c.description })))
      .filter((p) => p.date.slice(0, 7) === financeMonth)
      .sort((a, b) => b.date.localeCompare(a.date)),
    // Despesa conta no caixa pela data em que foi PAGA (cartão em aberto ainda não conta).
    expenses = patientId ? [] : state.expenses.filter((e) => expPaidDate(e) && expPaidDate(e).slice(0, 7) === financeMonth),
    sum = (a, f) => a.reduce((s, x) => s + f(x), 0),
    received = sum(payments, (p) => p.amount),
    spent = sum(expenses, (e) => e.amount),
    due = sum(charges, balance),
    overdue = all.filter((c) => c.date < today() && balance(c) > 0),
    open = all.filter((c) => balance(c) > 0),
    { soon } = openCharges(all), // vencem de hoje até hoje + 3 dias
    methods = {},
    categories = {};
  payments.forEach((p) => (methods[p.method] = (methods[p.method] || 0) + p.amount));
  expenses.forEach((e) => (categories[e.category] = (categories[e.category] || 0) + e.amount));
  const breakdown = (obj, total) =>
    Object.entries(obj)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([k, v]) =>
          `<div><label><span>${esc(k)}</span><b>${money(v)}</b></label><div class="bar"><span style="width:${total ? (v / total) * 100 : 0}%"></span></div></div>`,
      )
      .join("");
  const rows = (list) =>
    list
      .map(
        (c) =>
          `<article class="receivable"><div><b>${esc(pName(c.patientId))}</b><p>${esc(c.description)}</p><small>Vence ${fmt(c.date)}${balance(c) > 0 ? " (" + dueText(c.date) + ")" : ""} · <span class="chip ${balance(c) === 0 ? "" : c.date < today() ? "red" : "amber"}">${balance(c) === 0 ? "Quitado" : c.date < today() ? "Vencido" : c.payments.length ? "Parcial" : "Em aberto"}</span></small></div><div class="receivable-value"><b>${money(balance(c))}</b><small>Saldo de ${money(c.amount)}</small>${balance(c) > 0 ? btn("Receber", "payment", `data-id="${c.id}"`, "small") : icon("check")}</div></article>`,
      )
      .join("");
  return `<div class="page-head"><div><div class="eyebrow">Gestão do consultório</div><h1>Financeiro</h1><p>Caixa, recebimentos e pendências em um só lugar.</p></div><div class="actions">${btn(icon("plus") + "Recebível", "charge", patientId ? `data-patient="${patientId}"` : "")}${btn(icon("package") + "Pacote", "package", patientId ? `data-patient="${patientId}"` : "", "secondary")}${patientId ? btn(icon("receipt") + "Recibo", "receipt", `data-patient="${patientId}"`, "secondary") : ""}${!patientId ? btn("Despesa", "expense", "", "secondary") : ""}</div></div>${!patientId ? financeTabs() : ""}<section class="finance-period"><label>Período de análise<input type="month" id="finance-month" value="${financeMonth}"></label><p>Caixa pela data do pagamento.<br>Recebíveis pela data de vencimento.</p></section><div class="metrics">${metric("Recebido", money(received), payments.length + " pagamento(s)", "wallet", true)}${metric("A receber", money(due), "Vencimentos deste mês", "clock")}${!patientId ? metric("Despesas pagas", money(spent), expenses.length + " lançamento(s)", "wallet") + metric("Resultado de caixa", money(received - spent), "Recebido menos despesas", "wallet") : ""}</div><section class="finance-overview"><div><small>Pendente · todos os meses</small><b>${money(sum(open, balance))}</b></div><div><small>Vencido até ontem · todos os meses</small><b class="overdue-value">${money(sum(overdue, balance))}</b></div><div><small>Recebíveis com vencimento no mês</small><b>${money(sum(charges, (c) => c.amount))}</b></div></section>${overdue.length ? `<details class="card overdue-list"><summary>${overdue.length} recebível(is) vencido(s) · conferir pendências</summary><p class="form-note">Visão de todos os meses, independente do período selecionado.</p>${rows(overdue)}</details>` : ""}${soon.length ? `<details class="card overdue-list soon-list" open><summary>${soon.length} recebível(is) nos próximos 3 dias · ${money(sum(soon, balance))}</summary>${rows(soon)}</details>` : ""}${!patientId ? packagesSummary() : ""}<section class="card layout-end"><div class="section-head"><h2>Recebíveis do mês</h2><span class="chip gray">${charges.length}</span></div>${charges.length ? rows(charges) : empty("Nenhum recebível neste mês.", "Use + Recebível para cadastrar.", "wallet")}</section><div class="grid2 layout-end"><section class="card"><h2>Recebimentos por forma</h2><div class="balance-bars">${payments.length ? breakdown(methods, received) : empty("Nenhum pagamento no período.")}</div></section>${!patientId ? `<section class="card"><h2>Despesas por categoria</h2><div class="balance-bars">${expenses.length ? breakdown(categories, spent) : empty("Nenhuma despesa no período.")}</div></section>` : ""}</div><section class="card layout-end"><h2>Histórico de pagamentos</h2><p class="form-note">Valores efetivamente recebidos no período, inclusive pagamentos parciais.</p>${payments.length ? payments.map((p) => `<div class="appointment"><div class="info"><b>${esc(pName(p.patientId))}</b><small>${fmt(p.date)} · ${esc(p.method)} · ${esc(p.description)}</small></div><b>${money(p.amount)}</b></div>`).join("") : empty("Nenhum pagamento registrado.")}</section>${!patientId ? `<section class="card layout-end"><div class="section-head"><h2>Despesas pagas</h2>${btn("Adicionar", "expense", "", "secondary small")}</div>${expenses.length ? expenses.map((e) => `<div class="appointment"><div class="info"><b>${esc(e.description)}</b><small>${esc(e.category)} · ${e.method === "cartao" ? "cartão · pago em " + fmt(e.paidDate) : fmt(e.date)}</small></div><b>${money(e.amount)}</b></div>`).join("") : empty("Nenhuma despesa registrada.")}</section>` : ""}`;
}
function fileRow(f) {
  return `<div class="card appointment" style="margin-bottom:12px"><div class="info"><b>${esc(f.name)}</b><small>${new Date(f.createdAt).toLocaleString("pt-BR")} · ${(f.size / 1024 / 1024).toFixed(2)} MB${f.restricted ? ' · <span class="chip gray">Acesso exclusivo</span>' : ""}</small></div><div class="actions">${btn(f.type.startsWith("audio/") ? "Ouvir" : "Abrir", "open-file", `data-id="${f.id}"`, "secondary small")}${btn("Excluir", "delete-file", `data-id="${f.id}"`, "danger small")}</div></div>`;
}
function filesPage(id) {
  const all = state.files.filter((f) => f.patientId === id),
    open = all.filter((f) => !f.restricted),
    restricted = all.filter((f) => f.restricted);
  return `<div class="section-head"><h2>Arquivos do paciente</h2><div class="actions">${btn(icon("mic") + "Áudio local", "record", `data-patient="${id}"`, "secondary")}${btn(icon("plus") + "Anexar", "upload", `data-patient="${id}"`)}</div></div><div class="banner">Anexos ficam neste aparelho e entram no backup criptografado. PDF ou imagem: até 3 MB por arquivo. Áudio: até 10 minutos ou 15 MB por gravação.</div>${open.length ? open.map(fileRow).join("") : empty("Nenhum arquivo anexado.")}<div class="private-box layout-end"><b>${icon("lock")} Pasta restrita · instrumentos de avaliação</b><p class="small muted" style="margin:6px 0 0">Protocolos, folhas de resposta e materiais de aplicação de instrumentos ${isPsiq() ? "de avaliação" : "psicológicos"} ficam aqui, de acesso exclusivo do profissional. Nunca entram na exportação do paciente. ${isPsiq() ? "Confirme as orientações do CRM sobre esse material." : "Confirme as orientações do CFP e do seu CRP sobre esse material."}</p></div>${restricted.length ? restricted.map(fileRow).join("") : '<p class="small muted">Nenhum material restrito. Ao anexar, marque a opção de pasta restrita.</p>'}`;
}
/** Aviso do prazo de guarda (valor do espaço; editável nos parâmetros) e opção de apagar o aparelho. */
function retentionCard() {
  const K = KI(),
    y = state.profile.retentionYears;
  return `<section class="card layout-end"><div class="section-head"><h2>Prazo de guarda</h2>${icon("shield")}</div><p class="small">Neste espaço o aviso usa <b>${y} anos</b>. ${esc(K.retentionNote)} Confirme o prazo com o ${K.council}; este aviso não é parecer jurídico e o app não apaga registros sozinho.</p><details class="compact-details"><summary>Apagar todos os dados deste aparelho</summary><p class="small">Remove o espaço, os registros e a profissão escolhida neste aparelho. Exporte um backup antes: não há como desfazer.</p>${btn("Apagar tudo neste aparelho", "wipe-device", "", "secondary small")}</details></section>`;
}
function settingsPage() {
  const p = state.profile;
  return `<div class="page-head"><div><div class="eyebrow">Seu consultório, sua identidade</div><h1>Meu espaço</h1></div></div><section class="professional-card"><img class="profile-art" src="./assets/conhecimento.jpg" alt=""><span class="avatar professional-avatar">${initials(p.name) || "Ψ"}</span><div class="profile-copy"><div class="eyebrow">Perfil profissional</div><h2>${esc(p.name || "Seu nome profissional")}</h2><p>${esc(p.title || KI().title)} · ${KI().council} ${esc(p.crp || "não informado")}</p><p>${esc(p.clinic || "Meu consultório")}${p.city ? " · " + esc(p.city) : ""}</p>${p.approach ? `<span class="profile-tag">${esc(p.approach)}</span>` : ""}</div>${btn(icon("edit") + "Editar perfil", "profile", "", "secondary small")}</section><div class="grid2 layout-end"><section class="card backup-card"><div class="section-head"><div><div class="eyebrow">Cópia de segurança</div><h2>Backup dos registros</h2></div><span class="module-icon">${icon("shield")}</span></div><p class="small">${state.lastBackup ? "Última exportação: " + new Date(state.lastBackup).toLocaleString("pt-BR") : "Você ainda não exportou uma cópia neste espaço."}</p><div class="actions">${btn(icon("download") + "Exportar backup", "backup")}${btn("Testar cópia", "test-backup", "", "secondary")}</div><p class="small">Teste de restauração: ${state.backupTest ? esc(new Date(state.backupTest.at).toLocaleString("pt-BR")) + " · " + esc(state.backupTest.file) : "nenhum teste concluído"}</p><p class="form-note">O teste abre a cópia em memória e verifica estrutura e vínculos. Não substitui a base atual nem comprova armazenamento fora do aparelho.</p><p class="form-note layout-end">Guarde o arquivo fora do aparelho e conserve a senha.</p><details class="compact-details"><summary>Mais opções de proteção</summary>${btn("Restaurar uma cópia", "restore", "", "secondary small")}<p class="small">Os dados ficam neste navegador, sem sincronização. Limpar o navegador pode apagar seus registros. Restaurar substitui a base após confirmação; backups antigos mantêm a senha antiga.</p><div class="actions">${btn("Alterar senha", "password", "", "secondary small")}${btn("Histórico local", "audit", "", "secondary small")}${btn("Solicitar persistência", "persist", "", "secondary small")}${btn("Bloquear espaço", "lock", "", "secondary small")}</div><p class="form-note layout-end">Persistência não substitui backup. Histórico local não é uma trilha inviolável de auditoria.</p></details></section><section class="card"><div class="section-head"><h2>Ferramentas</h2>${icon("settings")}</div><div class="quick-grid"><button class="quick" data-nav="documents">${icon("doc")}Documentos</button><button class="quick" data-action="install">${icon("download")}Instalar app</button><button class="quick" data-action="tour-menu">${icon("help")}Tutorial guiado</button><button class="quick" data-action="help">${icon("folder")}Como usar</button><button class="quick" data-action="psiq-params">${icon("settings")}Parâmetros do espaço</button></div></section></div>${retentionCard()}<div class="version">${esc(KI().brand)} · Versão ${VERSION} · ${demo ? "Demonstração" : "Espaço local protegido"}</div>`;
}
