"use strict";
// ===========================================================================
// shell.js — estrutura da interface
// Aviso (toast), diálogo (modal), tela de senha, navegação por hash e render() da tela inteira.
// ===========================================================================
function toast(t) {
  $("#toast").textContent = t;
  $("#toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("show"), 4000);
}
function modal(title, body, form = "", submit = "Salvar") {
  if (recognizer) {
    recognizer.stop();
    recognizer = null;
  }
  const dlg = $("#dialog");
  if (dlg.open) {
    const cur = dlg.querySelector(".dialog-head h2")?.textContent;
    const tmp = document.createElement("div");
    tmp.innerHTML = title;
    if (cur !== tmp.textContent) modalStack.push(dlg.innerHTML);
  } else modalStack = [];
  $("#dialog").innerHTML =
    `<div class="dialog-head">${backBtn()}<h2>${title}</h2><button type="button" class="icon-btn" data-action="close" aria-label="Fechar">${icon("close")}</button></div><div class="dialog-body">${form ? `<form data-form="${form}">` : ""}${body}${form ? `<div class="error" role="alert"></div><div class="dialog-actions">${btn("Cancelar", "close", "", "secondary")}<button class="btn" type="submit">${submit}</button></div></form>` : ""}</div>`;
  $("#dialog").showModal();
  if (typeof tourSync === "function") tourSync();
}
function closeModal() {
  if (window.pendingAudio && !recorder) {
    if (!confirm("Descartar o áudio ainda não salvo?")) return;
    window.pendingAudio = null;
  }
  if (recorder) {
    toast("Encerre a gravação antes de fechar.");
    return;
  }
  if (recognizer) {
    recognizer.stop();
    recognizer = null;
  }
  modalStack = [];
  $("#dialog").close();
  $("#dialog").innerHTML = "";
  if (typeof tourSync === "function") tourSync();
}
function authScreen() {
  devMode = false;
  devOK = false;
  routeTrail = [];
  const fixed = deviceKind(),
    chooseKind = !hasSpaces && !fixed,
    creating = !chooseKind && (!hasSpaces || (authMode === "new" && ALLOW_MULTI_SPACE)),
    K = SPACE_KINDS[fixed] || null,
    brand = K ? K.brand : "Meu consultório",
    art = `<section class="auth-art"><div class="brand"><span class="brand-mark">Ψ</span><div><strong>${brand}</strong><small>Espaço de cuidado</small><small class="brand-ver">Versão ${VERSION}</small></div></div><div class="auth-caption"><h2>Mais presença.<br>Espaço para cuidar.</h2><p>Seu consultório, organizado no seu ritmo.</p></div></section>`;
  document.title = K ? `${K.brand} • Meu consultório` : "Meu consultório";
  if (chooseKind) {
    const opts = Object.entries(SPACE_KINDS)
      .filter(([, v]) => v.enabled)
      .map(
        ([k, v]) =>
          `<button class="kind-pick" data-action="pick-kind" data-kind="${k}"><b>${v.pick}</b><small>${v.pickNote}</small>${icon("arrow")}</button>`,
      )
      .join("");
    $("#app").innerHTML = `<div class="auth">${art}<section class="auth-form">${backBtn(authMode === "new" && ALLOW_MULTI_SPACE && hasSpaces ? "" : "off")}<div class="auth-inner"><div class="eyebrow">Primeiro acesso</div><h1>Qual é a sua profissão?</h1><p class="muted">Esta escolha vale para este aparelho e não poderá ser trocada depois. Você verá só o que serve à sua prática.</p><div class="kind-picks">${opts}</div><div class="auth-footer">${icon("shield")} Dados locais neste navegador. Nenhum cadastro ou serviço pago obrigatório.<div class="actions" style="margin-top:15px">${btn("Restaurar backup", "restore-auth", "", "secondary small")}</div><p class="form-note" style="margin-top:15px">Versão ${VERSION} • Valide a rotina com dados fictícios antes do uso clínico.</p></div></div></section></div>`;
    return;
  }
  const kinds = Object.entries(SPACE_KINDS)
    .filter(([k, v]) => v.enabled && (!fixed || k === fixed))
    .map(([k, v]) => `<option value="${k}" ${k === (fixed || "psicologia") ? "selected" : ""}>${v.label}</option>`)
    .join("");
  const council = K ? K.council : "CRP";
  $("#app").innerHTML =
    `<div class="auth">${art}<section class="auth-form">${backBtn(authMode === "new" && ALLOW_MULTI_SPACE && hasSpaces ? "" : "off")}<div class="auth-inner"><div class="eyebrow">Seu espaço profissional</div><h1>${creating ? (hasSpaces ? "Um novo espaço,<br>com senha própria." : "Um novo espaço<br>para o seu consultório.") : "Bem-vindo de volta."}</h1><p class="muted">${creating ? "O espaço pertence a um único profissional e fica só neste aparelho." : "Digite a sua senha. O app abre o espaço que ela destrava neste aparelho."}</p><form data-form="${creating ? "setup" : "unlock"}"><div class="fields">${creating ? `<input type="hidden" name="kind" value="${fixed}">` + field("Seu nome profissional", "name", "", "text", 'required maxlength="100"') + field(`Registro no conselho (${council}) — opcional agora`, "crp", "", "text", 'maxlength="30"') : ""}<label>Senha<div class="password"><input name="password" type="password" required ${creating ? `minlength="${PASS_MIN}" maxlength="${PASS_MAX}"` : ""} autocomplete="${creating ? "new-password" : "current-password"}"><button type="button" data-action="eye" aria-label="Mostrar senha">${icon("eye")}</button></div></label>${creating ? field("Confirmar senha", "confirm", "", "password", `required minlength="${PASS_MIN}" maxlength="${PASS_MAX}" autocomplete="new-password"`) + `<p class="password-tip">${PASS_TIP} Guarde sua senha: não existe recuperação por e-mail.${hasSpaces ? " Use uma senha diferente da dos outros espaços deste aparelho." : ""}</p>` : ""}</div><div class="error" role="alert"></div><button class="btn" type="submit">${icon("lock")}${creating ? "Criar espaço local" : "Abrir meu espaço"}</button></form>${hasSpaces && ALLOW_MULTI_SPACE ? `<div class="actions" style="margin-top:14px">${creating ? btn("← Voltar para entrar", "auth-back", "", "secondary small") : btn("Criar outro espaço (outro profissional)", "auth-new", "", "secondary small")}</div>` : ""}<div class="divider">ou</div>${btn("Explorar demonstração " + icon("arrow"), "demo", "", "secondary")}<div class="auth-footer">${icon("shield")} Dados locais neste navegador. Nenhum cadastro ou serviço pago obrigatório.<div class="actions" style="margin-top:15px">${!hasSpaces || ALLOW_MULTI_SPACE ? btn("Restaurar backup", "restore-auth", "", "secondary small") : ""}</div><p class="form-note" style="margin-top:15px">Versão ${VERSION} • Valide a rotina com dados fictícios antes do uso clínico.</p></div></div></section></div>`;
}
function navTo(r) {
  if (aiInFlight) {
    toast("Aguarde ou cancele a solicitação de IA antes de sair.");
    return;
  }
  if (pageDirty && !confirm("Sair sem salvar as alterações deste formulário?")) return;
  pageDirty = false;
  if (recorder) {
    toast("Encerre a gravação antes de trocar de tela.");
    return;
  }
  location.hash = r;
  query = "";
  statusFilter = "";
}
function render() {
  if (!state) {
    authScreen();
    return;
  }
  const hash = location.hash.slice(1) || "home",
    parts = hash.split("/");
  if (routeTrail.length > 1 && routeTrail[routeTrail.length - 2] === hash) routeTrail.pop();
  else if (routeTrail[routeTrail.length - 1] !== hash) routeTrail.push(hash);
  if (routeTrail.length > 40) routeTrail.shift();
  const
    page = parts[0],
    label = routes.find((x) => x[0] === page)?.[2] || "Visão geral";
  let content;
  try {
    content =
      page === "patients"
        ? parts[1]
          ? patientPage(parts[1], parts[2] || "overview")
          : patientsPage()
        : page === "agenda"
          ? agendaPage()
          : page === "finance"
            ? financePage()
            : page === "documents"
              ? documentsPage()
              : page === "settings"
                ? settingsPage()
                : homePage();
  } catch (e) {
    content = empty("Não foi possível abrir esta tela.", "Volte ao início e tente novamente.");
    console.error(e);
  }
  document.title = `${KI().brand} • Meu consultório`;
  $("#app").innerHTML =
    `<div class="shell"><aside class="sidebar"><div class="brand"><span class="brand-mark">Ψ</span><div><strong>${esc(KI().brand)}</strong><small>Meu consultório</small><small class="brand-ver">Versão ${VERSION}</small></div></div><div class="space-badge" title="Cada espaço é de um único profissional">${icon("shield")}<span>Espaço de ${esc(SPACE_KINDS[state.profile.kind || "psicologia"].label)}</span></div><div class="nav-label">ESPAÇO DE TRABALHO</div><nav class="nav">${routes.map(([r, i, t]) => `<button data-nav="${r}" class="${r === page ? "active" : ""}">${icon(i)}${t}</button>`).join("")}</nav><div class="sidebar-bottom">${btn(icon("help") + "Tutorial guiado", "tour-menu", "", "secondary tour-btn")}<div class="local-card">${icon("shield")}<strong>${demo ? "Modo demonstração" : "Espaço local protegido"}</strong>${demo ? "Pacientes e valores fictícios." : "Faça backups para proteger a continuidade do seu trabalho."}</div>${btn(icon("logout") + (demo ? "Sair da demonstração" : "Bloquear espaço"), "lock", "", "secondary")}<div class="small" style="text-align:center;color:#a7baad;margin-top:16px;font-size:11px">VERSÃO ${VERSION}</div></div></aside><div class="workspace"><header class="topbar"><div class="topbar-left">${backBtn(routeTrail.length > 1 ? "" : "off")}<div class="crumb">Meu consultório <span style="padding:0 10px;color:#b9c0b1">/</span> <b>${label}</b></div></div><div class="profile"><div><b>${esc(state.profile.name || "Profissional")}</b><small>${esc(state.profile.crp || `Configure seu ${KI().council}`)}</small></div><span class="avatar">${initials(state.profile.name) || "Ψ"}</span>${btn(icon("lock"), "lock", 'aria-label="Bloquear espaço"', "secondary small")}</div></header>${demo ? '<div class="demo-bar"><span>DEMONSTRAÇÃO • dados fictícios, alterações temporárias' + (devMode ? " • MODO DESENVOLVEDOR" : "") + '</span><span><button data-action="tour-menu">Tutorial</button> <button data-action="lock">Criar meu espaço</button></span></div>' : ""}<main class="content">${content}</main><button class="create-fab" data-action="quick-menu" aria-label="Criar: abrir atalhos">${icon("plus")}<span>Criar</span></button></div><nav class="mobile-nav">${[
      ["home", "home", "Início"],
      ["patients", "patients", "Pacientes"],
      ["agenda", "calendar", "Agenda"],
      ["finance", "wallet", "Financeiro"],
      ["settings", "more", "Mais"],
    ]
      .map(
        ([r, i, t]) =>
          `<button data-nav="${r}" class="${r === page ? "active" : ""}">${icon(i)}${t}</button>`,
      )
      .join("")}</nav></div>`;
  if (typeof tourSync === "function") tourSync();
}
