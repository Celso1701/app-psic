// ===========================================================================
// Documentos guiados (preparar → revisar → emitir → entregar, com versões)
// e exportação portátil dos registros de um paciente.
// ===========================================================================

/** Texto do documento. Usa o cadastro preservado na emissão quando existe. */
function docContent(d) {
  const p = d.snapshot?.patient || pBy(d.patientId);
  return d.type === "Declaração de comparecimento"
    ? `Declara-se, para ${d.purpose}, que ${p.name} compareceu ao atendimento ${isPsiq() ? "psiquiátrico" : "psicológico"} em ${fmt(d.date)}, das ${d.start} às ${d.end}.`
    : d.text || "";
}

function documentsPage(patientId = "") {
  const docs = state.documents.filter((d) => !patientId || d.patientId === patientId);
  return `<div class="page-head"><div><div class="eyebrow">Preparar · revisar · emitir · entregar</div><h1>Documentos</h1><p>Dados preenchidos com origem identificada e versões preservadas.</p></div>${btn("Novo documento", "document", `data-patient="${esc(patientId)}"`)}</div>${docs.length ? docs.map((d) => `<article class="card layout-end"><span class="profile-tag">${docStatus(d)} · versão ${d.version || 1}</span><h3>${esc(d.type)}</h3><p>${esc(d.snapshot?.patient ? dName(d.snapshot.patient) : pName(d.patientId))} → ${esc(d.recipient || "Destinatário não informado")}</p><p class="small">Finalidade: ${esc(d.purpose)}</p><div class="actions">${btn("Revisar / imprimir", "print-document", `data-id="${d.id}"`, "secondary small")}${docStatus(d) === "Rascunho" ? btn("Editar", "edit-guided", `data-id="${d.id}"`, "secondary small") + btn("Emitir versão", "issue-doc", `data-id="${d.id}"`) : btn("Nova versão", "version-doc", `data-id="${d.id}"`, "secondary small")}${docStatus(d) === "Emitido" ? btn("Registrar entrega", "deliver-doc", `data-id="${d.id}"`) : ""}</div>${d.delivery ? `<p class="small">Entrega registrada em ${fmt(d.delivery.date)} · ${esc(d.delivery.recipient)} · ${esc(d.delivery.method)}<br>Comprovante: ${esc(d.delivery.proof)}</p>` : ""}</article>`).join("") : empty("Nenhum documento ainda.", "Comece pela finalidade e pelo destinatário.")}`;
}

function documentForm(patientId, id) {
  if (!state.patients.length) {
    patientForm();
    return;
  }
  const d = state.documents.find((x) => x.id === id) || {};
  if (id && docStatus(d) !== "Rascunho") throw Error("Documento emitido preservado. Crie uma nova versão.");
  modal(
    "Documento guiado",
    `<input type="hidden" name="id" value="${esc(id || "")}"><div class="fields">${patientSelect(d.patientId || patientId)}${select("1. Qual documento?", "type", ["Declaração de comparecimento", "Orientações", "Encaminhamento"], d.type)}${field("2. Para quem? Destinatário", "recipient", d.recipient || "", "text", 'required maxlength="200"')}${field("3. Para qual finalidade?", "purpose", d.purpose || "", "text", 'required maxlength="300"')}${select("Atendimento realizado (para declaração)", "appointmentId", [["", "Selecione uma sessão concluída"], ...state.appointments.filter((a) => a.status === "Concluído").map((a) => [a.id, `${pName(a.patientId)} · ${fmt(a.date)} ${a.time}`])], d.appointmentId || "")}${area("Conteúdo profissional (orientações ou encaminhamento)", "text", d.text || "", 'maxlength="15000"')}${select("Origem do conteúdo", "contentSource", ["Escrito pelo profissional", "Auxílio de IA, revisado pelo profissional", "Documento externo, revisado pelo profissional"], d.contentSource)}</div><p class="source-box">Nome e ${KI().council} vêm do cadastro. Na declaração, data e horários vêm da sessão concluída selecionada. Não incluir sintomas ou diagnóstico. Os demais textos são escritos ou revisados por você.</p><p class="form-note">Encaminhamentos que exigem relatório ou laudo precisam da modalidade e estrutura adequadas; este formulário não substitui esses documentos.</p>`,
    "guided-document",
    "Salvar rascunho",
  );
}

