"use strict";
// ===========================================================================
// devpanel.js — atalho do desenvolvedor (Ctrl+Shift+F2)
// Abre uma demonstração temporária de cada módulo, só em memória. Não mexe em espaços
// reais, não grava nada e não contorna senha: só funciona na tela de entrada ou dentro
// de uma demonstração. Fora desses casos, o atalho é ignorado.
// ===========================================================================
let devMode = false;
function devAllowed() {
  return !state || demo;
}
function devPanel() {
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
  if ($("#dialog").open) closeModal();
  else devPanel();
});
Object.assign(ACTIONS, {
  "dev-demo"(b) {
    const k = b.dataset.kind;
    if (!devAllowed() || !SPACE_KINDS[k]?.enabled) return;
    closeModal();
    devMode = true;
    demo = true;
    key = null;
    state = makeDemo(k);
    location.hash = "home";
    render();
  },
});
