"use strict";
// ===========================================================================
// devpanel.js — atalho do desenvolvedor (Ctrl+Shift+F2)
// Abre uma demonstração temporária de cada módulo, só em memória. Não mexe em espaços
// reais, não grava nada e não contorna senha: só funciona na tela de entrada ou dentro
// de uma demonstração. Fora desses casos, o atalho é ignorado.
// ===========================================================================
let devMode = false;
let devOK = false; // liberado pela senha do desenvolvedor (só em memória, some ao recarregar)
let devFails = 0,
  devLockUntil = 0;
const DEV_SALT = "psi-dev-v1",
  DEV_HASH = "7298c8d0815a4730fb3d8de068f034bcc27cac1dba4fea9726300f82227d7c74";
async function devHash(text) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(text), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(DEV_SALT), iterations: 310000, hash: "SHA-256" }, base, 256);
  return [...new Uint8Array(bits)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function devAllowed() {
  return !state || demo;
}
function devAsk() {
  modal(
    "Acesso restrito",
    `<p class="muted small">Digite a senha para continuar.</p><div class="fields"><label>Senha<div class="password"><input name="devpass" type="password" required autocomplete="off" maxlength="60"></div></label></div>`,
    "dev-pass",
    "Entrar",
  );
}
function devPanel() {
  if (!devOK) return devAsk();
  modal(
    "Modo desenvolvedor",
    `<p class="muted small">Demonstrações temporárias, só em memória. Nada é gravado.</p><div class="chooser">${Object.entries(SPACE_KINDS)
      .filter(([, v]) => v.enabled)
      .map(([k, v]) => `<button type="button" class="chooser-item" data-action="dev-demo" data-kind="${k}">${icon("doc")}<span><b>Demonstração: ${v.label}</b><small>Abre o módulo com dados fictícios</small></span></button>`)
      .join("")}</div>`,
  );
}
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.key === "F2")) return;
  const t = e.target;
  if (t && (t.matches?.("input,textarea,select") || t.isContentEditable)) return;
  e.preventDefault();
  if (!devAllowed()) return;
  if ($("#dialog").open) {
    closeModal();
    return;
  }
  else devPanel();
});
Object.assign(ACTIONS, {
  "dev-demo"(b) {
    const k = b.dataset.kind;
    if (!devOK || !devAllowed() || !SPACE_KINDS[k]?.enabled) return;
    closeModal();
    devMode = true;
    demo = true;
    key = null;
    state = makeDemo(k);
    location.hash = "home";
    render();
  },
});
Object.assign(SUBMITS, {
  async "dev-pass"(v) {
    if (!devAllowed()) return;
    const now = Date.now();
    if (now < devLockUntil) throw Error("Muitas tentativas. Aguarde um minuto.");
    if ((await devHash(v.devpass || "")) !== DEV_HASH) {
      if (++devFails >= 3) {
        devFails = 0;
        devLockUntil = Date.now() + 60000;
      }
      throw Error("Senha incorreta.");
    }
    devFails = 0;
    devOK = true;
    closeModal();
    devPanel();
  },
});