/** Revisão (em diálogo) antes de emitir ou imprimir. */
function printDocument(id) {
  const d = state.documents.find((x) => x.id === id);
  const pro = d.snapshot?.professional || state.profile;
  modal(
    "Revisão do documento",
    `<p><b>${esc(d.type)}</b> · ${docStatus(d)} · versão ${d.version || 1}</p><p>Destinatário: ${esc(d.recipient || "Não informado")}<br>Finalidade: ${esc(d.purpose)}</p><pre class="document-text">${esc(docContent(d))}</pre><p>${esc(pro.name)} · ${KI().council} ${esc(pro.crp)}</p><div class="source-box"><b>Origem das informações</b><br>Identificação: ${d.snapshot ? "cadastro preservado na emissão" : "cadastro atual"}<br>Atendimento: ${GUIDED[d.type] ? "gerado por modelo do aplicativo; confira cada trecho" : d.appointmentId ? "sessão vinculada" : "registro manual anterior, a conferir"}<br>Conteúdo: ${esc(d.contentSource || "Registro anterior, origem não informada")}</div><p class="form-note">Emitir preserva esta versão. Não assina nem entrega automaticamente.</p>${btn("Abrir impressão / PDF", "doc-window", `data-id="${d.id}"`)}`,
  );
}

function issueDocumentForm(id) {
  const d = state.documents.find((x) => x.id === id);
  if (!d.recipient || !d.purpose || !state.profile.name || !state.profile.crp)
    throw Error(`Confira destinatário, finalidade, nome profissional e ${KI().council}.`);
  if (d.type === "Declaração de comparecimento" && !d.appointmentId)
    throw Error("Edite e vincule uma sessão concluída.");
  if (d.type === "Recibo para reembolso" && !validDoc(state.profile.document))
    throw Error("Informe seu CPF ou CNPJ válido no perfil profissional.");
  const preview = GUIDED[d.type]
    ? buildGuidedText(d, { patient: pBy(d.patientId), profile: state.profile, charges: state.charges, packages: state.packages })
    : docContent(d);
  modal(
    "Emitir versão",
    `<input name="id" type="hidden" value="${id}"><pre class="document-text">${esc(preview)}</pre><label class="check"><input type="checkbox" required>Conferi conteúdo, finalidade e destinatário. Esta versão será preservada.</label>`,
    "issue-guided",
    "Emitir",
  );
}

function deliverDocumentForm(id) {
  modal(
    "Registrar entrega",
    `<input name="id" type="hidden" value="${id}"><div class="fields">${field("Quem recebeu", "recipient", state.documents.find((d) => d.id === id).recipient, "text", 'required maxlength="200"')}${field("Data efetiva", "date", today(), "date", `required max="${today()}"`)}${select("Meio de entrega", "method", ["Presencial", "Canal digital acordado", "Outro"])}${area("Referência do comprovante / protocolo", "proof", "", 'required maxlength="2000" placeholder="Descreva onde está arquivado o comprovante ou protocolo assinado."')}</div>${state.documents.find((d) => d.id === id).type === "Termo de consentimento" ? '<label class="check"><input type="checkbox" name="registerConsent" checked><span>Registrar também no consentimento do paciente (finalidade: atendimento psicológico). Marque só se o termo foi assinado.</span></label>' : ""}<label class="check"><input type="checkbox" required>Conferi a entrega e seu comprovante. Este registro não gera uma assinatura.</label>`,
    "deliver-guided",
    "Registrar entrega",
  );
}

