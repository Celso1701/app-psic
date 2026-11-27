"use strict";
// ===========================================================================
// forms.js — cadastros e lançamentos
// Diálogos de paciente, atendimento, evolução, recebível, pagamento, despesa, consentimento,
// perfil e WhatsApp, e o que acontece ao clicar (ACTIONS) e ao salvar (SUBMITS) cada um.
// ===========================================================================
function patientForm(id) {
  const p = pBy(id) || {};
  modal(
    id ? "Editar paciente" : "Novo paciente",
    `<input type="hidden" name="id" value="${esc(id || "")}"><div class="fields compact">${field("Nome completo *", "name", p.name, "text", 'required maxlength="140"')}${field("Nome social", "social", p.social, "text", 'maxlength="140"')}${field("Nascimento", "birth", p.birth, "date", `max="${today()}"`)}${field("CPF (usado em recibos de reembolso)", "cpf", p.cpf ? fmtDoc(p.cpf) : "", "text", 'inputmode="numeric" maxlength="14"')}${field("WhatsApp / telefone", "phone", p.phone, "tel", 'maxlength="25"')}${field("E-mail", "email", p.email, "email", 'maxlength="150"')}${field("Ocupação", "occupation", p.occupation, "text", 'maxlength="150"')}${select("Grau de risco", "risk", ["Não avaliado", "Baixo", "Moderado", "Alto"], p.risk || "Não avaliado")}${select("Preferência de contato", "contact", ["Não definido", "WhatsApp autorizado", "Telefone", "E-mail"], p.contact || "Não definido")}${field("Responsável legal e vínculo (quando aplicável)", "guardian", p.guardian, "text", 'maxlength="300"')}${field("Contato de emergência / vínculo", "emergency", p.emergency, "text", 'maxlength="300"')}${select("Situação", "status", ["Em acompanhamento", "Em avaliação", "Pausa", "Alta", "Arquivado"], p.status || "Em acompanhamento")}${area("Endereço (se necessário)", "address", p.address, 'maxlength="500" rows="1"')}</div><p class="form-note layout-end">Colete somente as informações necessárias ao atendimento.</p>`,
    "patient",
  );
}
function appointmentForm(id, patientId, date, packageId = "") {
  if (!state.patients.length) {
    toast("Cadastre um paciente primeiro.");
    patientForm();
    return;
  }
  const a = state.appointments.find((a) => a.id === id) || {};
  const pkgPatient = a.patientId || patientId || state.patients.find((p) => p.status !== "Arquivado")?.id || "";
  modal(
    id ? "Atendimento agendado" : "Agendar atendimento",
    `<input type="hidden" name="id" value="${id || ""}"><div class="fields">${patientSelect(a.patientId || patientId)}${select("Modalidade", "mode", ["Presencial", "Online"], a.mode || "Presencial")}${field("Data *", "date", a.date || date || selectedDay, "date", "required")}${field("Horário *", "time", a.time || "09:00", "time", "required")}${field("Duração em minutos", "duration", a.duration || 50, "number", 'required min="10" max="240" step="5"')}${select("Situação", "status", ["Agendado", "Confirmado", "Em atendimento", "Concluído", "Faltou", "Cancelado"], a.status || "Agendado")}<div class="pkg-slot" style="display:contents">${pkgSelect(pkgPatient, a.packageId || packageId)}</div>${
      !id
        ? select(
            "Repetir semanalmente",
            "repeat",
            [
              ["1", "Somente este atendimento"],
              ["2", "2 encontros"],
              ["4", "4 encontros"],
              ["8", "8 encontros"],
            ],
            "1",
          )
        : ""
    }${area("Observação administrativa", "note", a.note, 'maxlength="1500" placeholder="Evite informações clínicas nesta área."')}</div>${id ? `<div class="actions layout-end">${btn("Abrir ficha", "open-patient", `data-id="${a.patientId}"`, "secondary small")}${btn("Registrar evolução", "note", `data-patient="${a.patientId}"`, "secondary small")}${btn(icon("wallet") + "Pagamento", "appt-pay", `data-id="${id}"`, "secondary small")}</div>${chargeOfAppointment(id) ? `<p class="form-note">${balance(chargeOfAppointment(id)) === 0 ? "Pagamento registrado: quitado" : "Pagamento parcial: saldo " + money(balance(chargeOfAppointment(id)))} no Financeiro.</p>` : ""}` : ""}`,
    "appointment",
  );
}
/** Formulário de evolução. `appointmentId` vincula a evolução a uma sessão concluída. */
function noteForm(id, patientId, parent, appointmentId = "") {
  if (!state.patients.length) {
    toast("Cadastre um paciente primeiro.");
    patientForm();
    return;
  }
  const n = state.notes.find((n) => n.id === id) || {};
  if (n.status === "Finalizado") {
    toast("Use um adendo para complementar o registro.");
    return;
  }
  const pn = n.id ? privateOf(n.id) : null;
  modal(
    parent ? "Adicionar adendo" : id ? "Editar evolução" : "Nova evolução",
    `<input type="hidden" name="id" value="${id || ""}"><input type="hidden" name="parentId" value="${parent || n.parentId || ""}"><div class="fields">${patientSelect(n.patientId || patientId)}${field("Data da sessão", "date", n.date || today(), "date", "required")}<div class="full">${field("Tema / título", "theme", n.theme, "text", 'maxlength="150"')}</div><p class="full source-box">${icon("doc")} <b>Registro documental.</b> Escreva só o necessário ao acompanhamento: demanda, procedimentos, evolução e encaminhamentos. O paciente pode ter acesso a este conteúdo.</p>${area("Evolução da sessão (registro documental)", "report", n.report, 'required rows="5" maxlength="30000"')}<div class="full actions">${btn(icon("mic") + "Ditar evolução", "dictate", "", "secondary small")}<span id="dictation-state" class="small muted"></span></div>${area("Procedimentos técnico-científicos adotados", "intervention", n.intervention, 'maxlength="30000"')}${area("Encaminhamentos e próximos passos", "plan", n.plan, 'maxlength="15000"')}<fieldset class="private-box full"><legend>${icon("lock")} Anotação pessoal — só você vê</legend><p class="small muted">Fora do registro documental: impressões, hipóteses, material de supervisão. Não entra nas exportações do paciente. Pode ser editada depois, mesmo com a evolução finalizada.</p><textarea name="personal" rows="4" maxlength="30000" aria-label="Anotação pessoal">${esc(pn?.text || "")}</textarea></fieldset></div><p class="form-note layout-end">Salvo como rascunho. Revise antes de finalizar. O ditado pode processar áudio por serviço do navegador.</p>`,
    "note",
    "Salvar rascunho",
  );
  const form = $("#dialog form");
  form.insertAdjacentHTML(
    "afterbegin",
    `<p class="source-box"><b>Origem:</b> ${esc(n.source || "Registro escrito pelo profissional")}${n.appointmentId ? " · sessão vinculada" : ""}. Identificação: cadastro do paciente. Datas e conteúdo: confira antes de salvar.</p>`,
  );
  if (appointmentId) {
    form.insertAdjacentHTML("afterbegin", `<input type="hidden" name="appointmentId" value="${esc(appointmentId)}">`);
    form.elements.date.value = state.appointments.find((a) => a.id === appointmentId).date;
  }
}
const PAY_METHODS = ["Pix", "Dinheiro", "Cartão", "Transferência", "Outro"];
/** Recebível ligado a um atendimento (criado pelo botão Pagamento da agenda). */
const chargeOfAppointment = (id) => state.charges.find((c) => c.appointmentId === id);
/** Botão Pagamento do atendimento: data e valor; grava no financeiro com o nome do paciente. */
function apptPayForm(id) {
  const a = state.appointments.find((x) => x.id === id);
  if (!a) return;
  const c = chargeOfAppointment(id);
  if (c && balance(c) === 0) {
    toast("Este atendimento já está quitado no Financeiro.");
    return;
  }
  modal(
    "Pagamento do atendimento",
    `<input type="hidden" name="id" value="${id}"><div class="banner">${esc(pName(a.patientId))} · ${fmt(a.date)} às ${esc(a.time)}${c ? ` · Saldo: <b>${money(balance(c))}</b>` : ""}</div><div class="fields">${field("Data do pagamento *", "payDate", today(), "date", `required max="${today()}"`)}${field("Valor (R$) *", "amount", c ? (balance(c) / 100).toFixed(2) : "", "number", `required min="0.01" ${c ? `max="${balance(c) / 100}"` : ""} step="0.01"`)}${select("Forma de pagamento", "method", PAY_METHODS)}</div><p class="form-note layout-end">O pagamento vai para o Financeiro com o nome do paciente e a data informada.</p>`,
    "appt-pay",
    "Registrar pagamento",
  );
}
function chargeForm(patientId) {
  if (!state.patients.length) {
    patientForm();
    return;
  }
  modal(
    "Novo recebível",
    `<div class="fields">${patientSelect(patientId)}${field("Vencimento", "date", today(), "date", "required")}${field("Descrição", "description", "Sessão individual", "text", 'required maxlength="200"')}${field("Valor (R$)", "amount", "", "number", 'required min="0.01" step="0.01"')}${field("Data do pagamento (opcional)", "payDate", "", "date", `max="${today()}"`)}${select("Forma de pagamento", "method", PAY_METHODS)}</div><p class="form-note layout-end">Deixe a data do pagamento em branco se ainda não recebeu: o recebível fica em aberto. Com a data preenchida, o pagamento é registrado e o recebível já fica quitado.</p>`,
    "charge",
  );
}
function paymentForm(id) {
  const c = state.charges.find((c) => c.id === id);
  modal(
    "Registrar pagamento",
    `<input type="hidden" name="id" value="${id}"><div class="banner">${esc(pName(c.patientId))} · Saldo: <b>${money(balance(c))}</b></div><div class="fields">${field("Valor recebido (R$)", "amount", (balance(c) / 100).toFixed(2), "number", `required min="0.01" max="${balance(c) / 100}" step="0.01"`)}${field("Data de recebimento", "date", today(), "date", "required")}${select("Forma de pagamento", "method", ["Pix", "Dinheiro", "Cartão", "Transferência", "Outro"])}</div>`,
    "payment",
  );
}
function consentForm(id) {
  modal(
    "Registrar consentimento",
    `<input name="patientId" type="hidden" value="${id}"><div class="fields">${select("Finalidade", "purpose", ["Atendimento psicológico", "Gravação de áudio local", "Processamento por IA externa", "Comunicação por WhatsApp"])}${field("Data da obtenção", "date", today(), "date", "required")}${area("Como foi obtido / referência do termo", "detail", "", 'required maxlength="3000" placeholder="Descreva a finalidade, os limites e onde está o termo correspondente."')}</div><label class="check layout-end"><input type="checkbox" required><span>Confirmo que o consentimento foi efetivamente obtido. Este registro é feito por mim, profissional.</span></label>`,
    "consent",
  );
}
function overlaps(a, b) {
  if (
    a.date !== b.date ||
    a.id === b.id ||
    ["Cancelado", "Faltou"].includes(a.status) ||
    ["Cancelado", "Faltou"].includes(b.status)
  )
    return false;
  const mins = (t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  return mins(a.time) < mins(b.time) + Number(b.duration) && mins(b.time) < mins(a.time) + Number(a.duration);
}

// ---------------------------------------------------------------------------
// Diálogos menores (antes embutidos no despachante de ações)
// ---------------------------------------------------------------------------
function expenseForm() {
  modal(
    "Despesa",
    // Pagamento: à vista (paga na data) ou cartão de crédito (fica em aberto até a fatura ser paga).
    `<div class="fields">${field("Descrição", "description", "", "text", 'required maxlength="200"')}${select("Categoria", "category", ["Consultório", "Materiais", "Formação", "Serviços", "Outros"])}${select("Pagamento", "method", [["vista", "À vista"], ["cartao", "Cartão de crédito"]])}${field("Data da compra ou do pagamento", "date", today(), "date", "required")}${field("Valor (R$)", "amount", "", "number", 'required min="0.01" step="0.01"')}</div><p class="form-note">No cartão, a despesa fica em aberto até você marcar a fatura como paga. O vencimento é calculado pelo dia cadastrado em Perfil profissional.</p>`,
    "expense",
  );
}
function profileForm() {
  const p = state.profile;
  modal(
    "Perfil profissional",
    `<div class="fields">${field("Nome profissional", "name", p.name, "text", 'required maxlength="140"')}${field(KI().council, "crp", p.crp, "text", 'maxlength="30"')}${field("Cidade", "city", p.city, "text", 'maxlength="100"')}${field("E-mail", "email", p.email, "email", 'maxlength="150"')}${field("Título profissional", "title", p.title || KI().title, "text", 'maxlength="100"')}${field("Nome do consultório", "clinic", p.clinic || "", "text", 'maxlength="140"')}${field("Abordagem / área de atuação", "approach", p.approach || "", "text", 'maxlength="140"')}${field("CPF ou CNPJ (usado em recibos)", "document", p.document ? fmtDoc(p.document) : "", "text", 'inputmode="numeric" maxlength="18"')}${area("Endereço do consultório (usado em recibos)", "address", p.address || "", 'maxlength="300" rows="2"')}${field("Dia de vencimento do cartão de crédito (1 a 31)", "cardDay", p.cardDay || "", "number", 'min="1" max="31" step="1" inputmode="numeric"')}</div>`,
    "profile",
  );
}
function draftsModal() {
  modal(
    "Rascunhos para revisar",
    state.notes
      .filter((n) => n.status === "Rascunho")
      .map(
        (n) =>
          `<div class="setting-row"><div><b>${esc(pName(n.patientId))}</b><p>${fmt(n.date)} · ${esc(n.theme || "Evolução")}</p></div>${btn("Revisar", "note", `data-id="${n.id}"`, "secondary small")}</div>`,
      )
      .join(""),
  );
}
function missingSessionsModal() {
  modal(
    "Sessões sem evolução",
    missingSessions()
      .map(
        (a) =>
          `<div class="setting-row"><div><b>${esc(pName(a.patientId))}</b><p>${fmt(a.date)} · ${a.time}</p></div>${btn("Registrar evolução", "note", `data-patient="${a.patientId}" data-appointment="${a.id}"`)}</div>`,
      )
      .join(""),
  );
}
function whatsappForm(patientId) {
  const p = pBy(patientId);
  if (p.contact !== "WhatsApp autorizado") {
    toast("Registre a preferência de contato como WhatsApp autorizado no cadastro.");
    return;
  }
  const raw = p.phone.replace(/\D/g, "");
  const phone = raw.length === 10 || raw.length === 11 ? "55" + raw : raw;
  if (phone.length < 12 || phone.length > 15) throw Error("Confira o telefone com DDD.");
  modal(
    "Mensagem de WhatsApp",
    `<p class="small">Para: <b>${esc(p.name)}</b> · ${esc(p.phone)}</p><form data-form="whatsapp"><input name="phone" type="hidden" value="${phone}">${area("Revise antes de abrir o WhatsApp", "text", "Olá! Gostaria de confirmar nosso próximo atendimento. Podemos conversar?", 'required maxlength="1500"')}<p class="form-note">Nenhum envio automático. Você confirma a mensagem no WhatsApp.</p><div class="error"></div><div class="dialog-actions"><button type="submit" class="btn">Abrir WhatsApp</button></div></form>`,
  );
}

// ---------------------------------------------------------------------------
// Ações (cliques) de cadastros, agenda, evoluções, consentimentos e financeiro
// ---------------------------------------------------------------------------
Object.assign(ACTIONS, {
  patient: (b) => patientForm(b.dataset.id),
  "open-patient": (b) => {
    closeModal();
    navTo("patients/" + b.dataset.id + "/overview");
  },
  appointment: (b) => appointmentForm(b.dataset.id, b.dataset.patient, b.dataset.date, b.dataset.package),
  note: (b) => noteForm(b.dataset.id, b.dataset.patient, b.dataset.parent, b.dataset.appointment),
  charge: (b) => chargeForm(b.dataset.patient),
  expense: () => expenseForm(),
  payment: (b) => paymentForm(b.dataset.id),
  "appt-pay": (b) => apptPayForm(b.dataset.id),
  consent: (b) => consentForm(b.dataset.patient),
  profile: () => profileForm(),
  drafts: () => draftsModal(),
  "missing-sessions": () => missingSessionsModal(),
  whatsapp: (b) => whatsappForm(b.dataset.patient),
  "revoke-consent": async (b) => {
    if (!confirm("Registrar revogação deste consentimento?")) return;
    await commit(
      (d) => {
        d.patients.find((p) => p.id === b.dataset.patient).consents.find((c) => c.id === b.dataset.id).revoked =
          now();
      },
      "Consentimento revogado",
      b.dataset.patient,
    );
  },
  "finalize-note": async (b) => {
    if (!confirm("Finalizar esta evolução? O texto será preservado; complementos serão feitos por adendo."))
      return;
    await commit(
      (d) => {
        const n = d.notes.find((n) => n.id === b.dataset.id);
        n.status = "Finalizado";
        n.finalizedAt = now();
      },
      "Evolução finalizada",
      b.dataset.id,
    );
    toast("Evolução finalizada.");
  },
});

// ---------------------------------------------------------------------------
// Gravação dos formulários de cadastros, agenda, evoluções, consentimentos e financeiro
// ---------------------------------------------------------------------------
Object.assign(SUBMITS, {
  async patient(v) {
    if (!v.name.trim()) throw Error("Informe o nome.");
    if (v.cpf.trim() && !validCPF(v.cpf)) throw Error("CPF inválido. Confira os números ou deixe em branco.");
    const id = v.id || uid();
    await commit(
      (d) => {
        const p = d.patients.find((p) => p.id === id);
        const values = {
          name: v.name.trim(),
          social: v.social.trim(),
          birth: v.birth,
          phone: v.phone,
          email: v.email,
          occupation: v.occupation,
          risk: v.risk || "Não avaliado",
          cpf: digits(v.cpf),
          status: v.status,
          contact: v.contact,
          guardian: v.guardian,
          emergency: v.emergency,
          address: v.address,
          updatedAt: now(),
        };
        if (p) Object.assign(p, values);
        else
          d.patients.push({
            id,
            ...values,
            createdAt: now(),
            anamnesis: "",
            plan: "",
            medications: "",
            consents: [],
          });
      },
      "Paciente salvo",
      id,
    );
    closeModal();
    navTo("patients/" + id + "/overview");
    toast("Cadastro salvo.");
  },

  /** Anamnese, plano e saúde: texto livre da ficha. */
  async "patient-text"(v) {
    await commit(
      (d) => {
        const p = d.patients.find((p) => p.id === v.patientId);
        p[v.section] = v.text;
        p.updatedAt = now();
      },
      "Registro da ficha atualizado",
      v.patientId,
    );
    toast("Registro salvo.");
  },

  async appointment(v) {
    if (!pBy(v.patientId)) throw Error("Selecione um paciente.");
    const duration = Number(v.duration);
    if (!Number.isInteger(duration) || duration < 10 || duration > 240) throw Error("Duração inválida.");
    const start = Number(v.time.slice(0, 2)) * 60 + Number(v.time.slice(3));
    if (start + duration > 1440) throw Error("O atendimento deve terminar no mesmo dia.");
    const pkg = v.packageId ? pkgBy(v.packageId) : null;
    if (v.packageId && (!pkg || pkg.patientId !== v.patientId)) throw Error("Pacote inválido para este paciente.");
    const list = Array.from({ length: Number(v.repeat || 1) }, (_, i) => {
      const date = new Date(v.date + "T12:00:00");
      date.setDate(date.getDate() + 7 * i);
      return {
        id: v.id || uid(),
        patientId: v.patientId,
        date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
        time: v.time,
        duration,
        mode: v.mode,
        status: v.status,
        note: v.note,
        packageId: v.packageId || "",
      };
    });
    for (const a of list)
      if (state.appointments.some((b) => overlaps(a, b)))
        throw Error("Há conflito de horário em " + fmt(a.date) + ". Escolha outro horário.");
    if (pkg) {
      const already = state.appointments.find((x) => x.id === v.id);
      if (pkg.status !== "Ativo" && already?.packageId !== pkg.id) throw Error("Este pacote está encerrado.");
      const existing = state.appointments.filter((x) => x.packageId === pkg.id && x.id !== v.id && pkgConsumes(pkg, x)).length,
        adding = list.filter((x) => pkgConsumes(pkg, x)).length;
      if (existing + adding > pkg.sessions)
        throw Error(`O pacote "${pkg.name}" tem ${pkg.sessions} sessões e já usa ${existing}. Reduza os encontros ou escolha outro pacote.`);
    }
    await commit(
      (d) => {
        if (v.id) d.appointments = d.appointments.filter((a) => a.id !== v.id);
        d.appointments.push(...list);
      },
      "Agenda atualizada",
      v.patientId,
    );
    closeModal();
    selectedDay = v.date;
    calendarMonth = v.date.slice(0, 7);
    toast("Atendimento(s) salvo(s).");
  },

  async note(v) {
    if (!pBy(v.patientId)) throw Error("Selecione um paciente.");
    if (v.appointmentId) {
      // Evolução vinculada a uma sessão: paciente e data não podem divergir da sessão.
      const a = state.appointments.find((x) => x.id === v.appointmentId);
      if (!a || a.patientId !== v.patientId || a.date !== v.date)
        throw Error("Mantenha o paciente e a data da sessão vinculada.");
    }
    const id = v.id || uid();
    await commit(
      (d) => {
        const n = d.notes.find((n) => n.id === id);
        if (n?.status === "Finalizado") throw Error("Registro finalizado. Use adendo.");
        const values = {
          patientId: v.patientId,
          date: v.date,
          theme: v.theme,
          report: v.report,
          intervention: v.intervention,
          plan: v.plan,
          parentId: v.parentId,
          appointmentId: v.appointmentId || n?.appointmentId || "",
          source: n?.source || "Registro escrito pelo profissional",
          author: (d.profile.name || "Profissional") + (d.profile.crp ? " • " + d.profile.crp : ""),
          status: "Rascunho",
          createdAt: n?.createdAt || now(),
          updatedAt: now(),
        };
        if (n) Object.assign(n, values);
        else d.notes.push({ id, ...values });
        // Anotação pessoal vinculada: gravada à parte, fora do registro documental.
        const text = (v.personal || "").trim(),
          pn = d.privateNotes.find((x) => x.noteId === id);
        if (text) {
          if (pn) Object.assign(pn, { patientId: v.patientId, date: v.date, text: v.personal, updatedAt: now() });
          else
            d.privateNotes.push({
              id: uid(),
              patientId: v.patientId,
              noteId: id,
              date: v.date,
              text: v.personal,
              createdAt: now(),
              updatedAt: now(),
            });
        } else if (pn) d.privateNotes = d.privateNotes.filter((x) => x !== pn);
      },
      "Evolução salva",
      id,
    );
    closeModal();
    navTo("patients/" + v.patientId + "/notes");
    toast("Rascunho salvo.");
  },

  async charge(v) {
    const n = amount(v.amount);
    if (!pBy(v.patientId)) throw Error("Paciente inválido.");
    const payDate = checkPayDate(v.payDate); // vazio = em aberto
    await commit(
      (d) =>
        d.charges.push({
          id: uid(),
          patientId: v.patientId,
          date: v.date,
          description: v.description,
          amount: n,
          // data do pagamento preenchida: grava o pagamento do valor total e o recebível nasce quitado
          payments: payDate ? [{ id: uid(), amount: n, date: payDate, method: v.method || "Pix" }] : [],
        }),
      payDate ? "Recebível criado e quitado" : "Recebível criado",
      v.patientId,
    );
    closeModal();
    toast(payDate ? "Recebível salvo e quitado." : "Recebível salvo.");
  },

  /** Pagamento direto do atendimento: usa o recebível já ligado à sessão ou cria um novo, e quita o valor informado. */
  async "appt-pay"(v) {
    const a = state.appointments.find((x) => x.id === v.id);
    if (!a) throw Error("Atendimento não encontrado.");
    const n = amount(v.amount),
      payDate = checkPayDate(v.payDate);
    if (!payDate) throw Error("Informe a data do pagamento.");
    let who = pName(a.patientId);
    await commit(
      (d) => {
        let c = d.charges.find((x) => x.appointmentId === v.id);
        if (c && balance(c) === 0) throw Error("Este atendimento já está quitado.");
        if (!c) {
          // primeira cobrança do atendimento: vencimento = data do atendimento, valor = o informado
          c = {
            id: uid(),
            patientId: a.patientId,
            appointmentId: a.id,
            date: a.date,
            description: `Atendimento de ${fmt(a.date)} às ${a.time}`,
            amount: n,
            payments: [],
          };
          d.charges.push(c);
        } else if (n > balance(c)) throw Error("Pagamento maior que o saldo atual.");
        c.payments.push({ id: uid(), amount: n, date: payDate, method: v.method || "Pix" });
      },
      "Pagamento do atendimento registrado",
      a.patientId,
    );
    closeModal();
    toast(`Pagamento de ${who} registrado em ${fmt(payDate)}.`);
  },

  async payment(v) {
    const n = amount(v.amount);
    checkPayDate(v.date);
    await commit(
      (d) => {
        const c = d.charges.find((c) => c.id === v.id);
        if (n > balance(c)) throw Error("Pagamento maior que o saldo atual.");
        c.payments.push({ id: uid(), amount: n, date: v.date, method: v.method });
      },
      "Pagamento registrado",
      v.id,
    );
    closeModal();
    toast("Pagamento registrado.");
  },

  async expense(v) {
    const n = amount(v.amount);
    // Cartão de crédito: guarda o vencimento da fatura e deixa a despesa em aberto (paidDate vazio).
    let extra = { method: "vista" };
    if (v.method === "cartao") {
      const cd = Number(state.profile.cardDay);
      if (!(cd >= 1 && cd <= 31))
        throw Error("Cadastre o dia de vencimento do cartão em Perfil profissional antes de lançar no cartão.");
      extra = { method: "cartao", dueDate: cardDueDate(v.date, cd), paidDate: "" };
    }
    await commit(
      (d) =>
        d.expenses.push({
          id: uid(),
          date: v.date,
          description: v.description,
          category: v.category,
          amount: n,
          ...extra,
        }),
      "Despesa registrada",
    );
    closeModal();
    toast(v.method === "cartao" ? "Despesa lançada no cartão (em aberto)." : "Despesa salva.");
  },

  async consent(v) {
    await commit(
      (d) =>
        d.patients
          .find((p) => p.id === v.patientId)
          .consents.push({
            id: uid(),
            purpose: v.purpose,
            date: v.date,
            detail: v.detail,
            createdAt: now(),
          }),
      "Consentimento registrado",
      v.patientId,
    );
    closeModal();
    toast("Consentimento registrado.");
  },

  async profile(v) {
    if (v.document.trim() && !validDoc(v.document)) throw Error("CPF ou CNPJ inválido. Confira os números.");
    if (v.cardDay && !(Number.isInteger(Number(v.cardDay)) && v.cardDay >= 1 && v.cardDay <= 31))
      throw Error("O dia de vencimento do cartão deve ser um número de 1 a 31.");
    await commit((d) => {
      d.profile = {
        ...d.profile,
        name: v.name,
        crp: v.crp,
        city: v.city,
        email: v.email,
        title: v.title,
        clinic: v.clinic,
        approach: v.approach,
        document: digits(v.document),
        address: v.address,
        cardDay: v.cardDay ? Number(v.cardDay) : 0, // 0 = não cadastrado
      };
    }, "Perfil atualizado");
    closeModal();
    toast("Perfil salvo.");
  },

  /** Abre o WhatsApp com a mensagem já escrita; o envio é confirmado pela pessoa no aplicativo. */
  whatsapp(v) {
    window.open("https://wa.me/" + v.phone + "?text=" + encodeURIComponent(v.text), "_blank", "noopener,noreferrer");
    closeModal();
  },
});
