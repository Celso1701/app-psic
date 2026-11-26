"use strict";
// ===========================================================================
// psiquiatria.js — módulo do espaço de Psiquiatria
// Medicações em uso (registro, NÃO é receita), alergias, exames, escalas PHQ-9 e GAD-7,
// regra de retorno em dias, parâmetros do espaço (liga/desliga módulos) e aviso do prazo
// de guarda. Tudo fica no mesmo cofre criptografado; nada sai do aparelho.
// As escalas apoiam a organização do atendimento: não fazem diagnóstico.
// ===========================================================================
const ANSWERS = ["Nenhuma vez", "Vários dias", "Mais da metade dos dias", "Quase todos os dias"];
const SCALES = {
  "PHQ-9": {
    title: "PHQ-9 — humor",
    intro: "Nas últimas 2 semanas, com que frequência você foi incomodado(a) por cada problema abaixo?",
    items: [
      "Pouco interesse ou pouco prazer em fazer as coisas",
      "Se sentir para baixo, deprimido(a) ou sem perspectiva",
      "Dificuldade para pegar no sono, permanecer dormindo ou dormir mais do que de costume",
      "Se sentir cansado(a) ou com pouca energia",
      "Falta de apetite ou comer demais",
      "Se sentir mal consigo mesmo(a), ou achar que é um fracasso ou que decepcionou a família ou a si mesmo(a)",
      "Dificuldade para se concentrar nas coisas, como ler ou assistir televisão",
      "Lentidão para se movimentar ou falar, ou o oposto: agitação ou inquietação acima do habitual",
      "Pensar em se ferir de alguma maneira ou que seria melhor estar morto(a)",
    ],
    bands: [[4, "Mínima"], [9, "Leve"], [14, "Moderada"], [19, "Moderadamente grave"], [27, "Grave"]],
  },
  "GAD-7": {
    title: "GAD-7 — ansiedade",
    intro: "Nas últimas 2 semanas, com que frequência você foi incomodado(a) por cada problema abaixo?",
    items: [
      "Sentir-se nervoso(a), ansioso(a) ou muito tenso(a)",
      "Não ser capaz de impedir ou de controlar as preocupações",
      "Preocupar-se muito com diversas coisas",
      "Dificuldade para relaxar",
      "Ficar tão agitado(a) que se torna difícil permanecer sentado(a)",
      "Ficar facilmente aborrecido(a) ou irritado(a)",
      "Sentir medo como se algo horrível fosse acontecer",
    ],
    bands: [[4, "Mínima"], [9, "Leve"], [14, "Moderada"], [21, "Grave"]],
  },
};

/** Pontuação e faixa. Devolve null se as respostas não forem válidas. */
function scoreScale(scale, answers) {
  const def = SCALES[scale];
  if (!def || !Array.isArray(answers) || answers.length !== def.items.length) return null;
  if (!answers.every((a) => Number.isInteger(a) && a >= 0 && a <= 3)) return null;
  const total = answers.reduce((s, a) => s + a, 0);
  return { total, band: def.bands.find(([max]) => total <= max)[1] };
}

const MED_STATUS = ["Em uso", "Suspenso", "Encerrado"];
const medsOf = (id) => state.medications.filter((m) => m.patientId === id);
const byNewest = (a, b) => (b.date || b.startDate || b.createdAt).localeCompare(a.date || a.startDate || a.createdAt);

// ---- Retorno em dias ----------------------------------------------------------
const returnDaysFor = (p) => (Number.isInteger(p.returnDays) ? p.returnDays : state.profile.returnDays);
const addDays = (iso, n) => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Data prevista de retorno: último atendimento concluído + dias. "" se não houver. */
function returnDue(p) {
  const done = state.appointments.filter((a) => a.patientId === p.id && a.status === "Concluído").map((a) => a.date).sort();
  return done.length ? addDays(done[done.length - 1], returnDaysFor(p)) : "";
}
/** Pacientes ativos cujo retorno vence em até `ahead` dias e que não têm consulta futura agendada. */
function returnsDue(ahead = 7) {
  const limit = addDays(today(), ahead);
  return state.patients
    .filter((p) => ["Em acompanhamento", "Em avaliação"].includes(p.status))
    .map((p) => ({ p, due: returnDue(p) }))
    .filter(({ p, due }) => due && due <= limit && !state.appointments.some((a) => a.patientId === p.id && a.status === "Agendado" && a.date >= today()))
    .sort((a, b) => a.due.localeCompare(b.due));
}

