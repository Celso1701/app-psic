"use strict";
// ===========================================================================
// guideddocs.js — documentos guiados: termo de consentimento, contrato terapêutico e
// recibo para reembolso. Cada um tem um formulário de perguntas; o texto é gerado a partir
// das respostas (`fields`), do cadastro e dos pagamentos, e passa pelo mesmo fluxo dos demais
// documentos (rascunho → emitir → entregar). Ao emitir, o texto é gerado de novo, para refletir
// o cadastro e o perfil vigentes. Os modelos são um apoio editável, não um parecer jurídico:
// revise com o seu CRP antes do uso.
// ===========================================================================
const GUIDED = {
  "Termo de consentimento": { key: "tcle", purpose: "Consentimento para atendimento psicológico" },
  "Contrato terapêutico": { key: "contract", purpose: "Combinados do atendimento psicológico" },
  "Recibo para reembolso": { key: "receipt", purpose: "Comprovação de pagamento e reembolso" },
  "Atestado ou declaração médica": { key: "atestado", purpose: "Atestado ou declaração médica" },
};
const ATESTADO_KINDS = ["Atestado de comparecimento", "Declaração de acompanhamento", "Atestado de afastamento"];

// ---- CPF / CNPJ ------------------------------------------------------------
const digits = (s) => String(s || "").replace(/\D/g, "");
function validCPF(s) {
  const c = digits(s);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let sum = 0;
    for (let i = 0; i < t; i++) sum += Number(c[i]) * (t + 1 - i);
    if (((sum * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
}
function validCNPJ(s) {
  const c = digits(s);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = (len) => {
    let sum = 0,
      pos = len - 7;
    for (let i = len; i >= 1; i--) {
      sum += Number(c[len - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    return sum % 11 < 2 ? 0 : 11 - (sum % 11);
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}
const validDoc = (s) => validCPF(s) || validCNPJ(s);
function fmtDoc(s) {
  const c = digits(s);
  if (c.length === 11) return c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (c.length === 14) return c.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return s || "";
}

// ---- Valor por extenso -----------------------------------------------------
const EXT_U = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const EXT_D = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const EXT_C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function ext999(n) {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100),
    r = n % 100,
    out = [];
  if (c) out.push(EXT_C[c]);
  if (r) out.push(r < 20 ? EXT_U[r] : EXT_D[Math.floor(r / 10)] + (r % 10 ? " e " + EXT_U[r % 10] : ""));
  return out.join(" e ");
}
function extInt(n) {
  if (n === 0) return "zero";
  const m = Math.floor(n / 1e6),
    t = Math.floor((n % 1e6) / 1e3),
    r = n % 1000,
    parts = [];
  if (m) parts.push([m === 1 ? "um milhão" : ext999(m) + " milhões", m]);
  if (t) parts.push([t === 1 ? "mil" : ext999(t) + " mil", t]);
  if (r) parts.push([ext999(r), r]);
  let out = parts[0][0];
  for (let i = 1; i < parts.length; i++) {
    const v = parts[i][1];
    out += (i === parts.length - 1 && (v < 100 || v % 100 === 0) ? " e " : " ") + parts[i][0];
  }
  return out;
}
/** Valor em centavos por extenso: 150 → "um real e cinquenta centavos". */
function extenso(cents) {
  const reais = Math.floor(cents / 100),
    c = cents % 100,
    out = [];
  if (reais || !c) out.push(extInt(reais) + (reais >= 1e6 && reais % 1e6 === 0 ? " de reais" : reais === 1 ? " real" : " reais"));
  if (c) out.push(extInt(c) + (c === 1 ? " centavo" : " centavos"));
  return out.join(" e ");
}

// ---- Geração dos textos ------------------------------------------------------
const nl = (...x) => x.filter(Boolean).join("\n");
const clauses = (list) => list.map(([t, b], i) => `${i + 1}. ${t}. ${b}`).join("\n\n");
const proLine = (pr) =>
  `${pr.name}, ${SPACE_KINDS[pr.kind || "psicologia"].council} ${pr.crp || "(não informado)"}`;

function tcleText(f, { patient: p, profile: pr }) {
  const psq = pr.kind === "psiquiatria",
    atend = psq ? "psiquiátrico" : "psicológico";
  const list = [
    ["Natureza do atendimento", `O atendimento ${atend} (${f.modality.toLowerCase()}) ${psq ? "é um processo de avaliação e de acompanhamento médico fundamentado em conhecimento técnico-científico da Psiquiatria" : "é um processo de escuta e de intervenção fundamentado em conhecimento técnico-científico da Psicologia"}. Não há garantia de resultados específicos nem de prazo determinado; os objetivos e o andamento serão conversados ao longo do processo.`],
    ["Voluntariedade", "A participação é voluntária. O consentimento pode ser retirado a qualquer momento, sem prejuízo ao cuidado e ao encerramento adequado do processo."],
    ["Sigilo", `As informações trazidas nos atendimentos são sigilosas, conforme o ${psq ? "Código de Ética Médica" : "Código de Ética Profissional do Psicólogo"}. O sigilo só pode ser rompido nas situações previstas em lei e no Código de Ética, como risco grave à vida ou à integridade do paciente ou de terceiros, ou determinação legal, e apenas no limite do estritamente necessário."`],
    ["Registro documental", "O profissional mantém registro documental do atendimento, com as informações necessárias ao acompanhamento, guardado em ambiente protegido pelo prazo previsto nas normas profissionais. O paciente pode solicitar acesso a esse registro, na forma das normas aplicáveis."],
    ["Dados pessoais", "Os dados pessoais e de saúde são tratados apenas para a prestação do serviço e para o cumprimento de obrigações profissionais e legais. Ficam armazenados no aparelho do profissional, com proteção por senha e criptografia. O paciente pode pedir informações sobre o tratamento de seus dados."],
  ];
  if (psq)
    list.push(["Medicações", "As medicações em uso são registradas no prontuário a partir do que o paciente informa e do que o médico observa. Qualquer prescrição é feita apenas pelo médico, em receituário próprio, e não por mensagem. O paciente deve informar alergias, outras medicações e qualquer efeito inesperado."]);
  if (f.modality !== "Presencial")
    list.push(["Atendimento online", "As sessões online ocorrem por plataforma de vídeo combinada entre as partes. O paciente se compromete a usar um local reservado, com privacidade e conexão adequada. Falhas técnicas podem ocorrer; nesse caso, será combinada a retomada ou a remarcação. Gravações não são feitas sem consentimento específico."]);
  if (f.audio)
    list.push(["Gravação de áudio", "A gravação de áudio das sessões só ocorre com o consentimento específico e prévio do paciente, para a finalidade combinada. O arquivo fica armazenado no aparelho do profissional, protegido, e pode ser excluído mediante solicitação, respeitadas as obrigações de guarda."]);
  if (f.whats)
    list.push(["Mensagens", "O contato por aplicativo de mensagens será usado apenas para assuntos administrativos, como confirmação, remarcação e envio de documentos. Conteúdo clínico e situações de urgência não devem ser tratados por mensagem."]);
  if (f.ai)
    list.push(["Ferramentas de inteligência artificial", "O profissional poderá usar ferramenta de inteligência artificial instalada no próprio aparelho para organizar textos de registro, sempre com revisão e responsabilidade profissional. Dados identificáveis não são enviados a serviços externos sem consentimento específico."]);
  list.push(["Urgências", `Em situação de urgência ou de risco, procure o serviço de emergência (SAMU, 192) ou uma unidade de pronto atendimento. O CVV (188) atende gratuitamente, 24 horas.${f.emergency ? " " + f.emergency : ""}`]);
  if (f.extra) list.push(["Disposição adicional", f.extra]);
  return nl(
    `TERMO DE CONSENTIMENTO LIVRE E ESCLARECIDO PARA ATENDIMENTO ${atend.toUpperCase()}`,
    "",
    `Paciente: ${p.name}${p.cpf ? " · CPF " + fmtDoc(p.cpf) : ""}`,
    f.guardian ? `Responsável legal e vínculo: ${f.guardian}` : "",
    `Profissional: ${proLine(pr)}`,
    "",
    clauses(list),
    "",
    "Declaro que li este termo (ou o li com o profissional), tive a oportunidade de esclarecer minhas dúvidas e consinto com o atendimento nas condições descritas.",
    f.guardian ? "Sendo o paciente menor de idade ou representado, o consentimento é dado pelo responsável legal, com a anuência do paciente na medida de sua compreensão." : "",
  );
}

function contractText(f, { patient: p, profile: pr, packages }) {
  const pk = f.packageId && (packages || []).find((k) => k.id === f.packageId),
    list = [
      ["Objeto", `O profissional prestará atendimento psicológico individual ao paciente, na modalidade ${f.modality.toLowerCase()}.`],
      ["Frequência e horário", `Os encontros serão ${f.frequency.toLowerCase()}${f.schedule ? ", " + f.schedule : ""}, com duração de ${f.duration} minutos por sessão. Mudanças de horário serão combinadas previamente.`],
      ["Valor e pagamento", pk ? `Pacote “${pk.name}”: ${pk.sessions} sessão(ões) pelo valor total de ${money(pk.amount)}. Pagamento por ${f.payMethod.toLowerCase()}, ${f.payTerm.toLowerCase()}.` : `O valor de cada sessão é ${money(f.value)}. O pagamento será feito por ${f.payMethod.toLowerCase()}, ${f.payTerm.toLowerCase()}.`],
      ["Faltas e desmarcações", `Desmarcações devem ser comunicadas com antecedência mínima de ${f.cancelHours} horas. ${f.cancelCharge === "sim" ? "Sessões não desmarcadas nesse prazo e faltas serão cobradas normalmente." : "Sessões não desmarcadas nesse prazo e faltas não serão cobradas; a reposição depende da disponibilidade de horário."} Se o profissional precisar desmarcar, a sessão será reposta sem custo.`],
      ["Recesso e ausências", f.recess || "Ausências do profissional ou do paciente serão avisadas com antecedência, sempre que possível."],
      ["Reajuste", `O valor poderá ser reajustado ${f.adjust.toLowerCase()}, com aviso prévio mínimo de 30 dias.`],
      ["Comunicação", `A comunicação administrativa será feita por ${f.channels || "canal combinado entre as partes"}. Esses canais não devem ser usados para conteúdo clínico nem para situações de urgência.`],
      ["Sigilo e registro", "Valem o sigilo, o registro documental e as demais condições do Termo de Consentimento Livre e Esclarecido, firmado separadamente."],
      ["Encerramento", "O atendimento pode ser encerrado por qualquer das partes, mediante comunicação prévia. Recomenda-se uma sessão de encerramento para a conclusão do processo."],
      ["Vigência", `Este contrato vale a partir de ${fmt(f.start)}, por prazo indeterminado, e pode ser revisado a qualquer momento por acordo entre as partes.`],
    ];
  return nl(
    "CONTRATO TERAPÊUTICO",
    "",
    `Paciente: ${p.name}${p.cpf ? " · CPF " + fmtDoc(p.cpf) : ""}`,
    `Profissional: ${proLine(pr)}`,
    "",
    clauses(list),
    "",
    "As partes declaram ter lido e concordado com as condições acima.",
  );
}

function receiptText(f, { patient: p, profile: pr, charges }) {
  const pays = (charges || []).flatMap((c) => c.payments.filter((x) => (f.paymentIds || []).includes(x.id)).map((x) => ({ ...x, description: c.description }))).sort((a, b) => a.date.localeCompare(b.date)),
    total = pays.reduce((s, x) => s + x.amount, 0);
  return nl(
    `RECIBO Nº ${f.number}`,
    `Valor: ${money(total)} (${extenso(total)})`,
    "",
    `Recebi de ${f.payerName}, CPF ${fmtDoc(f.payerCpf)}, a importância de ${money(total)} (${extenso(total)}), referente a ${f.service}, prestados a ${dName(p)}${p.cpf ? ", CPF " + fmtDoc(p.cpf) : ""}, nas seguintes datas: ${f.sessions}.`,
    "",
    "Pagamento(s) recebido(s):",
    ...pays.map((x) => `- ${fmt(x.date)} · ${x.method} · ${money(x.amount)} (${x.description})`),
    "",
    "Este recibo se destina à comprovação de pagamento e à solicitação de reembolso junto à fonte pagadora. Não contém diagnóstico nem informações clínicas.",
    "",
    `Profissional: ${proLine(pr)} · ${pr.document ? (digits(pr.document).length === 14 ? "CNPJ " : "CPF ") + fmtDoc(pr.document) : ""}`,
    pr.address ? `Endereço: ${pr.address}` : "",
  );
}

function atestadoText(f, { patient: p, profile: pr }) {
  const when = f.start && f.end ? `, das ${f.start} às ${f.end}` : "";
  let body;
  if (f.kind === "Atestado de comparecimento")
    body = `Atesto, para ${f.purpose}, que ${p.name}${p.cpf ? " (CPF " + fmtDoc(p.cpf) + ")" : ""} compareceu a atendimento médico em ${fmt(f.date)}${when}.`;
  else if (f.kind === "Atestado de afastamento")
    body = `Atesto que ${p.name}${p.cpf ? " (CPF " + fmtDoc(p.cpf) + ")" : ""} necessita de afastamento de suas atividades por ${f.days} dia(s), a partir de ${fmt(f.date)}, para ${f.purpose}.`;
  else
    body = `Declaro, para ${f.purpose}, que ${p.name}${p.cpf ? " (CPF " + fmtDoc(p.cpf) + ")" : ""} está em acompanhamento médico, com atendimento em ${fmt(f.date)}.`;
  return nl(
    f.kind.toUpperCase(),
    "",
    body,
    f.diagnosis ? `Diagnóstico (CID): ${f.diagnosis}, informado por solicitação e com autorização do paciente.` : "",
    "",
    `${f.city ? f.city + ", " : ""}${fmt(f.date)}.`,
    "",
    `Médico(a): ${proLine(pr)}`,
  );
}

/** Texto do documento guiado a partir dos campos e do contexto (cadastro, perfil, financeiro). */
function buildGuidedText(d, ctx) {
  const k = GUIDED[d.type]?.key;
  return k === "tcle" ? tcleText(d.fields, ctx) : k === "contract" ? contractText(d.fields, ctx) : k === "atestado" ? atestadoText(d.fields, ctx) : receiptText(d.fields, ctx);
}

// ---- Formulários -----------------------------------------------------------------
const guidedNote = () => `<p class="source-box">Modelo editável gerado a partir das suas respostas, do cadastro do paciente e do seu perfil. Não é parecer jurídico: revise o texto e confirme as exigências com o seu ${KI().council}. Ao emitir, o texto é gerado de novo com o cadastro e o perfil vigentes.</p>`;

function guidedHidden(type, id) {
  return `<input type="hidden" name="id" value="${esc(id || "")}"><input type="hidden" name="type" value="${esc(type)}">`;
}
function getDraft(id) {
  const d = id ? state.documents.find((x) => x.id === id) : null;
  if (d && docStatus(d) !== "Rascunho") throw Error("Documento emitido preservado. Crie uma nova versão.");
  return d;
}

function tcleForm(patientId, id) {
  const d = getDraft(id),
    f = d?.fields || {};
  modal(
    "Termo de consentimento",
    `${guidedHidden("Termo de consentimento", id)}<div class="fields">${patientSelect(d?.patientId || patientId)}${select("1. Modalidade do atendimento", "modality", ["Presencial", "Online", "Presencial e online"], f.modality || "Presencial")}${field("2. Responsável legal e vínculo (se aplicável)", "guardian", f.guardian || "", "text", 'maxlength="300"')}<div class="full"><b class="small">3. Cláusulas opcionais</b></div><label class="check full"><input type="checkbox" name="audio" ${f.audio ? "checked" : ""}><span>Gravação de áudio das sessões</span></label><label class="check full"><input type="checkbox" name="whats" ${f.whats ? "checked" : ""}><span>Contato por aplicativo de mensagens (só administrativo)</span></label><label class="check full"><input type="checkbox" name="ai" ${f.ai ? "checked" : ""}><span>Uso de inteligência artificial local para organizar textos</span></label>${area("4. Orientação de urgência (seu contato e combinados)", "emergency", f.emergency || "", 'maxlength="1000" placeholder="Ex.: Fora do horário, escreva para o e-mail do consultório; não uso mensagens para urgências."')}${area("5. Disposição adicional (opcional)", "extra", f.extra || "", 'maxlength="2000"')}</div>${guidedNote()}`,
    "guided-doc",
    "Salvar rascunho",
  );
}

function contractForm(patientId, id) {
  const d = getDraft(id),
    f = d?.fields || {},
    pid = d?.patientId || patientId || state.patients[0]?.id,
    pks = state.packages.filter((k) => k.patientId === pid && k.status === "Ativo").map((k) => [k.id, `${k.name} · ${k.sessions} sessões · ${money(k.amount)}`]);
  modal(
    "Contrato terapêutico",
    `${guidedHidden("Contrato terapêutico", id)}<div class="fields">${patientSelect(d?.patientId || patientId)}${select("1. Modalidade", "modality", ["Presencial", "Online", "Presencial e online"], f.modality || "Presencial")}${select("2. Frequência", "frequency", ["Semanal", "Quinzenal", "Mensal", "Conforme combinado"], f.frequency || "Semanal")}${field("Dia e horário", "schedule", f.schedule || "", "text", 'maxlength="150" placeholder="Ex.: às terças, às 15h"')}${field("Duração da sessão (min)", "duration", f.duration || 50, "number", 'required min="10" max="240" step="5"')}${field("3. Valor por sessão (R$)", "value", f.value ? (f.value / 100).toFixed(2) : "", "number", 'min="0" step="0.01"')}${select("Forma de pagamento", "payMethod", ["Pix", "Dinheiro", "Cartão", "Transferência", "Outro"], f.payMethod || "Pix")}${select("Quando pagar", "payTerm", ["A cada sessão", "Mensalmente, até o dia combinado", "Antecipado, por pacote"], f.payTerm || "A cada sessão")}${select("Pacote de sessões (opcional)", "packageId", [["", "Sem pacote"], ...pks], f.packageId || "")}${select("4. Desmarcação com antecedência de", "cancelHours", [["24", "24 horas"], ["48", "48 horas"], ["72", "72 horas"]], String(f.cancelHours || "24"))}${select("Sessão não desmarcada no prazo", "cancelCharge", [["sim", "É cobrada"], ["nao", "Não é cobrada"]], f.cancelCharge || "sim")}${select("5. Reajuste do valor", "adjust", ["Uma vez por ano", "Por acordo entre as partes"], f.adjust || "Uma vez por ano")}${field("Canais de comunicação administrativa", "channels", f.channels || "", "text", 'maxlength="200" placeholder="Ex.: WhatsApp e e-mail"')}${field("Início da vigência", "start", f.start || today(), "date", "required")}${area("Recesso e ausências (opcional)", "recess", f.recess || "", 'maxlength="1000"')}</div><p class="form-note">Se o paciente tiver pacote ativo, ele aparece na lista. Os valores do contrato não alteram o financeiro; o recebível é criado ao registrar o pacote ou o recebível.</p>${guidedNote()}`,
    "guided-doc",
    "Salvar rascunho",
  );
}

function receiptPicker() {
  if (!state.patients.length) {
    patientForm();
    return;
  }
  modal("Recibo para reembolso", `<p class="small muted">Escolha o paciente. Em seguida você seleciona os pagamentos que entram no recibo.</p><div class="fields">${patientSelect("")}</div>`, "receipt-pick", "Continuar");
}

const receiptsOf = (patientId) => state.documents.filter((d) => d.patientId === patientId && d.type === "Recibo para reembolso");

function receiptForm(patientId, id) {
  const p = pBy(patientId);
  if (!p) throw Error("Paciente inválido.");
  const d = getDraft(id),
    f = d?.fields || {};
  if (!state.profile.document || !validDoc(state.profile.document)) {
    modal("Recibo para reembolso", `<div class="banner warn">Para emitir recibos, informe o seu CPF ou CNPJ válido no perfil profissional.</div>${btn("Editar perfil", "profile")}`);
    return;
  }
  const pays = state.charges
    .filter((c) => c.patientId === patientId)
    .flatMap((c) => c.payments.map((x) => ({ ...x, description: c.description })))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!pays.length) {
    modal("Recibo para reembolso", `<div class="banner warn">Nenhum pagamento registrado para ${esc(dName(p))}. Registre o recebimento no Financeiro antes de emitir o recibo.</div>`);
    return;
  }
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10),
    suggest = state.appointments.filter((a) => a.patientId === patientId && a.status === "Concluído" && a.date >= since).sort(byDateTime).map((a) => fmt(a.date)).join(", ");
  const used = (pid) => receiptsOf(patientId).find((r) => r.id !== id && r.fields?.paymentIds?.includes(pid));
  modal(
    "Recibo para reembolso",
    `${guidedHidden("Recibo para reembolso", id)}<input type="hidden" name="patientId" value="${esc(patientId)}"><p class="small muted">Paciente: <b>${esc(dName(p))}</b></p><div class="fields"><div class="full"><b class="small">1. Pagamentos que entram no recibo</b>${pays.map((x, i) => `<label class="check"><input type="checkbox" name="pay_${esc(x.id)}" ${f.paymentIds ? (f.paymentIds.includes(x.id) ? "checked" : "") : i === 0 ? "checked" : ""}><span>${fmt(x.date)} · ${esc(x.method)} · ${money(x.amount)} · ${esc(x.description)}${used(x.id) ? ` · <i>já consta no recibo nº ${esc(used(x.id).fields.number)}</i>` : ""}</span></label>`).join("")}</div>${field("2. Nome de quem pagou", "payerName", f.payerName || p.name, "text", 'required maxlength="140"')}${field("CPF de quem pagou", "payerCpf", f.payerCpf || p.cpf || "", "text", 'required inputmode="numeric" maxlength="18"')}${field("3. Serviço prestado", "service", f.service || "atendimento psicológico individual", "text", 'required maxlength="200"')}${area("4. Datas das sessões", "sessions", f.sessions || suggest, 'required rows="2" maxlength="1000" placeholder="Ex.: 03/11, 10/11, 17/11 e 24/11/2026"')}</div><p class="form-note">Sugestão das datas: sessões concluídas nos últimos 60 dias. Confira antes de salvar. O recibo não inclui diagnóstico nem CID.</p>${guidedNote()}`,
    "guided-doc",
    "Salvar rascunho",
  );
}

function atestadoForm(patientId, id) {
  const d = getDraft(id),
    f = d?.fields || {};
  modal(
    "Atestado ou declaração médica",
    `${guidedHidden("Atestado ou declaração médica", id)}<div class="fields">${patientSelect(d?.patientId || patientId)}${select("1. Qual documento?", "kind", ATESTADO_KINDS, f.kind || ATESTADO_KINDS[0])}${field("2. Para quê (finalidade)", "purpose", f.purpose || "fins de comprovação", "text", 'required maxlength="200"')}${field("3. Data", "date", f.date || today(), "date", "required")}${field("Início (comparecimento)", "start", f.start || "", "time")}${field("Fim (comparecimento)", "end", f.end || "", "time")}${field("Dias de afastamento", "days", f.days || "", "number", 'min="1" max="365"')}${field("Cidade", "city", f.city || state.profile.city || "", "text", 'maxlength="100"')}<label class="check full"><input type="checkbox" name="authDx" ${f.diagnosis ? "checked" : ""}><span>O paciente autorizou, por escrito, informar o diagnóstico (CID) neste documento</span></label>${field("Diagnóstico / CID (só se autorizado)", "diagnosis", f.diagnosis || "", "text", 'maxlength="200"')}</div><p class="source-box">Sem a autorização do paciente, o diagnóstico não entra no documento, mesmo que o campo esteja preenchido. Modelo editável: confirme as exigências com o CRM.</p>`,
    "guided-doc",
    "Salvar rascunho",
  );
}

function guidedForm(type, patientId, id) {
  const k = GUIDED[type]?.key;
  if (k === "tcle") tcleForm(patientId, id);
  else if (k === "contract") contractForm(patientId, id);
  else if (k === "atestado") atestadoForm(patientId, id);
  else if (id) receiptForm(state.documents.find((x) => x.id === id).patientId, id);
  else receiptPicker();
}

function documentChooser(patientId = "") {
  if (!state.patients.length) {
    patientForm();
    return;
  }
  const items = [
    ["doc", "Declaração, orientações ou encaminhamento", "Documento com origem das informações identificada.", "generic"],
    ["shield", "Termo de consentimento", "Guiado: modalidade, sigilo, registro, dados pessoais e urgências.", "tcle"],
    ["heart", "Contrato terapêutico", "Guiado: frequência, valor, faltas, reajuste e encerramento.", "contract"],
    ["receipt", "Recibo para reembolso", "A partir dos pagamentos recebidos, com valor por extenso.", "receipt"],
  ];
  if (isPsiq()) {
    items.splice(2, 1);
    items.push(["doc", "Atestado ou declaração médica", "Comparecimento, acompanhamento ou afastamento; diagnóstico só com autorização do paciente.", "atestado"]);
  }
  modal(
    "Novo documento",
    `<div class="chooser">${items.map(([i, t, d, k]) => `<button type="button" class="chooser-item" data-action="doc-new" data-kind="${k}" data-patient="${esc(patientId)}">${icon(i)}<span><b>${t}</b><small>${d}</small></span></button>`).join("")}</div>`,
  );
}

/** Assinatura do paciente, para documentos que também o vinculam. */
function docExtraSignature(d) {
  if (!["Termo de consentimento", "Contrato terapêutico"].includes(d.type)) return "";
  const p = d.snapshot?.patient || pBy(d.patientId);
  return `<p>________________________________<br>${esc(dName(p))}${d.fields?.guardian ? " · responsável: " + esc(d.fields.guardian) : ""}</p><p>Assinatura do paciente ou responsável legal</p>`;
}

Object.assign(ACTIONS, {
  "doc-new"(b) {
    const k = b.dataset.kind,
      pid = b.dataset.patient;
    if (k === "generic") documentForm(pid);
    else if (k === "tcle") tcleForm(pid);
    else if (k === "contract") contractForm(pid);
    else if (k === "atestado") atestadoForm(pid);
    else if (pid) receiptForm(pid);
    else receiptPicker();
  },
  receipt: (b) => (b.dataset.patient ? receiptForm(b.dataset.patient) : receiptPicker()),
});

Object.assign(SUBMITS, {
  "receipt-pick"(v) {
    if (!pBy(v.patientId)) throw Error("Selecione um paciente.");
    receiptForm(v.patientId);
  },

  async "guided-doc"(v) {
    const meta = GUIDED[v.type];
    if (!meta) throw Error("Tipo de documento inválido.");
    const p = pBy(v.patientId);
    if (!p) throw Error("Paciente inválido.");
    const old = state.documents.find((x) => x.id === v.id);
    if (old && docStatus(old) !== "Rascunho") throw Error("Versão já emitida.");
    let fields, recipient;
    if (meta.key === "tcle") {
      fields = { modality: v.modality, guardian: v.guardian.trim(), audio: v.audio === "on", whats: v.whats === "on", ai: v.ai === "on", emergency: v.emergency.trim(), extra: v.extra.trim() };
      recipient = v.guardian.trim() ? `${p.name} (responsável: ${v.guardian.trim()})` : p.name;
    } else if (meta.key === "contract") {
      const duration = Number(v.duration);
      if (!Number.isInteger(duration) || duration < 10 || duration > 240) throw Error("Duração inválida.");
      if (!v.packageId && !(Number(v.value) > 0)) throw Error("Informe o valor por sessão ou escolha um pacote.");
      if (v.packageId && !state.packages.some((k) => k.id === v.packageId && k.patientId === v.patientId)) throw Error("Pacote inválido para este paciente.");
      fields = { modality: v.modality, frequency: v.frequency, schedule: v.schedule.trim(), duration, value: v.value ? Math.round(Number(v.value) * 100) : 0, payMethod: v.payMethod, payTerm: v.payTerm, packageId: v.packageId, cancelHours: Number(v.cancelHours), cancelCharge: v.cancelCharge, adjust: v.adjust, channels: v.channels.trim(), start: v.start, recess: v.recess.trim() };
      recipient = p.name;
    } else if (meta.key === "atestado") {
      if (!ATESTADO_KINDS.includes(v.kind)) throw Error("Escolha o tipo de documento.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || "")) throw Error("Data inválida.");
      if (!v.purpose.trim()) throw Error("Informe a finalidade.");
      let days = "";
      if (v.kind === "Atestado de afastamento") {
        days = Number(v.days);
        if (!Number.isInteger(days) || days < 1 || days > 365) throw Error("Informe de 1 a 365 dias de afastamento.");
      }
      if (v.kind === "Atestado de comparecimento" && v.start && v.end && v.end < v.start) throw Error("O fim não pode ser antes do início.");
      fields = { kind: v.kind, purpose: v.purpose.trim(), date: v.date, start: v.kind === "Atestado de comparecimento" ? v.start : "", end: v.kind === "Atestado de comparecimento" ? v.end : "", days, city: v.city.trim(), diagnosis: v.authDx === "on" ? v.diagnosis.trim() : "" };
      recipient = p.name;
    } else {
      const ids = Object.keys(v).filter((k) => k.startsWith("pay_")).map((k) => k.slice(4)),
        mine = new Set(state.charges.filter((c) => c.patientId === v.patientId).flatMap((c) => c.payments.map((x) => x.id)));
      if (!ids.length) throw Error("Selecione ao menos um pagamento.");
      if (ids.some((x) => !mine.has(x))) throw Error("Pagamento inválido para este paciente.");
      if (!v.payerName.trim()) throw Error("Informe quem pagou.");
      if (!validCPF(v.payerCpf)) throw Error("CPF de quem pagou inválido.");
      if (!v.sessions.trim()) throw Error("Informe as datas das sessões.");
      const year = String(new Date().getFullYear()),
        seq = state.documents.filter((x) => x.type === "Recibo para reembolso" && x.fields?.number?.startsWith(year + "-")).map((x) => Number(x.fields.number.slice(5))),
        number = old?.fields?.number || `${year}-${String((seq.length ? Math.max(...seq) : 0) + 1).padStart(3, "0")}`;
      fields = { number, payerName: v.payerName.trim(), payerCpf: digits(v.payerCpf), service: v.service.trim(), sessions: v.sessions.trim(), paymentIds: ids };
      recipient = v.payerName.trim();
    }
    const doc = { id: old?.id || uid(), patientId: v.patientId, type: v.type, fields, recipient, purpose: meta.purpose, contentSource: "Modelo do aplicativo, revisado pelo profissional", appointmentId: "", date: today(), start: "", end: "", status: "Rascunho", version: old?.version || 1, createdAt: old?.createdAt || now() };
    doc.text = buildGuidedText(doc, { patient: p, profile: state.profile, charges: state.charges, packages: state.packages });
    await commit(
      (d) => {
        const x = d.documents.find((x) => x.id === doc.id);
        if (x) Object.assign(x, doc);
        else d.documents.push(doc);
      },
      "Rascunho de documento salvo",
      doc.id,
    );
    closeModal();
    navTo("documents");
  },
});