/** Abre a versão imprimível do documento em outra janela. */
function openDocumentWindow(id) {
  const d = state.documents.find((x) => x.id === id),
    pro = d.snapshot?.professional || state.profile,
    w = window.open("", "_blank");
  if (!w) throw Error("Permita a abertura da janela para imprimir.");
  w.document.write(
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(d.type)}</title><style>body{font:17px/1.8 Georgia;margin:40px}pre{white-space:pre-wrap;font:inherit}button{padding:12px}@media print{button{display:none}}</style><button onclick="print()">Imprimir / salvar PDF</button><p>${docStatus(d) === "Rascunho" ? "RASCUNHO — NÃO EMITIDO" : "Versão " + (d.version || 1)}</p><h1>${esc(d.type)}</h1><p>Destinatário: ${esc(d.recipient)}</p><pre>${esc(docContent(d))}</pre><p>${esc(pro.city)} · ${fmt((d.issuedAt || d.createdAt).slice(0, 10))}</p>${docExtraSignature(d)}<p>________________________________<br>${esc(pro.name)} · ${KI().council} ${esc(pro.crp)}</p><p>Assinatura do profissional</p></html>`,
  );
  w.document.close();
}

// ---------------------------------------------------------------------------
// Portabilidade: exportação legível (HTML) ou estruturada (JSON) de um paciente
// ---------------------------------------------------------------------------
function portableForm(patientId) {
  modal(
    "Exportar registros do paciente",
    `<input name="patientId" type="hidden" value="${esc(patientId)}"><p>Cadastro, história e consentimentos serão incluídos. Revise o conteúdo antes de compartilhar.</p>${["notes", "appointments", "documents", "files"].map((k, i) => `<label class="check"><input name="${k}" type="checkbox" ${k === "files" ? "" : "checked"}>${["Registro documental (evoluções)", "Agenda", "Documentos e entregas", "Anexos do prontuário (a pasta restrita de instrumentos e as anotações pessoais nunca são incluídas)"][i]}</label>`).join("")}${select(
      "Formato",
      "format",
      [
        ["html", "HTML legível, com impressão em PDF"],
        ["json", "JSON estruturado"],
      ],
    )}<p class="source-box">O arquivo exportado não é criptografado. Guarde-o em local protegido. Exportação não inclui financeiro e não substitui o backup completo.</p><label class="check"><input type="checkbox" required>Conferi paciente e conteúdos selecionados.</label>`,
    "portable-export",
    "Baixar registros",
  );
}

function portableData(p, opts) {
  const data = {
    format: "PsicologiaPortabilidade",
    version: 1,
    exportedAt: now(),
    patient: structuredClone(p),
    professional: structuredClone(state.profile),
  };
  if (opts.notes) data.notes = state.notes.filter((n) => n.patientId === p.id);
  if (opts.appointments) data.appointments = state.appointments.filter((a) => a.patientId === p.id);
  if (opts.documents) data.documents = state.documents.filter((d) => d.patientId === p.id);
  // Anotações pessoais (privateNotes) e a pasta restrita de instrumentos nunca entram na exportação.
  if (opts.files) data.files = state.files.filter((f) => f.patientId === p.id && !f.restricted);
  return data;
}

function readableExport(data) {
  const block = (t, body) => `<section><h2>${t}</h2>${body}</section>`,
    para = (x) => `<pre>${esc(x || "Não informado")}</pre>`;
  let h = block(
    "Cadastro e história",
    Object.entries(data.patient)
      .filter(([k]) => !["consents"].includes(k))
      .map(
        ([k, v]) =>
          `<p><b>${esc({ name: "Nome", birth: "Nascimento", anamnesis: "Anamnese", plan: "Plano", medications: "Medicações", guardian: "Responsável", emergency: "Contato de emergência", phone: "Telefone", email: "E-mail", address: "Endereço", status: "Situação", cpf: "CPF" }[k] || k)}:</b> ${esc(typeof v === "object" ? JSON.stringify(v) : v)}</p>`,
      )
      .join(""),
  );
  h += block("Consentimentos", para(JSON.stringify(data.patient.consents, null, 2)));
  if (data.notes)
    h += block(
      "Evoluções",
      data.notes
        .map(
          (n) =>
            `<article><h3>${fmt(n.date)} · ${esc(n.theme)} · ${esc(n.status)}</h3><p>Origem: ${esc(n.source || "Registro profissional anterior")}</p>${para(n.report)}<h4>Procedimentos</h4>${para(n.intervention)}<h4>Próximos passos</h4>${para(n.plan)}</article>`,
        )
        .join(""),
    );
  if (data.appointments)
    h += block(
      "Agenda",
      data.appointments
        .map(
          (a) =>
            `<p>${fmt(a.date)} ${esc(a.time)} · ${a.duration} min · ${esc(a.status)} · ${esc(a.mode)}</p>${para(a.note)}`,
        )
        .join(""),
    );
  if (data.documents)
    h += block(
      "Documentos",
      data.documents
        .map(
          (d) =>
            `<h3>${esc(d.type)} · ${docStatus(d)} · v${d.version || 1}</h3><p>Destinatário: ${esc(d.recipient)}</p>${para(docContent(d))}${d.delivery ? para(JSON.stringify(d.delivery, null, 2)) : ""}`,
        )
        .join(""),
    );
  if (data.files)
    h += block(
      "Anexos incluídos",
      data.files
        .map((f) => `<p><a href="${esc(f.data)}" download="${esc(f.name)}">${esc(f.name)}</a></p>`)
        .join(""),
    );
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Registros exportados</title><style>body{font:16px/1.6 system-ui;max-width:900px;margin:30px auto;padding:20px;color:#243c34}pre{white-space:pre-wrap;font:inherit;overflow-wrap:anywhere}section,article{border-top:1px solid #ddd;margin-top:24px}h1{font-family:Georgia}a{color:#23483f}</style><h1>Registros de ${esc(dName(data.patient))}</h1><p>Documento confidencial · exportado em ${esc(new Date(data.exportedAt).toLocaleString("pt-BR"))}</p><p>Seleção: ${["notes", "appointments", "documents", "files"].filter((k) => data[k]).join(", ")}. Exportação para consulta; não substitui backup restaurável.</p>${h}</html>`;
}

