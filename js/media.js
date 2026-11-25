"use strict";
// ===========================================================================
// media.js — anexos, gravação de áudio e ditado
// Tudo fica no aparelho, cifrado junto com o restante do espaço.
// ===========================================================================
function uploadForm(id) {
  modal(
    "Anexar arquivo",
    `<input type="hidden" name="patientId" value="${id}"><label>PDF ou imagem · até 3 MB<input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required></label><label class="check layout-end"><input type="checkbox" name="restricted"><span><b>Material de instrumento de avaliação.</b> Guardar na pasta restrita, de acesso exclusivo do profissional (fora da exportação do paciente).</span></label><p class="form-note layout-end">O arquivo será incluído na proteção e no backup do espaço.</p>`,
    "upload",
  );
}
const fileToData = (file) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(Error("Falha na leitura do arquivo."));
    r.readAsDataURL(file);
  });
function dataBlob(data, type) {
  const a = unb64(data.split(",")[1]);
  return new Blob([a], { type });
}
async function openFile(id) {
  const f = state.files.find((x) => x.id === id);
  const u = URL.createObjectURL(dataBlob(f.data, f.type));
  if (f.type.startsWith("audio/")) {
    modal(
      "Áudio da sessão",
      `<div class="audio-row"><p>${esc(f.name)}</p><audio controls src="${u}"></audio><p class="small muted">Gravação local. Não há transcrição automática nesta versão.</p></div>`,
    );
  } else {
    const a = document.createElement("a");
    a.href = u;
    a.download = f.name;
    a.click();
    toast("Arquivo exportado. Proteja a cópia baixada.");
  }
  setTimeout(() => URL.revokeObjectURL(u), 300000);
}
function recordForm(id) {
  const p = pBy(id);
  modal(
    "Áudio local da sessão",
    `<p class="small muted">Paciente: <b>${esc(p.name)}</b>. A gravação só permanece após você salvar. Não há transcrição automática.</p>${!p.consents.some((c) => c.purpose === "Gravação de áudio local" && !c.revoked) ? `<div class="banner warn">Registre o consentimento na aba Consentimentos antes de gravar.</div>${btn("Registrar consentimento", "consent", `data-patient="${id}"`, "secondary")}` : `<label class="check"><input id="record-confirm" type="checkbox"><span>Confirmei o consentimento dos participantes para esta sessão e expliquei o armazenamento local.</span></label><div class="actions layout-end">${btn(icon("mic") + "Iniciar gravação", "start-record", `data-patient="${id}"`)}</div><div id="record-output" class="layout-end"></div><p class="form-note layout-end">Mantenha esta tela aberta. Bloqueio da tela e chamadas podem interromper a gravação. Limite: 10 minutos / 15 MB.</p>`}`,
  );
}
async function startRecord(id) {
  if (!$("#record-confirm")?.checked) {
    toast("Confirme o consentimento para esta sessão.");
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error("Gravação não disponível neste navegador.");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  recordChunks = [];
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
  const r = new MediaRecorder(stream, type ? { mimeType: type } : {});
  recorder = r;
  let size = 0,
    start = Date.now(),
    stopped = false;
  const stop = () => {
    if (r.state !== "inactive") r.stop();
  };
  r.ondataavailable = (e) => {
    if (e.data.size) {
      recordChunks.push(e.data);
      size += e.data.size;
      if (size > 15 * 1024 * 1024) stop();
    }
  };
  r.onerror = () => {
    toast("A captura foi interrompida. Revise o trecho disponível.");
    stop();
  };
  r.onstop = () => {
    clearInterval(recordTimer);
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
    const blob = new Blob(recordChunks, { type: r.mimeType });
    recordChunks = [];
    if (!blob.size) {
      $("#record-output").innerHTML = "<p>Nenhum áudio capturado.</p>";
      return;
    }
    window.pendingAudio = { blob, patientId: id, createdAt: now() };
    const url = URL.createObjectURL(blob);
    $("#record-output").innerHTML =
      `<audio controls src="${url}" style="width:100%"></audio><p class="small muted">Confira o áudio antes de salvar. ${(blob.size / 1024 / 1024).toFixed(2)} MB</p><div class="actions">${btn("Salvar áudio", "save-record")}${btn("Descartar", "discard-record", "", "secondary")}</div>`;
    setTimeout(() => URL.revokeObjectURL(url), 300000);
  };
  r.start(1000);
  $("#record-output").innerHTML =
    `<div class="record-state">${icon("mic")}<span id="record-time">Gravando • 00:00</span></div><div class="actions layout-end">${btn("Encerrar gravação", "stop-record", "", "danger")}</div>`;
  $('#dialog [data-action="start-record"]').disabled = true;
  recordTimer = setInterval(() => {
    const s = Math.floor((Date.now() - start) / 1000);
    if ($("#record-time"))
      $("#record-time").textContent =
        `Gravando • ${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    if (s >= 600) stop();
  }, 1000);
}
function dictate() {
  if (recognizer) {
    recognizer.stop();
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast("Ditado não disponível. Use o microfone do teclado ou digite.");
    return;
  }
  if (
    !confirm(
      "O reconhecimento do navegador pode enviar áudio a um serviço externo. Use somente após verificar a autorização e as condições desse serviço. Continuar?",
    )
  )
    return;
  const input = $('#dialog textarea[name="report"]'),
    base = input.value;
  const r = new SR();
  recognizer = r;
  r.lang = "pt-BR";
  r.continuous = true;
  r.interimResults = false;
  let txt = [];
  r.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++)
      if (e.results[i].isFinal) txt[i] = e.results[i][0].transcript;
    input.value = [base, txt.filter(Boolean).join(" ")].filter(Boolean).join("\n");
  };
  r.onstart = () => {
    $("#dictation-state").textContent = "Ouvindo… toque novamente para parar.";
  };
  r.onend = () => {
    recognizer = null;
    if ($("#dictation-state")) $("#dictation-state").textContent = "Ditado encerrado. Revise o texto.";
  };
  r.onerror = () => {
    toast("Ditado interrompido. O texto já reconhecido foi preservado.");
    r.stop();
  };
  r.start();
}

// ---------------------------------------------------------------------------
// Ações e formulários de anexos, gravação e ditado
// ---------------------------------------------------------------------------
Object.assign(ACTIONS, {
  upload: (b) => uploadForm(b.dataset.patient),
  "open-file": (b) => openFile(b.dataset.id),
  async "delete-file"(b) {
    const id = b.dataset.id;
    if (
      !confirm(
        "Excluir este anexo? Confira antes os requisitos de guarda. Ele poderá continuar em backups já exportados.",
      )
    )
      return;
    await commit(
      (d) => {
        d.files = d.files.filter((f) => f.id !== id);
      },
      "Anexo excluído",
      id,
    );
    toast("Anexo excluído deste espaço.");
  },
  record: (b) => recordForm(b.dataset.patient),
  "start-record": (b) => startRecord(b.dataset.patient),
  "stop-record": () => recorder?.stop(),
  "discard-record"() {
    window.pendingAudio = null;
    closeModal();
  },
  async "save-record"() {
    const p = window.pendingAudio;
    if (!p) throw Error("Nenhum áudio disponível.");
    if (p.blob.size > 16 * 1024 * 1024) throw Error("Áudio excedeu o limite. Descarte e faça uma gravação menor.");
    const data = await fileToData(p.blob);
    await commit(
      (d) => {
        d.files.push({
          id: uid(),
          patientId: p.patientId,
          name: "Sessão " + today() + "." + (p.blob.type.includes("mp4") ? "m4a" : "webm"),
          type: p.blob.type,
          size: p.blob.size,
          data,
          restricted: false,
          createdAt: p.createdAt,
        });
      },
      "Áudio local salvo",
      p.patientId,
    );
    window.pendingAudio = null;
    closeModal();
    toast("Áudio salvo no espaço local.");
  },
  dictate: () => dictate(),
});

Object.assign(SUBMITS, {
  async upload(v, f) {
    const file = f.elements.file.files[0];
    if (!file || file.size > 3 * 1024 * 1024) throw Error("Limite de 3 MB por arquivo.");
    if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type))
      throw Error("Selecione PDF, JPG, PNG ou WebP.");
    const data = await fileToData(file);
    await commit(
      (d) =>
        d.files.push({
          id: uid(),
          patientId: v.patientId,
          name: file.name,
          type: file.type,
          size: file.size,
          data,
          restricted: v.restricted === "on",
          createdAt: now(),
        }),
      "Arquivo anexado",
      v.patientId,
    );
    closeModal();
    toast("Arquivo salvo.");
  },
});
