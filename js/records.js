"use strict";
// ===========================================================================
// records.js — registro documental × anotação pessoal
// O registro documental (evoluções, em `notes`) é o que o acompanhamento precisa documentar e pode
// ser solicitado pelo paciente. A anotação pessoal (`privateNotes`) é do profissional: não entra em
// exportações, em documentos emitidos nem na Minha IA. Anexos de instrumentos de avaliação ficam
// na pasta restrita (`files[].restricted`), também fora das exportações.
// As orientações do app são um apoio; confirme o enquadramento com a Resolução CFP 001/2009 e o CRP.
// ===========================================================================
const privateOf = (noteId) => state.privateNotes.find((x) => x.noteId === noteId);

const RECORD_GUIDE = `<div class="banner"><b>Registro documental (prontuário).</b> Registre o que o acompanhamento precisa documentar: demanda, procedimentos adotados, evolução e encaminhamentos. Este conteúdo pode ser solicitado pelo paciente e por órgãos competentes, então escreva com isso em mente.<br><b>Anotação pessoal.</b> Impressões, hipóteses em construção e material de supervisão ficam à parte, na aba <b>Anotações pessoais</b>: só você vê, e elas não entram nas exportações.<br><span class="small">Este é um apoio de organização, não um parecer. Confirme o enquadramento com a Resolução CFP 001/2009 e com o seu CRP. Prazo mínimo de guarda usualmente citado: 5 anos (confirme).</span></div>`;

const PSIQ_GUIDE = `<div class="banner"><b>Evolução (prontuário).</b> Registre o que o acompanhamento precisa documentar: queixa, avaliação, conduta e retorno. O paciente pode solicitar este conteúdo, então escreva com isso em mente. A receita e o receituário ficam fora do app: aqui você registra só o que foi informado ou observado. Confirme os requisitos de prontuário com o CRM.</div>`;
const recordGuide = () => (isPsiq() ? PSIQ_GUIDE : RECORD_GUIDE);

function privateNoteForm(patientId, noteId, id) {
  const pn = id ? state.privateNotes.find((x) => x.id === id) : null,
    note = noteId ? state.notes.find((n) => n.id === noteId) : null,
    pid = pn?.patientId || note?.patientId || patientId;
  if (!pBy(pid)) throw Error("Selecione um paciente.");
  modal(
    id ? "Editar anotação pessoal" : "Nova anotação pessoal",
    `<input type="hidden" name="id" value="${esc(id || "")}"><input type="hidden" name="patientId" value="${esc(pid)}"><input type="hidden" name="noteId" value="${esc(pn?.noteId || noteId || "")}"><div class="private-box"><b>${icon("lock")} Só você vê.</b> Fora do registro documental: não entra nas exportações do paciente, em documentos nem na Minha IA. Continua no backup criptografado do espaço.</div><p class="small muted">Paciente: <b>${esc(pName(pid))}</b>${note ? " · evolução de " + fmt(note.date) : ""}</p><div class="fields">${field("Data", "date", pn?.date || note?.date || today(), "date", "required")}${area("Anotação", "text", pn?.text || "", 'required rows="7" maxlength="30000"')}</div>`,
    "private-note",
  );
}

function privatePage(id) {
  const list = state.privateNotes
    .filter((x) => x.patientId === id)
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  return `<div class="section-head"><h2>Anotações pessoais</h2>${btn(icon("plus") + "Nova anotação", "private-note", `data-patient="${id}"`)}</div><div class="private-box"><b>${icon("lock")} Só você vê.</b> Estas anotações não fazem parte do registro documental e nunca entram nas exportações do paciente. Use para impressões, hipóteses e supervisão.</div>${list.length ? list.map((x) => `<article class="card note-card private-card"><header><div><b>${fmt(x.date)}</b>${x.noteId ? `<div class="small muted">Vinculada a uma evolução</div>` : ""}</div><span class="chip gray">${icon("lock")} Pessoal</span></header><div class="note-text">${esc(x.text)}</div><footer><div class="actions">${btn("Editar", "private-note", `data-patient="${id}" data-id="${x.id}"`, "secondary small")}${btn("Excluir", "delete-private-note", `data-id="${x.id}"`, "danger small")}<span>Atualizada em ${new Date(x.updatedAt || x.createdAt).toLocaleString("pt-BR")}</span></div></footer></article>`).join("") : empty("Nenhuma anotação pessoal.", "Registre aqui o que não pertence ao prontuário.", "lock")}`;
}

Object.assign(ACTIONS, {
  "private-note": (b) => privateNoteForm(b.dataset.patient, b.dataset.note, b.dataset.id),
  async "delete-private-note"(b) {
    if (!confirm("Excluir esta anotação pessoal? Ela poderá continuar em backups já exportados.")) return;
    await commit(
      (d) => {
        d.privateNotes = d.privateNotes.filter((x) => x.id !== b.dataset.id);
      },
      "Anotação pessoal excluída",
      b.dataset.id,
    );
    toast("Anotação pessoal excluída.");
  },
});

Object.assign(SUBMITS, {
  async "private-note"(v) {
    if (!pBy(v.patientId)) throw Error("Paciente inválido.");
    if (!v.text.trim()) throw Error("Escreva a anotação.");
    if (v.noteId) {
      const n = state.notes.find((x) => x.id === v.noteId);
      if (!n || n.patientId !== v.patientId) throw Error("Evolução vinculada inválida.");
    }
    const id = v.id || uid();
    await commit(
      (d) => {
        const x = d.privateNotes.find((x) => x.id === id);
        if (x) Object.assign(x, { date: v.date, text: v.text, updatedAt: now() });
        else
          d.privateNotes.push({
            id,
            patientId: v.patientId,
            noteId: v.noteId || "",
            date: v.date,
            text: v.text,
            createdAt: now(),
            updatedAt: now(),
          });
      },
      "Anotação pessoal salva",
      id,
    );
    closeModal();
    toast("Anotação pessoal salva.");
  },
});
