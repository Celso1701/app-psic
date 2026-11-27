"use strict";
// ===========================================================================
// boot.js — ouvintes globais e inicialização
// Cliques, envios, hash, bloqueio por inatividade (15 min) e abertura do banco.
// Precisa ser o último script carregado.
// ===========================================================================
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-action],[data-nav]");
  if (!b) return;
  if (b.dataset.nav) {
    navTo(b.dataset.nav);
    return;
  }
  e.preventDefault();
  if (b.disabled) return;
  try {
    await action(b.dataset.action, b);
  } catch (err) {
    toast(err.message || "Não foi possível concluir.");
    console.error(err);
  }
});
document.addEventListener("submit", async (e) => {
  const f = e.target;
  if (!f.dataset.form) return;
  e.preventDefault();
  if (f.dataset.busy) return;
  f.dataset.busy = "1";
  const submitBtn = f.querySelector('[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  const error = f.querySelector(".error");
  if (error) error.textContent = "";
  try {
    await submit(f.dataset.form, f);
    pageDirty = false;
  } catch (err) {
    if (error && error.isConnected) error.textContent = err.message || "Não foi possível salvar.";
    else toast(err.message || "Não foi possível salvar.");
    console.error(err);
  } finally {
    delete f.dataset.busy;
    if (submitBtn) submitBtn.disabled = false;
  }
});
document.addEventListener("input", (e) => {
  if (state && e.target.closest("#app form")) pageDirty = true;
  if (e.target.id === "patient-search") {
    const pos = e.target.selectionStart;
    query = e.target.value;
    render();
    const el = $("#patient-search");
    el.focus();
    el.setSelectionRange(pos, pos);
  }
});
document.addEventListener("change", (e) => {
  // Trocar o paciente no formulário de atendimento atualiza os pacotes que podem ser escolhidos.
  if (e.target.name === "patientId" && e.target.form?.dataset.form === "appointment") {
    const slot = e.target.form.querySelector(".pkg-slot");
    if (slot) slot.innerHTML = pkgSelect(e.target.value);
  }
  if (e.target.id === "patient-filter") {
    statusFilter = e.target.value;
    render();
  }
  if (["cal-month", "cal-year"].includes(e.target.id)) {
    const y = Number($("#cal-year").value),
      m = Number($("#cal-month").value);
    if (y >= 1900 && y <= 2200) {
      calendarMonth = `${y}-${String(m).padStart(2, "0")}`;
      render();
    }
  }
  if (e.target.id === "fluxo-ini" || e.target.id === "fluxo-fim") {
    const ini = $("#fluxo-ini").value,
      fim = $("#fluxo-fim").value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(ini) && /^\d{4}-\d{2}-\d{2}$/.test(fim)) {
      if (fim < ini) toast("A data final não pode ser anterior à inicial.");
      else {
        fluxoIni = ini;
        fluxoFim = fim;
        render();
      }
    }
  }
  if (e.target.id === "finance-month" && /^\d{4}-\d{2}$/.test(e.target.value)) {
    financeMonth = e.target.value;
    render();
  }
});
window.addEventListener("hashchange", () => {
  if (state) render();
  window.scrollTo(0, 0);
});
window.addEventListener("beforeunload", (e) => {
  if (recorder || busy || pageDirty || $("#dialog").open) {
    e.preventDefault();
    e.returnValue = "";
  }
});
$("#dialog").addEventListener("cancel", (e) => {
  e.preventDefault();
  closeModal();
});
["pointerdown", "keydown"].forEach((ev) =>
  document.addEventListener(
    ev,
    () => {
      lastActivity = Date.now();
    },
    { passive: true },
  ),
);
setInterval(() => {
  if (
    state &&
    !demo &&
    !recorder &&
    !$("#dialog").open &&
    !pageDirty &&
    Date.now() - lastActivity > 15 * 60000
  ) {
    if (typeof tourStop === "function") tourStop();
    state = null;
    key = null;
    envelope = null;
    spaceKey = "main";
    authMode = "auto";
    authScreen();
    toast("Espaço bloqueado por inatividade.");
  }
}, 30000);
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
});
(async () => {
  try {
    if (!window.crypto?.subtle || !window.indexedDB)
      throw Error("Use um navegador atualizado em HTTPS ou localhost para acessar o espaço protegido.");
    db = await openDB();
    hasSpaces = (await vaultKeys()).length > 0;
    authScreen();
    if ("serviceWorker" in navigator && location.protocol !== "file:")
      navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .then((reg) =>
          reg.addEventListener("updatefound", () => {
            const w = reg.installing;
            w?.addEventListener("statechange", () => {
              if (w.state === "installed" && navigator.serviceWorker.controller)
                toast("Há uma nova versão do app. Ela passa a valer quando você fechar todas as abas e abrir de novo.");
            });
          }),
        )
        .catch(() => {});
  } catch (err) {
    envelope = null;
    hasSpaces = false;
    authScreen();
    const errEl = $(".auth-inner .error");
    if (errEl) errEl.textContent = err.message;
  }
})();
