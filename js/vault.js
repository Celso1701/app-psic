"use strict";
// ===========================================================================
// vault.js — cofre local
// IndexedDB + criptografia (AES-GCM, chave derivada da senha por PBKDF2),
// validação dos dados, gravação com controle de revisão (commit), abrir/criar espaço.
// Cada espaço é um cofre independente (chave "main" ou "space:<id>" no mesmo IndexedDB), com a
// sua própria senha. O envelope (PsicologiaVault v1) é o mesmo da v0.4.0; os dados passam ao schema 2.
// ===========================================================================
function b64(a) {
  let s = "";
  for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
  return btoa(s);
}
function unb64(s) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
async function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function readVault(k = spaceKey) {
  return new Promise((res, rej) => {
    let r = db.transaction(STORE).objectStore(STORE).get(k);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
/** Chaves de todos os espaços guardados neste navegador. */
async function vaultKeys() {
  return new Promise((res, rej) => {
    const r = db.transaction(STORE).objectStore(STORE).getAllKeys();
    r.onsuccess = () => res(r.result.filter((x) => x === "main" || String(x).startsWith("space:")).sort());
    r.onerror = () => rej(r.error);
  });
}
/** A senha abre algum espaço além de `exceptKey`? Duas senhas iguais tornariam o desbloqueio ambíguo. */
async function passwordOpensSpace(pass, exceptKey) {
  for (const sk of await vaultKeys()) {
    if (sk === exceptKey) continue;
    const e = await readVault(sk);
    if (!validEnv(e)) continue;
    try {
      await decrypt(e, await derive(pass, e.salt, e.iterations));
      return true;
    } catch {}
  }
  return false;
}
async function derive(pass, salt, iterations = ITER) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: unb64(salt), iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
async function encrypt(data, k, salt, iterations = ITER) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    ct = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      k,
      new TextEncoder().encode(JSON.stringify(data)),
    );
  return {
    format: "PsicologiaVault",
    version: 1,
    iterations,
    salt,
    iv: b64(iv),
    ct: b64(new Uint8Array(ct)),
  };
}
async function decrypt(env, k) {
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, k, unb64(env.ct));
  return JSON.parse(new TextDecoder().decode(text));
}
function validEnv(e) {
  return (
    e &&
    e.format === "PsicologiaVault" &&
    e.version === 1 &&
    Number.isInteger(e.iterations) &&
    e.iterations >= 100000 &&
    e.iterations <= 1000000 &&
    typeof e.salt === "string" &&
    typeof e.iv === "string" &&
    typeof e.ct === "string"
  );
}
function validateData(d) {
  d = migrate(d);
  if (!d || d.app !== "PsicologiaLocal" || d.schema !== SCHEMA || !d.profile) throw Error("Backup incompatível.");
  if (!SPACE_KINDS[d.profile.kind]) throw Error("Tipo de espaço inválido.");
  for (const s of [
    "patients",
    "appointments",
    "notes",
    "privateNotes",
    "packages",
    "charges",
    "expenses",
    "documents",
    "files",
    "medications",
    "allergies",
    "exams",
    "scales",
    "audit",
  ]) {
    if (!Array.isArray(d[s]) || d[s].length > 50000) throw Error("Estrutura de backup inválida.");
    const ids = new Set();
    for (const x of d[s]) {
      if (!x || typeof x.id !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(x.id) || ids.has(x.id))
        throw Error("Identificadores inválidos no backup.");
      ids.add(x.id);
    }
  }
  const m = d.profile.modules;
  if (m !== undefined && (typeof m !== "object" || Array.isArray(m) || !m)) throw Error("Parâmetros inválidos no backup.");
  if (!Number.isInteger(d.profile.returnDays) || d.profile.returnDays < 1 || d.profile.returnDays > 730)
    throw Error("Regra de retorno inválida no backup.");
  if (!Number.isInteger(d.profile.retentionYears) || d.profile.retentionYears < 1 || d.profile.retentionYears > 100)
    throw Error("Prazo de guarda inválido no backup.");
  const cd = d.profile.cardDay;
  if (cd !== undefined && !(Number.isInteger(cd) && cd >= 0 && cd <= 31)) throw Error("Dia do cartão inválido no backup.");
  const pids = new Set(d.patients.map((p) => p.id));
  for (const c of ["medications", "allergies", "exams", "scales"])
    for (const x of d[c]) if (!pids.has(x.patientId)) throw Error("Registro clínico sem paciente no backup.");
  for (const x of d.scales)
    if (!["PHQ-9", "GAD-7"].includes(x.scale) || !Number.isInteger(x.total) || x.total < 0 || x.total > 27)
      throw Error("Escala inválida no backup.");
  const isDate = (x) =>
    typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(new Date(x + "T12:00:00"));
  for (const p of d.patients)
    if (
      typeof p.name !== "string" ||
      !Array.isArray(p.consents) ||
      !["Em acompanhamento", "Em avaliação", "Pausa", "Alta", "Arquivado"].includes(p.status)
    )
      throw Error("Cadastro inválido no backup.");
  for (const p of d.patients)
    if (p.risk !== undefined && !["Não avaliado", "Baixo", "Moderado", "Alto"].includes(p.risk)) throw Error("Grau de risco inválido no backup.");
  for (const a of d.appointments)
    if (
      !isDate(a.date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) ||
      !Number.isInteger(a.duration) ||
      a.duration < 10 ||
      a.duration > 240
    )
      throw Error("Agenda inválida no backup.");
  for (const n of d.notes)
    if (!isDate(n.date) || !["Rascunho", "Finalizado"].includes(n.status) || typeof n.report !== "string")
      throw Error("Evolução inválida no backup.");
  for (const f of d.files)
    if (
      typeof f.data !== "string" ||
      !/^data:(application\/pdf|image\/(jpeg|png|webp)|audio\/(webm|mp4|ogg))[^,]*;base64,/.test(f.data) ||
      typeof f.type !== "string" ||
      !/^(application\/pdf|image\/(jpeg|png|webp)|audio\/(webm|mp4|ogg))($|;)/.test(f.type)
    )
      throw Error("Anexo inválido no backup.");
  const ids = new Set(d.patients.map((p) => p.id));
  for (const s of ["appointments", "notes", "privateNotes", "packages", "charges", "documents", "files"])
    for (const x of d[s]) if (!ids.has(x.patientId)) throw Error("Backup com vínculo de paciente ausente.");
  for (const c of d.charges)
    if (
      !Number.isSafeInteger(c.amount) ||
      !Array.isArray(c.payments) ||
      c.payments.some((p) => !Number.isSafeInteger(p.amount) || p.amount <= 0) ||
      balance(c) < 0
    )
      throw Error("Valores financeiros inválidos.");
  // Vínculos entre evoluções, documentos e sessões.
  const ap = new Map(d.appointments.map((a) => [a.id, a]));
  for (const n of d.notes) {
    if (n.appointmentId) {
      const a = ap.get(n.appointmentId);
      if (!a || a.patientId !== n.patientId) throw Error("Vínculo de sessão inválido.");
    }
  }
  for (const doc of d.documents) {
    if (doc.status && !["Rascunho", "Emitido", "Entregue"].includes(doc.status))
      throw Error("Situação documental inválida.");
    if (doc.appointmentId) {
      const a = ap.get(doc.appointmentId);
      if (!a || a.patientId !== doc.patientId) throw Error("Vínculo documental inválido.");
    }
    if (doc.status === "Entregue" && !doc.delivery) throw Error("Entrega sem registro.");
  }
  // Anotações pessoais, pacotes, anexos restritos e recibos (schema 2).
  const noteMap = new Map(d.notes.map((n) => [n.id, n]));
  for (const pn of d.privateNotes) {
    if (!isDate(pn.date) || typeof pn.text !== "string") throw Error("Anotação pessoal inválida.");
    if (pn.noteId) {
      const n = noteMap.get(pn.noteId);
      if (!n || n.patientId !== pn.patientId) throw Error("Vínculo de anotação pessoal inválido.");
    }
  }
  for (const f of d.files)
    if (f.restricted !== undefined && typeof f.restricted !== "boolean") throw Error("Anexo inválido no backup.");
  const chargeMap = new Map(d.charges.map((c) => [c.id, c])),
    pkgMap = new Map(d.packages.map((k) => [k.id, k]));
  for (const k of d.packages) {
    if (
      typeof k.name !== "string" ||
      !Number.isInteger(k.sessions) ||
      k.sessions < 1 ||
      k.sessions > 200 ||
      !Number.isSafeInteger(k.amount) ||
      k.amount < 0 ||
      !["Ativo", "Encerrado"].includes(k.status) ||
      (k.faltaConsome !== undefined && typeof k.faltaConsome !== "boolean")
    )
      throw Error("Pacote inválido no backup.");
    if (k.chargeId) {
      const c = chargeMap.get(k.chargeId);
      if (!c || c.patientId !== k.patientId) throw Error("Vínculo de pacote com financeiro inválido.");
    }
  }
  for (const a of d.appointments)
    if (a.packageId) {
      const k = pkgMap.get(a.packageId);
      if (!k || k.patientId !== a.patientId) throw Error("Vínculo de pacote inválido.");
    }
  for (const c of d.charges)
    if (c.packageId) {
      const k = pkgMap.get(c.packageId);
      if (!k || k.patientId !== c.patientId) throw Error("Vínculo de pacote inválido.");
    }
  const payIds = new Map();
  for (const c of d.charges) for (const p of c.payments) payIds.set(p.id, c.patientId);
  for (const doc of d.documents)
    if (doc.fields?.paymentIds) {
      if (!Array.isArray(doc.fields.paymentIds)) throw Error("Recibo inválido no backup.");
      for (const pid of doc.fields.paymentIds)
        if (payIds.get(pid) !== doc.patientId) throw Error("Recibo com pagamento ausente no backup.");
    }
  return d;
}
async function writeVault(env, expected, k = spaceKey) {
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readwrite"),
      store = tx.objectStore(STORE),
      get = store.get(k);
    let conflict = false;
    get.onsuccess = () => {
      const actual = get.result?.rev || 0;
      if (actual !== expected) {
        conflict = true;
        tx.abort();
        return;
      }
      store.put({ ...env, rev: expected + 1 }, k);
    };
    tx.oncomplete = () => res(expected + 1);
    tx.onerror = () => rej(tx.error || Error("Não foi possível salvar."));
    tx.onabort = () =>
      rej(
        Error(
          conflict
            ? "Os dados foram alterados em outra aba. Feche e reabra este espaço antes de editar."
            : "Gravação interrompida.",
        ),
      );
  });
}
/** Apaga todos os espaços deste aparelho e a profissão escolhida. Sem volta. */
async function wipeDevice() {
  await new Promise((res, rej) => {
    const tx = db.transaction("vault", "readwrite");
    tx.objectStore("vault").clear();
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  });
  clearDeviceKind();
  hasSpaces = false;
}
async function commit(mut, action, entity = "") {
  if (busy) throw Error("Aguarde a operação em andamento.");
  busy = true;
  try {
    const copy = structuredClone(state);
    mut(copy);
    audit(copy, action, entity);
    if (!demo) {
      const e = await encrypt(copy, key, envelope.salt, envelope.iterations);
      rev = await writeVault(e, rev);
      envelope = { ...e, rev };
    }
    state = copy;
    render();
    return true;
  } finally {
    busy = false;
  }
}
/**
 * Abre o espaço que a senha destrava. Não há escolha prévia de espaço: cada senha abre,
 * no máximo, um deles (a criação de espaço e a troca de senha impedem senhas repetidas).
 */
