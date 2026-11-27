// finance2.js — Financeiro: visões "Por mês" e "Fluxo" e despesas no cartão de crédito.
//
// Adaptado da lógica do módulo financeiro do app modelo (corsyncimoveis), mantendo as
// cores e o estilo deste app. Nada aqui altera o que já era gravado: os campos novos são
// opcionais e as despesas antigas continuam valendo como "pagas na data do lançamento".
//
// Modelo de dados (tudo em centavos, datas em AAAA-MM-DD):
//   despesa à vista  → { date }                              paga em `date` (como sempre foi)
//   despesa no cartão → { method:"cartao", date (compra),
//                         dueDate (vencimento da fatura), paidDate ("" = em aberto) }
//   perfil            → profile.cardDay (1–31) = dia de vencimento da fatura do cartão
//
// Regras:
//   • Caixa pela DATA DO PAGAMENTO: despesa no cartão só entra no caixa quando for marcada como paga.
//   • Cartão em aberto aparece em "Por mês" e no "Fluxo" no mês/dia do vencimento da fatura.
//   • Recebível em aberto aparece pelo vencimento; pagamentos já feitos, pela data em que foram feitos.

let financeView = "resumo"; // "resumo" | "mes" | "fluxo"
let fluxoIni = "";
let fluxoFim = "";

const FLUXO_MAX_DIAS = 366; // limite para a lista diária não ficar enorme

// ---------- datas ----------
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthStartOf = (ym) => ym + "-01";
const monthEndOf = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return isoOf(new Date(y, m, 0)); // dia 0 do mês seguinte = último dia deste mês
};
const addDaysIso = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return isoOf(new Date(y, m - 1, d + n));
};
const shiftMonth = (ym, n) => {
  const [y, m] = ym.split("-").map(Number);
  return isoOf(new Date(y, m - 1 + n, 1)).slice(0, 7);
};

// ---------- cartão de crédito ----------
/** Data em que a despesa deixou (ou deixará) de ser dívida: à vista = a própria data; cartão = quando foi paga. */
function expPaidDate(e) {
  return e.method === "cartao" ? e.paidDate || "" : e.date;
}
/** Despesas no cartão ainda não pagas (fatura em aberto). */
function openCardExpenses() {
  return state.expenses.filter((e) => e.method === "cartao" && !e.paidDate);
}
/**
 * Vencimento da fatura: se o dia da compra já chegou ao dia de vencimento, a compra
 * cai na fatura do mês seguinte; senão, no mês corrente. Meses curtos usam o último dia.
 */
function cardDueDate(purchaseIso, cardDay) {
  const [y, m, d] = purchaseIso.split("-").map(Number);
  let yy = y,
    mm = m - 1;
  if (d >= cardDay) {
    mm += 1;
    if (mm > 11) {
      mm = 0;
      yy += 1;
    }
  }
  const last = new Date(yy, mm + 1, 0).getDate();
  return isoOf(new Date(yy, mm, Math.min(cardDay, last)));
}

// ---------- peças de tela ----------
function financeTabs() {
  const t = (v, label) =>
    `<button type="button" class="${financeView === v ? "active" : ""}" data-action="fin-view" data-view="${v}">${label}</button>`;
  return `<div class="tabs" role="tablist" aria-label="Visões do financeiro">${t("resumo", "Resumo")}${t("mes", "Por mês")}${t("fluxo", "Fluxo")}</div>`;
}
function financeHead() {
  return `<div class="page-head"><div><div class="eyebrow">Gestão do consultório</div><h1>Financeiro</h1><p>Caixa, recebimentos e pendências em um só lugar.</p></div><div class="actions">${btn(icon("plus") + "Recebível", "charge")}${btn(icon("package") + "Pacote", "package", "", "secondary")}${btn("Despesa", "expense", "", "secondary")}</div></div>`;
}
const finSum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const finColor = (v) => (v < 0 ? "overdue-value" : "");