// ---- Abas do paciente -----------------------------------------------------------
function psiqTabs() {
  return [
    modOn("medications") && ["meds", "Medicações"],
    modOn("allergies") && ["allergies", "Alergias"],
    modOn("exams") && ["exams", "Exames"],
    modOn("scales") && ["scales", "Escalas"],
  ].filter(Boolean);
}
const delBtn = (kind, id, pid) => btn("Excluir", "psiq-del", `data-kind="${kind}" data-id="${esc(id)}" data-patient="${esc(pid)}"`, "secondary small");

function psiqTab(id, tab) {
  const p = pBy(id);
  if (tab === "meds") {
    const list = medsOf(id).sort(byNewest);
    return `<div class="section-head"><h2>Medicações em uso e histórico</h2>${btn(icon("plus") + "Registrar medicação", "psiq-med", `data-patient="${id}"`)}</div><p class="form-note">Este registro documenta o que o paciente usa ou usou. Não é receita e não substitui o receituário.</p>${
      list.length ? list.map((m) => `<article class="card layout-end"><header class="section-head"><div><b>${esc(m.name)} · ${esc(m.dose)}</b><div class="small muted">${esc(m.schedule || "Posologia não informada")}</div></div><span class="chip ${m.status === "Em uso" ? "" : "gray"}">${esc(m.status)}</span></header><p class="small">${fmt(m.startDate)}${m.endDate ? " → " + fmt(m.endDate) : " → em curso"}${m.reason ? " · " + esc(m.reason) : ""}</p>${m.note ? `<p class="small muted">${esc(m.note)}</p>` : ""}<div class="actions">${btn("Editar", "psiq-med", `data-patient="${id}" data-id="${esc(m.id)}"`, "secondary small")}${delBtn("medications", m.id, id)}</div></article>`).join("") : empty("Nenhuma medicação registrada.", "Registre início, dose e motivo.", "doc")
    }`;
  }
  if (tab === "allergies") {
    const list = state.allergies.filter((x) => x.patientId === id).sort(byNewest);
    return `<div class="section-head"><h2>Alergias e reações</h2>${btn(icon("plus") + "Registrar alergia", "psiq-allergy", `data-patient="${id}"`)}</div>${
      list.length ? list.map((x) => `<article class="card layout-end"><b>${esc(x.substance)}</b><p class="small">${esc(x.reaction || "Reação não informada")}${x.date ? " · " + fmt(x.date) : ""}</p>${x.note ? `<p class="small muted">${esc(x.note)}</p>` : ""}<div class="actions">${delBtn("allergies", x.id, id)}</div></article>`).join("") : empty("Nenhuma alergia registrada.", "Registre o que o paciente informar.", "doc")
    }`;
  }
  if (tab === "exams") {
    const list = state.exams.filter((x) => x.patientId === id).sort(byNewest);
    return `<div class="section-head"><h2>Exames</h2>${btn(icon("plus") + "Registrar exame", "psiq-exam", `data-patient="${id}"`)}</div><p class="form-note">Resumo do resultado. O laudo original pode ser anexado na aba Arquivos.</p>${
      list.length ? list.map((x) => `<article class="card layout-end"><b>${esc(x.name)}</b> <span class="small muted">${fmt(x.date)}</span><p class="small">${esc(x.result || "Sem resumo")}</p>${x.note ? `<p class="small muted">${esc(x.note)}</p>` : ""}<div class="actions">${delBtn("exams", x.id, id)}</div></article>`).join("") : empty("Nenhum exame registrado.", "", "doc")
    }`;
  }
  if (tab === "scales") {
    const list = state.scales.filter((x) => x.patientId === id).sort(byNewest);
    return `<div class="section-head"><h2>Escalas PHQ-9 e GAD-7</h2><div class="actions">${btn(icon("plus") + "PHQ-9", "psiq-scale", `data-patient="${id}" data-scale="PHQ-9"`)}${btn(icon("plus") + "GAD-7", "psiq-scale", `data-patient="${id}" data-scale="GAD-7"`, "secondary")}</div></div><p class="form-note">A pontuação organiza o acompanhamento. Não é diagnóstico.</p>${
      list.length ? list.map((x) => `<article class="card layout-end"><header class="section-head"><div><b>${esc(x.scale)} · ${x.total} ponto(s)</b><div class="small muted">${fmt(x.date)}</div></div><span class="chip ${x.total >= 10 ? "" : "gray"}">${esc(x.band)}</span></header>${x.scale === "PHQ-9" && x.answers[8] > 0 ? '<p class="small"><b>Atenção:</b> o item 9 (pensamentos de se ferir) foi marcado. Avalie o paciente.</p>' : ""}${x.note ? `<p class="small muted">${esc(x.note)}</p>` : ""}<div class="actions">${delBtn("scales", x.id, id)}</div></article>`).join("") : empty("Nenhuma escala aplicada.", "Aplique uma escala na consulta.", "doc")
    }`;
  }
  return "";
}