async function unlock(pass) {
  const keys = await vaultKeys();
  if (!keys.length) throw Error("Nenhum espaço local encontrado.");
  let invalid = false;
  for (const sk of keys) {
    const e = await readVault(sk);
    if (!validEnv(e)) {
      invalid = true;
      continue;
    }
    const k = await derive(pass, e.salt, e.iterations);
    let d;
    try {
      d = await decrypt(e, k);
    } catch {
      continue;
    }
    const valid = validateData(d);
    state = valid;
    key = k;
    envelope = e;
    spaceKey = sk;
    rev = e.rev || 0;
    demo = false;
    authMode = "auto";
    lastActivity = Date.now();
    setDeviceKind(valid.profile.kind);
    render();
    return;
  }
  throw Error(
    invalid
      ? "Senha incorreta ou formato local inválido. Restaure um backup."
      : "Senha incorreta ou arquivo danificado.",
  );
}
async function setup(v) {
  const prob = passwordProblem(v.password);
  if (prob) throw Error(prob);
  if (v.password !== v.confirm) throw Error("As senhas não conferem.");
  const keys = await vaultKeys();
  const fixed = deviceKind();
  const kind = fixed || v.kind;
  if (!SPACE_KINDS[kind]?.enabled) throw Error("Escolha a sua profissão para continuar.");
  if (keys.length && !ALLOW_MULTI_SPACE) throw Error("Este aparelho já tem um espaço. Entre com a senha dele.");
  if (v.kind && fixed && v.kind !== fixed) throw Error("Este aparelho já está configurado para outra profissão.");
  if (keys.length && (await passwordOpensSpace(v.password, null)))
    throw Error("Esta senha já abre outro espaço neste navegador. Escolha uma senha diferente.");
  const sk = keys.includes("main") ? "space:" + uid() : "main",
    salt = b64(crypto.getRandomValues(new Uint8Array(16))),
    k = await derive(v.password, salt),
    d = blank(kind);
  d.profile.name = v.name.trim();
  d.profile.crp = v.crp.trim();
  const e = await encrypt(d, k, salt);
  rev = await writeVault(e, 0, sk);
  state = d;
  key = k;
  spaceKey = sk;
  hasSpaces = true;
  authMode = "auto";
  envelope = { ...e, rev };
  demo = false;
  setDeviceKind(kind);
  location.hash = "home";
  render();
}

Object.assign(SUBMITS, {
  async "wipe-device"(v) {
    if (v.word.trim() !== "APAGAR") throw Error("Digite APAGAR, em maiúsculas, para confirmar.");
    if (!(await passwordOpensSpace(v.password, null))) throw Error("Senha incorreta. Nada foi apagado.");
    await wipeDevice();
    closeModal();
    if (typeof tourStop === "function") tourStop();
    state = null;
    key = null;
    envelope = null;
    spaceKey = "main";
    demo = false;
    pageDirty = false;
    authMode = "auto";
    authScreen();
    toast("Dados deste aparelho apagados.");
  },
  setup: (v) => setup(v),
  unlock: (v) => unlock(v.password),
});