// ---------- visão "Por mês" ----------
// Tudo o que está EM ABERTO no mês escolhido: a receber (saldo dos recebíveis) e a pagar (cartão).
function mesView() {
  const ym = financeMonth;
  const rec = state.charges.filter((c) => balance(c) > 0 && c.date.slice(0, 7) === ym);
  const pag = openCardExpenses().filter((e) => (e.dueDate || e.date).slice(0, 7) === ym);
  const totRec = finSum(rec, balance),
    totPag = finSum(pag, (e) => e.amount);
  const itens = [
    ...rec.map((c) => ({ k: "r", date: c.date, c })),
    ...pag.map((e) => ({ k: "p", date: e.dueDate || e.date, e })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const chip = (date) =>
    date < today() ? '<span class="chip red">Vencido</span>' : '<span class="chip amber">Em aberto</span>';
  const linha = (it) =>
    it.k === "r"
      ? `<article class="receivable"><div><b>${esc(pName(it.c.patientId))}</b><p>${esc(it.c.description)}</p><small>A receber · vence ${fmt(it.date)} · ${chip(it.date)}</small></div><div class="receivable-value"><b>+ ${money(balance(it.c))}</b>${btn("Receber", "payment", `data-id="${it.c.id}"`, "small")}</div></article>`
      : `<article class="receivable"><div><b>${esc(it.e.description)}</b><p>Cartão de crédito · ${esc(it.e.category)} · compra em ${fmt(it.e.date)}</p><small>A pagar · fatura vence ${fmt(it.date)} · ${chip(it.date)}</small></div><div class="receivable-value"><b>− ${money(it.e.amount)}</b>${btn("Pagar", "exp-pay", `data-id="${it.e.id}"`, "small")}</div></article>`;
  const cats = {};
  pag.forEach((e) => (cats[e.category] = (cats[e.category] || 0) + e.amount));
  const catHtml = Object.entries(cats)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([k, v]) =>
        `<div><label><span>${esc(k)}</span><b>${money(v)}</b></label><div class="bar"><span style="width:${totPag ? (v / totPag) * 100 : 0}%"></span></div></div>`,
    )
    .join("");
  const vencidas = openCardExpenses().filter((e) => (e.dueDate || e.date) < today());
  return `${financeHead()}${financeTabs()}<section class="finance-period"><div class="actions"><button type="button" class="icon-btn" aria-label="Mês anterior" data-action="fin-month" data-d="-1">‹</button><label>Mês<input type="month" id="finance-month" value="${ym}"></label><button type="button" class="icon-btn" aria-label="Próximo mês" data-action="fin-month" data-d="1">›</button></div><p>Em aberto pelo vencimento.<br>O que já foi pago aparece no Resumo.</p></section>
  <section class="finance-overview"><div><small>A receber no mês</small><b>${money(totRec)}</b></div><div><small>A pagar no mês</small><b class="overdue-value">${money(totPag)}</b></div><div><small>Saldo previsto</small><b class="${finColor(totRec - totPag)}">${money(totRec - totPag)}</b></div></section>
  <section class="card layout-end"><div class="section-head"><h2>Total no cartão de crédito</h2><b>${money(totPag)}</b></div><p class="form-note">Faturas em aberto com vencimento neste mês.${vencidas.length ? ` Há ${vencidas.length} despesa(s) de cartão vencida(s), somando ${money(finSum(vencidas, (e) => e.amount))}, em todos os meses.` : ""}</p>${catHtml ? `<div class="balance-bars">${catHtml}</div>` : ""}</section>
  <section class="card layout-end"><div class="section-head"><h2>Lançamentos em aberto</h2><span class="chip gray">${itens.length}</span></div>${itens.length ? itens.map(linha).join("") : empty("Nada em aberto neste mês.", "Recebíveis e despesas de cartão pendentes aparecem aqui.", "check")}</section>`;
}

// ---------- visão "Fluxo" (dia a dia) ----------
/** Movimentos de um dia: entradas e saídas, já realizadas ou previstas (em aberto). */
function fluxoDia(iso) {
  const itens = [];
  state.charges.forEach((c) => {
    c.payments.forEach((p) => {
      if (p.date === iso)
        itens.push({ t: "in", real: true, v: p.amount, nome: pName(c.patientId), desc: `${c.description} · ${p.method}` });
    });
    if (c.date === iso && balance(c) > 0)
      itens.push({ t: "in", real: false, v: balance(c), nome: pName(c.patientId), desc: `${c.description} · vencimento` });
  });
  state.expenses.forEach((e) => {
    if (expPaidDate(e) === iso)
      itens.push({ t: "out", real: true, v: e.amount, nome: e.description, desc: `${e.category}${e.method === "cartao" ? " · cartão" : ""}` });
    if (e.method === "cartao" && !e.paidDate && e.dueDate === iso)
      itens.push({ t: "out", real: false, v: e.amount, nome: e.description, desc: `${e.category} · fatura do cartão` });
  });
  return itens;
}
/** Saldo de caixa realizado antes da data inicial: pagamentos recebidos menos despesas pagas. */
function saldoAnterior(ini) {
  const rec = finSum(
    state.charges.flatMap((c) => c.payments).filter((p) => p.date < ini),
    (p) => p.amount,
  );
  const pag = finSum(
    state.expenses.filter((e) => expPaidDate(e) && expPaidDate(e) < ini),
    (e) => e.amount,
  );
  return rec - pag;
}
function fluxoView() {
  if (!fluxoIni || !fluxoFim) {
    const ym = today().slice(0, 7);
    fluxoIni = monthStartOf(ym);
    fluxoFim = monthEndOf(ym);
  }
  const chips = [
    ["hoje", "Hoje"],
    ["semana", "Próx. 7 dias"],
    ["mes", "Este mês"],
  ]
    .map(([k, l]) => `<button type="button" class="btn secondary small" data-action="fluxo-period" data-p="${k}">${l}</button>`)
    .join("");
  let head = `${financeHead()}${financeTabs()}<section class="card"><div class="actions">${chips}</div><div class="fields layout-end"><label>Data inicial<input type="date" id="fluxo-ini" value="${fluxoIni}"></label><label>Data final<input type="date" id="fluxo-fim" value="${fluxoFim}" min="${fluxoIni}"></label></div></section>`;
  const dias = Math.round((new Date(fluxoFim + "T12:00:00") - new Date(fluxoIni + "T12:00:00")) / 86400000) + 1;
  if (!(dias >= 1) || dias > FLUXO_MAX_DIAS)
    return head + `<section class="card layout-end">${empty("Escolha um período válido.", `Do mesmo dia até no máximo ${FLUXO_MAX_DIAS} dias.`, "calendar")}</section>`;
  const ant = saldoAnterior(fluxoIni);
  let acc = ant,
    totIn = 0,
    totOut = 0,
    linhas = "";
  for (let i = 0; i < dias; i++) {
    const iso = addDaysIso(fluxoIni, i);
    const mov = fluxoDia(iso);
    const ent = finSum(mov.filter((x) => x.t === "in"), (x) => x.v),
      sai = finSum(mov.filter((x) => x.t === "out"), (x) => x.v);
    acc += ent - sai;
    totIn += ent;
    totOut += sai;
    const cel = `<span>${ent ? money(ent) : "—"}</span><span class="overdue-value">${sai ? money(sai) : "—"}</span><b class="${finColor(acc)}">${money(acc)}</b>`;
    linhas += mov.length
      ? `<button type="button" class="flux-row ${iso === today() ? "hoje" : ""}" data-action="fluxo-day" data-date="${iso}"><span>${fmt(iso)}</span>${cel}</button>`
      : `<div class="flux-row vazio ${iso === today() ? "hoje" : ""}"><span>${fmt(iso)}</span>${cel}</div>`;
  }
  // Recebíveis em aberto que venceram ANTES do período: ficam fora do saldo, mas avisamos.
  const atraso = state.charges.filter((c) => balance(c) > 0 && c.date < fluxoIni);
  const atrasoCartao = openCardExpenses().filter((e) => e.dueDate < fluxoIni);
  const aviso =
    atraso.length || atrasoCartao.length
      ? `<p class="form-note">Fora do saldo: ${atraso.length} recebível(is) em aberto (${money(finSum(atraso, balance))}) e ${atrasoCartao.length} despesa(s) de cartão em aberto (${money(finSum(atrasoCartao, (e) => e.amount))}) com vencimento antes de ${fmt(fluxoIni)}.</p>`
      : "";
  return `${head}<section class="card layout-end flux">
    <div class="flux-row flux-head"><span>Data</span><span>Entradas</span><span>Saídas</span><span>Saldo</span></div>
    <div class="flux-row vazio"><span>Saldo anterior</span><span></span><span></span><b class="${finColor(ant)}">${money(ant)}</b></div>
    ${linhas}
    <div class="flux-row flux-head total"><span>Total</span><span>${money(totIn)}</span><span>${money(totOut)}</span><span class="${finColor(acc)}">${money(acc)}</span></div>
  </section><p class="form-note">Saldo acumulado: cada dia soma as entradas e subtrai as saídas do dia anterior. Entradas e saídas incluem o que já foi pago e o que está previsto (recebíveis e cartão em aberto). Toque em um dia para ver os lançamentos.${" "}</p>${aviso}`;
}

// Detalhe de um dia (abre em janela, com o Voltar de sempre).
function fluxoDiaModal(iso) {
  const mov = fluxoDia(iso);
  const ent = finSum(mov.filter((x) => x.t === "in"), (x) => x.v),
    sai = finSum(mov.filter((x) => x.t === "out"), (x) => x.v);
  const li = (x) =>
    `<div class="appointment"><div class="info"><b>${esc(x.nome)}</b><small>${esc(x.desc)} · ${x.real ? "realizado" : "previsto"}</small></div><b class="${x.t === "out" ? "overdue-value" : ""}">${x.t === "out" ? "− " : "+ "}${money(x.v)}</b></div>`;
  modal(
    "Lançamentos de " + fmt(iso),
    `<div class="finance-overview"><div><small>Entradas</small><b>${money(ent)}</b></div><div><small>Saídas</small><b class="overdue-value">${money(sai)}</b></div><div><small>Saldo do dia</small><b class="${finColor(ent - sai)}">${money(ent - sai)}</b></div></div><div class="layout-end">${mov.length ? mov.map(li).join("") : empty("Nada neste dia.")}</div>`,
  );
}

// ---------- pagar despesa de cartão ----------
function expPayForm(id) {
  const e = state.expenses.find((x) => x.id === id);
  if (!e) return;
  modal(
    "Pagar despesa do cartão",
    `<input type="hidden" name="id" value="${id}"><div class="banner">${esc(e.description)} · <b>${money(e.amount)}</b> · fatura vence ${fmt(e.dueDate || e.date)}</div><div class="fields">${field("Data do pagamento", "date", today(), "date", "required")}</div><p class="form-note">O valor entra nas despesas pagas do mês do pagamento.</p>`,
    "exp-pay",
    "Marcar como paga",
  );
}

// ---------- ações e envios ----------
Object.assign(ACTIONS, {
  "fin-view"(b) {
    financeView = ["resumo", "mes", "fluxo"].includes(b.dataset.view) ? b.dataset.view : "resumo";
    render();
  },
  "fin-month"(b) {
    financeMonth = shiftMonth(financeMonth, Number(b.dataset.d) || 0);
    render();
  },
  "fluxo-period"(b) {
    const p = b.dataset.p,
      h = today();
    if (p === "hoje") [fluxoIni, fluxoFim] = [h, h];
    else if (p === "semana") [fluxoIni, fluxoFim] = [h, addDaysIso(h, 6)];
    else [fluxoIni, fluxoFim] = [monthStartOf(h.slice(0, 7)), monthEndOf(h.slice(0, 7))];
    render();
  },
  "fluxo-day": (b) => fluxoDiaModal(b.dataset.date),
  "exp-pay": (b) => expPayForm(b.dataset.id),
});
Object.assign(SUBMITS, {
  async "exp-pay"(v) {
    checkPayDate(v.date);
    if (!v.date) throw Error("Informe a data do pagamento.");
    await commit(
      (d) => {
        const e = d.expenses.find((x) => x.id === v.id);
        if (!e || e.method !== "cartao") throw Error("Despesa não encontrada.");
        if (e.paidDate) throw Error("Esta despesa já foi marcada como paga.");
        e.paidDate = v.date;
      },
      "Despesa do cartão paga",
      v.id,
    );
    closeModal();
    toast("Despesa marcada como paga.");
  },
});