/** Bloco da visão geral do paciente: retorno previsto e alergias. */
function psiqOverview(p) {
  const due = modOn("returns") ? returnDue(p) : "",
    als = modOn("allergies") ? state.allergies.filter((x) => x.patientId === p.id) : [],
    meds = modOn("medications") ? medsOf(p.id).filter((m) => m.status === "Em uso") : [];
  return `<div class="card"><h2>Resumo clínico</h2><div class="detail-list">${modOn("returns") ? detail("Retorno previsto", due ? fmt(due) + ` (a cada ${returnDaysFor(p)} dias)` : "Sem atendimento concluído") : ""}${modOn("medications") ? detail("Medicações em uso", meds.length ? meds.map((m) => m.name + " " + m.dose).join("; ") : "Nenhuma registrada") : ""}${modOn("allergies") ? detail("Alergias", als.length ? als.map((a) => a.substance).join("; ") : "Nenhuma registrada") : ""}</div>${modOn("returns") ? `<div class="actions" style="margin-top:12px">${btn("Retorno deste paciente", "psiq-return", `data-patient="${p.id}"`, "secondary small")}</div>` : ""}</div>`;
}

/** Painel da tela inicial: retornos a vencer. */
function psiqHomePanel() {
  if (!isPsiq() || !modOn("returns")) return "";
  const list = returnsDue();
  return `<section class="priority-panel" aria-label="Retornos"><div class="eyebrow">Retorno em dias</div>${
    list.length ? list.slice(0, 6).map(({ p, due }) => `<button data-nav="patients/${p.id}/overview">${icon("calendar")}<span><b>${esc(p.social || p.name)}</b><small>${due < today() ? "Retorno atrasado desde " : "Retorno previsto para "}${fmt(due)}</small></span>${icon("arrow")}</button>`).join("") : "<p>Nenhum retorno vencendo nos próximos 7 dias.</p>"
  }</section>`;
}

