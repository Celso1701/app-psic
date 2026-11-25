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
  $("#dialog").innerHTML =
    `<div class="dialog-head"><h2>${title}</h2><button type="button" class="icon-btn" data-action="close" aria-label="Fechar">${icon("close")}</button></div><div class="dialog-body">${form ? `<form data-form="${form}">` : ""}${body}${form ? `<div class="error" role="alert"></div><div class="dialog-actions">${btn("Cancelar", "close", "", "secondary")}<button class="btn" type="submit">${submit}</button></div></form>` : ""}</div>`;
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
  $("#dialog").close();
  $("#dialog").innerHTML = "";
  if (typeof tourSync === "function") tourSync();
}
function authScreen() {
  const creating = !hasSpaces || authMode === "new",
    kinds = Object.entries(SPACE_KINDS)
      .map(
        ([k, v]) =>
          `<option value="${k}" ${v.enabled ? "" : "disabled"} ${k === "psicologia" ? "selected" : ""}>${v.label}${v.enabled ? "" : " (em breve)"}</option>`,
      )
      .join("");
  $("#app").innerHTML =
    `<div class="auth"><section class="auth-art"><div class="brand"><span class="brand-mark">Ψ</span><div><strong>Psicologia</strong><small>Espaço de cuidado</small></div></div><div class="auth-caption"><h2>Mais presença.<br>Espaço para cuidar.</h2><p>Seu consultório, organizado no seu ritmo.</p></div></section><section class="auth-form"><div class="auth-inner"><div class="eyebrow">Seu espaço profissional</div><h1>${creating ? (hasSpaces ? "Um novo espaço,<br>com senha própria." : "Um novo espaço<br>para o seu consultório.") : "Bem-vindo de volta."}</h1><p class="muted">${creating ? "Cada espaço pertence a um único profissional e não compartilha nenhum dado com os outros: nem cadastro, nem agenda, nem financeiro." : "Digite a sua senha. O app abre o espaço que ela destrava neste aparelho."}</p><form data-form="${creating ? "setup" : "unlock"}"><div class="fields">${creating ? `<label>Tipo de espaço<select name="kind">${kinds}</select></label>` + field("Seu nome profissional", "name", "", "text", 'required maxlength="100"') + field("Registro no conselho (CRP) — opcional agora", "crp", "", "text", 'maxlength="30"') : ""}<label>Senha<div class="password"><input name="password" type="password" required minlength="10" autocomplete="${creating ? "new-password" : "current-password"}"><button type="button" data-action="eye" aria-label="Mostrar senha">${icon("eye")}</button></div></label>${creating ? field("Confirmar senha", "confirm", "", "password", 'required minlength="10" autocomplete="new-password"') + `<p class="password-tip">Mínimo de 10 caracteres. Guarde sua senha: não existe recuperação por e-mail.${hasSpaces ? " Use uma senha diferente da dos outros espaços deste aparelho." : ""}</p>` : ""}</div><div class="error" role="alert"></div><button class="btn" type="submit">${icon("lock")}${creating ? "Criar espaço local" : "Abrir meu espaço"}</button></form>${hasSpaces ? `<div class="actions" style="margin-top:14px">${creating ? btn("← Voltar para entrar", "auth-back", "", "secondary small") : btn("Criar outro espaço (outro profissional)", "auth-new", "", "secondary small")}</div>` : ""}<div class="divider">ou</div>${btn("Explorar demonstração " + icon("arrow"), "demo", "", "secondary")}<div class="auth-footer">${icon("shield")} Dados locais neste navegador. Nenhum cadastro ou serviço pago obrigatório.<div class="actions" style="margin-top:15px">${btn("Restaurar backup", "restore-auth", "", "secondary small")}</div><p class="form-note" style="margin-top:15px">Versão ${VERSION} • Valide a rotina com dados fictícios antes do uso clínico.</p></div></div></section></div>`;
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
    parts = hash.split("/"),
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
              : page === "assistant"
                ? renderAI()
                : page === "settings"
                  ? settingsPage()
                  : homePage();
  } catch (e) {
    content = empty("Não foi possível abrir esta tela.", "Volte ao início e tente novamente.");
    console.error(e);
  }
  $("#app").innerHTML =
    `<div class="shell"><aside class="sidebar"><div class="brand"><span class="brand-mark">Ψ</span><div><strong>Psicologia</strong><small>Meu consultório</small></div></div><div class="space-badge" title="Cada espaço é de um único profissional">${icon("shield")}<span>Espaço de ${esc(SPACE_KINDS[state.profile.kind || "psicologia"].label)}</span></div><div class="nav-label">ESPAÇO DE TRABALHO</div><nav class="nav">${routes.map(([r, i, t]) => `<button data-nav="${r}" class="${r === page ? "active" : ""}">${icon(i)}${t}</button>`).join("")}</nav><div class="sidebar-bottom">${btn(icon("help") + "Tutorial guiado", "tour-menu", "", "secondary tour-btn")}<div class="local-card">${icon("shield")}<strong>${demo ? "Modo demonstração" : "Espaço local protegido"}</strong>${demo ? "Pacientes e valores fictícios." : "Faça backups para proteger a continuidade do seu trabalho."}</div>${btn(icon("logout") + (demo ? "Sair da demonstração" : "Bloquear espaço"), "lock", "", "secondary")}<div class="small" style="text-align:center;color:#a7baad;margin-top:16px;font-size:11px">VERSÃO ${VERSION}</div></div></aside><div class="workspace"><header class="topbar"><div class="crumb">Meu consultório <span style="padding:0 10px;color:#b9c0b1">/</span> <b>${label}</b></div><div class="profile"><div><b>${esc(state.profile.name || "Profissional")}</b><small>${esc(state.profile.crp || "Configure seu CRP")}</small></div><span class="avatar">${initials(state.profile.name) || "Ψ"}</span>${btn(icon("lock"), "lock", 'aria-label="Bloquear espaço"', "secondary small")}</div></header>${demo ? '<div class="demo-bar"><span>DEMONSTRAÇÃO • dados fictícios, alterações temporárias</span><span><button data-action="tour-menu">Tutorial</button> <button data-action="lock">Criar meu espaço</button></span></div>' : ""}<main class="content">${content}</main><button class="create-fab" data-action="quick-menu" aria-label="Criar: abrir atalhos">${icon("plus")}<span>Criar</span></button></div><nav class="mobile-nav">${[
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