// ---------------------------------------------------------------------------
// Ações e formulários de documentos e portabilidade
// ---------------------------------------------------------------------------
Object.assign(ACTIONS, {
  document: (b) => documentChooser(b.dataset.patient),
  "edit-guided"(b) {
    const d = state.documents.find((x) => x.id === b.dataset.id);
    if (GUIDED[d.type]) guidedForm(d.type, d.patientId, d.id);
    else documentForm("", d.id);
  },
  "print-document": (b) => printDocument(b.dataset.id),
  "issue-doc": (b) => issueDocumentForm(b.dataset.id),
  "deliver-doc": (b) => deliverDocumentForm(b.dataset.id),
  "doc-window": (b) => openDocumentWindow(b.dataset.id),
  "waiting-docs": () => navTo("documents"),
  portable: (b) => portableForm(b.dataset.patient),
  /** Nova versão: cópia em rascunho; o histórico (snapshot, entrega) não é herdado. */
  async "version-doc"(b) {
    const id = b.dataset.id;
    await commit(
      (d) => {
        const old = d.documents.find((x) => x.id === id);
        const copy = {
          ...structuredClone(old),
          id: uid(),
          version: (old.version || 1) + 1,
          parentVersionId: old.id,
          status: "Rascunho",
          createdAt: now(),
        };
        delete copy.snapshot;
        delete copy.delivery;
        delete copy.issuedAt;
        d.documents.push(copy);
      },
      "Nova versão de documento",
      id,
    );
    toast("Nova versão criada como rascunho.");
  },
});