// ---- Formulários ------------------------------------------------------------------
function medForm(patientId, id) {
  const m = state.medications.find((x) => x.id === id) || {};
  modal(
    id ? "Editar medicação" : "Registrar medicação",
    `<input type="hidden" name="id" value="${esc(id || "")}"><input type="hidden" name="patientId" value="${esc(patientId)}"><div class="fields">${field("Medicamento", "name", m.name, "text", 'required maxlength="120"')}${field("Dose", "dose", m.dose, "text", 'required maxlength="60"')}${field("Posologia", "schedule", m.schedule, "text", 'maxlength="160"')}${field("Motivo", "reason", m.reason, "text", 'maxlength="160"')}${field("Início", "startDate", m.startDate || today(), "date", "required")}${field("Término (se houver)", "endDate", m.endDate, "date")}${select("Situação", "status", MED_STATUS, m.status || "Em uso")}${area("Observação", "note", m.note, 'rows="3" maxlength="1000"')}</div><p class="form-note">Registro do uso informado ou observado. Não é prescrição.</p>`,
    "psiq-med",
    "Salvar",
  );
}
function allergyForm(patientId) {
  modal(
    "Registrar alergia",
    `<input type="hidden" name="patientId" value="${esc(patientId)}"><div class="fields">${field("Substância", "substance", "", "text", 'required maxlength="120"')}${field("Reação", "reaction", "", "text", 'maxlength="200"')}${field("Data aproximada", "date", "", "date")}${area("Observação", "note", "", 'rows="3" maxlength="1000"')}</div>`,
    "psiq-allergy",
    "Salvar",
  );
}
function examForm(patientId) {
  modal(
    "Registrar exame",
    `<input type="hidden" name="patientId" value="${esc(patientId)}"><div class="fields">${field("Exame", "name", "", "text", 'required maxlength="120"')}${field("Data", "date", today(), "date", "required")}${area("Resumo do resultado", "result", "", 'rows="3" maxlength="2000"')}${area("Observação", "note", "", 'rows="2" maxlength="1000"')}</div>`,
    "psiq-exam",
    "Salvar",
  );
}
function scaleForm(patientId, scale) {
  const def = SCALES[scale];
  if (!def) return;
  modal(
    def.title,
    `<input type="hidden" name="patientId" value="${esc(patientId)}"><input type="hidden" name="scale" value="${scale}"><p class="muted small">${def.intro}</p><div class="fields">${field("Data", "date", today(), "date", "required")}</div>${def.items.map((t, i) => `<fieldset class="scale-item"><legend>${i + 1}. ${esc(t)}</legend>${ANSWERS.map((a, n) => `<label class="check"><input type="radio" name="q${i}" value="${n}" ${n === 0 ? "checked" : ""}><span>${n} — ${a}</span></label>`).join("")}</fieldset>`).join("")}<div class="fields">${area("Observação", "note", "", 'rows="2" maxlength="1000"')}</div>`,
    "psiq-scale",
    "Salvar escala",
  );
}
function paramsForm() {
  const p = state.profile,
    K = KI();
  modal(
    "Parâmetros do espaço",
    `${isPsiq() ? `<p class="muted small">Ligue só o que você usa. Desligar um módulo apenas o esconde; os registros continuam guardados.</p>` : ""}<div class="fields">${isPsiq() ? Object.entries(MODULES).map(([k, t]) => `<label class="check full"><input type="checkbox" name="mod_${k}" ${p.modules?.[k] === false ? "" : "checked"}><span>${t}</span></label>`).join("") + field("Retorno padrão (dias)", "returnDays", p.returnDays, "number", 'required min="1" max="730"') : ""}${field("Prazo de guarda (anos)", "retentionYears", p.retentionYears, "number", 'required min="1" max="100"')}</div><p class="form-note">${esc(K.retentionNote)} É um aviso, não um parecer jurídico: confirme o prazo com o ${K.council}. O app não apaga registros sozinho.</p>`,
    "psiq-params",
    "Salvar parâmetros",
  );
}
function returnForm(patientId) {
  const p = pBy(patientId);
  modal(
    "Retorno deste paciente",
    `<input type="hidden" name="patientId" value="${esc(patientId)}"><div class="fields">${field("Dias até o retorno (vazio = padrão do espaço)", "returnDays", Number.isInteger(p.returnDays) ? p.returnDays : "", "number", `min="1" max="730" placeholder="${state.profile.returnDays}"`)}</div>`,
    "psiq-return",
    "Salvar",
  );
}

// ---- Registro ----------------------------------------------------------------------
const need = (v, label) => {
  if (!String(v || "").trim()) throw Error(`Preencha: ${label}.`);
  return String(v).trim();
};
const okDate = (x, label, optional = false) => {
  if (optional && !x) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x || "") || isNaN(new Date(x + "T12:00:00"))) throw Error(`Data inválida: ${label}.`);
  return x;
};

Object.assign(ACTIONS, {
  "psiq-med": (b) => medForm(b.dataset.patient, b.dataset.id),
  "psiq-allergy": (b) => allergyForm(b.dataset.patient),
  "psiq-exam": (b) => examForm(b.dataset.patient),
  "psiq-scale": (b) => scaleForm(b.dataset.patient, b.dataset.scale),
  "psiq-params": () => paramsForm(),
  "psiq-return": (b) => returnForm(b.dataset.patient),
  async "psiq-del"(b) {
    const col = b.dataset.kind;
    if (!["medications", "allergies", "exams", "scales"].includes(col)) return;
    if (!confirm("Excluir este registro? Ele poderá continuar em backups já exportados e o prazo de guarda pode se aplicar.")) return;
    await commit((d) => { d[col] = d[col].filter((x) => x.id !== b.dataset.id); }, "Registro clínico excluído", col);
    toast("Registro excluído.");
  },
});