Object.assign(SUBMITS, {
  async "guided-document"(v) {
    const old = state.documents.find((d) => d.id === v.id);
    if (old && docStatus(old) !== "Rascunho") throw Error("Versão já emitida.");
    const a = state.appointments.find((a) => a.id === v.appointmentId);
    if (!pBy(v.patientId)) throw Error("Paciente inválido.");
    if (
      v.type === "Declaração de comparecimento" &&
      (!a || a.patientId !== v.patientId || a.status !== "Concluído")
    )
      throw Error("Selecione uma sessão concluída deste paciente.");
    if (v.type !== "Declaração de comparecimento" && !v.text.trim())
      throw Error("Preencha o conteúdo profissional.");
    const minutes = a ? Number(a.time.slice(0, 2)) * 60 + Number(a.time.slice(3)) + a.duration : 0;
    const value = {
      id: old?.id || uid(),
      patientId: v.patientId,
      type: v.type,
      recipient: v.recipient.trim(),
      purpose: v.purpose.trim(),
      text: v.type === "Declaração de comparecimento" ? "" : v.text,
      contentSource: v.contentSource,
      appointmentId: v.type === "Declaração de comparecimento" ? a.id : "",
      date: a?.date || today(),
      start: a?.time || "",
      end: `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`,
      status: "Rascunho",
      version: old?.version || 1,
      createdAt: old?.createdAt || now(),
    };
    await commit(
      (d) => {
        const x = d.documents.find((x) => x.id === value.id);
        if (x) Object.assign(x, value);
        else d.documents.push(value);
      },
      "Rascunho de documento salvo",
      value.id,
    );
    closeModal();
    navTo("documents");
  },

  /** Emitir congela uma cópia do cadastro do paciente e do perfil profissional. */
  async "issue-guided"(v) {
    await commit(
      (d) => {
        const x = d.documents.find((x) => x.id === v.id);
        if (docStatus(x) !== "Rascunho") throw Error("Versão já emitida.");
        // Documentos guiados: o texto é gerado de novo com o cadastro e o perfil vigentes.
        if (GUIDED[x.type])
          x.text = buildGuidedText(x, {
            patient: d.patients.find((p) => p.id === x.patientId),
            profile: d.profile,
            charges: d.charges,
            packages: d.packages,
          });
        x.snapshot = { patient: structuredClone(pBy(x.patientId)), professional: structuredClone(d.profile) };
        x.status = "Emitido";
        x.issuedAt = now();
      },
      "Versão de documento emitida",
      v.id,
    );
    closeModal();
  },

  async "deliver-guided"(v) {
    if (v.date > today()) throw Error("Informe a data efetiva da entrega.");
    await commit(
      (d) => {
        const x = d.documents.find((x) => x.id === v.id);
        if (docStatus(x) !== "Emitido") throw Error("Emita o documento antes de registrar a entrega.");
        x.delivery = {
          recipient: v.recipient,
          date: v.date,
          method: v.method,
          proof: v.proof,
          recordedAt: now(),
        };
        x.status = "Entregue";
        if (x.type === "Termo de consentimento" && v.registerConsent === "on")
          d.patients.find((p) => p.id === x.patientId).consents.push({
            id: uid(),
            purpose: "Atendimento psicológico",
            date: v.date,
            detail: `Termo de consentimento (documento ${x.id.slice(0, 8)}, versão ${x.version || 1}) entregue e assinado em ${fmt(v.date)}. Comprovante: ${v.proof}`,
            createdAt: now(),
          });
      },
      "Entrega de documento registrada",
      v.id,
    );
    closeModal();
  },

  "portable-export"(v) {
    const p = pBy(v.patientId);
    if (!p) throw Error("Paciente inválido.");
    const data = portableData(p, v);
    download(
      `Registros_${initials(p.name)}_${today()}.${v.format}`,
      v.format === "html" ? readableExport(data) : JSON.stringify(data, null, 2),
      v.format === "html" ? "text/html" : "application/json",
    );
    closeModal();
    toast("Exportação preparada. Proteja o arquivo baixado.");
  },
});