Object.assign(SUBMITS, {
  async "psiq-med"(v) {
    if (!pBy(v.patientId)) throw Error("Paciente não encontrado.");
    const m = {
      id: v.id || uid(),
      patientId: v.patientId,
      name: need(v.name, "medicamento"),
      dose: need(v.dose, "dose"),
      schedule: (v.schedule || "").trim(),
      reason: (v.reason || "").trim(),
      startDate: okDate(v.startDate, "início"),
      endDate: okDate(v.endDate, "término", true),
      status: MED_STATUS.includes(v.status) ? v.status : "Em uso",
      note: (v.note || "").trim(),
    };
    if (m.endDate && m.endDate < m.startDate) throw Error("O término não pode ser antes do início.");
    await commit((d) => {
      const i = d.medications.findIndex((x) => x.id === m.id);
      if (i >= 0) d.medications[i] = { ...d.medications[i], ...m };
      else d.medications.push({ ...m, createdAt: now() });
    }, v.id ? "Medicação alterada" : "Medicação registrada", m.id);
    closeModal();
  },
  async "psiq-allergy"(v) {
    if (!pBy(v.patientId)) throw Error("Paciente não encontrado.");
    const a = { id: uid(), patientId: v.patientId, substance: need(v.substance, "substância"), reaction: (v.reaction || "").trim(), date: okDate(v.date, "data", true), note: (v.note || "").trim(), createdAt: now() };
    await commit((d) => d.allergies.push(a), "Alergia registrada", a.id);
    closeModal();
  },
  async "psiq-exam"(v) {
    if (!pBy(v.patientId)) throw Error("Paciente não encontrado.");
    const x = { id: uid(), patientId: v.patientId, name: need(v.name, "exame"), date: okDate(v.date, "data"), result: (v.result || "").trim(), note: (v.note || "").trim(), createdAt: now() };
    await commit((d) => d.exams.push(x), "Exame registrado", x.id);
    closeModal();
  },
  async "psiq-scale"(v) {
    if (!pBy(v.patientId)) throw Error("Paciente não encontrado.");
    const def = SCALES[v.scale];
    if (!def) throw Error("Escala desconhecida.");
    const answers = def.items.map((_, i) => Number(v["q" + i])),
      r = scoreScale(v.scale, answers);
    if (!r) throw Error("Responda todos os itens.");
    const x = { id: uid(), patientId: v.patientId, scale: v.scale, date: okDate(v.date, "data"), answers, total: r.total, band: r.band, note: (v.note || "").trim(), createdAt: now() };
    await commit((d) => d.scales.push(x), "Escala aplicada", x.id);
    closeModal();
    toast(`${v.scale}: ${r.total} ponto(s) · ${r.band}.${v.scale === "PHQ-9" && answers[8] > 0 ? " Item 9 marcado: avalie o paciente." : ""}`);
  },
  async "psiq-params"(v) {
    const ps = isPsiq(),
      rd = ps ? Number(v.returnDays) : state.profile.returnDays,
      ry = Number(v.retentionYears);
    if (!Number.isInteger(rd) || rd < 1 || rd > 730) throw Error("Retorno: informe de 1 a 730 dias.");
    if (!Number.isInteger(ry) || ry < 1 || ry > 100) throw Error("Prazo de guarda: informe de 1 a 100 anos.");
    await commit((d) => {
      if (ps) d.profile.modules = Object.fromEntries(Object.keys(MODULES).map((k) => [k, v["mod_" + k] === "on"]));
      d.profile.returnDays = rd;
      d.profile.retentionYears = ry;
    }, "Parâmetros alterados", "profile");
    closeModal();
    toast("Parâmetros salvos.");
  },
  async "psiq-return"(v) {
    if (!pBy(v.patientId)) throw Error("Paciente não encontrado.");
    const raw = String(v.returnDays || "").trim(),
      n = raw === "" ? null : Number(raw);
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 730)) throw Error("Informe de 1 a 730 dias.");
    await commit((d) => {
      const p = d.patients.find((x) => x.id === v.patientId);
      if (n === null) delete p.returnDays;
      else p.returnDays = n;
    }, "Retorno alterado", v.patientId);
    closeModal();
  },
});
