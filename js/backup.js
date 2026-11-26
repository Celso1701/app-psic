"use strict";
// ===========================================================================
// backup.js — backup, restauração e senha
// Exportar (.psibak cifrado), restaurar, testar uma cópia sem substituir a base, alterar senha.
// ===========================================================================
function download(name, data, type) {
  const u = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function exportBackup() {
  if (demo) {
    toast("Backups estão disponíveis no espaço protegido, fora da demonstração.");
    return;
  }
  await commit((d) => {
    d.lastBackup = now();
  }, "Backup exportado");
  download("Backup_" + (isPsiq() ? "Psiquiatria" : "Psicologia") + "_" + today() + ".psibak", JSON.stringify(envelope), "application/json");
  toast("Backup exportado. Guarde sua senha e a cópia em local seguro.");
}
function restoreForm(fromAuth = false) {
  modal(
    "Restaurar backup",
    `<p class="small muted">Selecione um arquivo .psibak e informe a senha usada quando ele foi exportado. ${fromAuth ? "Um novo espaço será criado neste navegador." : "Os registros atuais serão substituídos. Exporte seu backup antes de continuar."}</p><input type="hidden" name="fromAuth" value="${fromAuth ? "1" : "0"}"><div class="fields"><label class="full">Arquivo criptografado<input type="file" name="file" accept=".psibak,application/json" required></label>${field("Senha do backup", "password", "", "password", 'required autocomplete="off"')}</div><label class="check layout-end"><input type="checkbox" required><span>Entendo que a restauração substitui os dados locais e confirmei a cópia de segurança quando necessária.</span></label>`,
    "restore",
    "Validar e restaurar",
  );
}

// ---------------------------------------------------------------------------
// Testar cópia, alterar senha: diálogos
// ---------------------------------------------------------------------------
function testBackupForm() {
  modal(
    "Testar restauração da cópia",
    `<p>O arquivo será aberto em memória. Seus pacientes e registros atuais não serão substituídos.</p><div class="fields">${field("Arquivo de backup", "file", "", "file", 'required accept=".psibak,application/json"')}${field("Senha usada nesta cópia", "password", "", "password", "required")}</div>`,
    "test-copy",
    "Testar cópia",
  );
}
function passwordForm() {
  modal(
    "Alterar senha",
    `<div class="fields">${field("Senha atual", "current", "", "password", 'required autocomplete="current-password"')}${field("Nova senha", "password", "", "password", `required minlength="${PASS_MIN}" maxlength="${PASS_MAX}" autocomplete="new-password"`)}${field("Confirme a nova senha", "confirm", "", "password", `required minlength="${PASS_MIN}" maxlength="${PASS_MAX}" autocomplete="new-password"`)}</div><p class="password-tip">${PASS_TIP}</p><p class="small muted layout-end">Backups antigos continuam usando a senha antiga. Exporte uma nova cópia após alterar.</p>`,
    "password",
  );
}

Object.assign(ACTIONS, {
  backup: () => exportBackup(),
  "restore-auth": () => restoreForm(true),
  restore() {
    if (demo) {
      toast("Saia da demonstração para restaurar um backup.");
      return;
    }
    restoreForm(false);
  },
  password() {
    if (demo) {
      toast("Entre em um espaço protegido para alterar a senha.");
      return;
    }
    passwordForm();
  },
  "test-backup": () => testBackupForm(),
});

Object.assign(SUBMITS, {
  /** Restaura um backup .psibak. A senha do backup passa a ser a senha do espaço. */
  async restore(v, f) {
    const file = f.elements.file.files[0];
    if (!file || file.size > 80 * 1024 * 1024) throw Error("Arquivo ausente ou acima de 80 MB.");
    const env = JSON.parse(await file.text());
    if (!validEnv(env)) throw Error("Este não é um backup compatível.");
    const k = await derive(v.password, env.salt, env.iterations);
    let d;
    try {
      d = validateData(await decrypt(env, k));
    } catch {
      throw Error("Senha incorreta, backup inválido ou arquivo danificado. Nenhum dado foi alterado.");
    }
    const fixedKind = deviceKind() || (state && !demo ? state.profile.kind : "");
    if (fixedKind && d.profile.kind !== fixedKind)
      throw Error("Este backup é de outra profissão e não pode ser aberto neste aparelho. Nada foi alterado.");
    if (v.fromAuth === "1" && (await vaultKeys()).length && !ALLOW_MULTI_SPACE)
      throw Error("Este aparelho já tem um espaço. Entre com a senha dele. Nada foi alterado.");
    if (
      !confirm(
        `Restaurar ${d.patients.length} paciente(s), ${d.notes.length} evolução(ões) e ${d.files.length} arquivo(s)?`,
      )
    )
      return;
    // Da tela de senha, a cópia vira um novo espaço; dentro de um espaço, substitui o espaço aberto.
    const fromAuth = v.fromAuth === "1",
      keys = await vaultKeys();
    if (await passwordOpensSpace(v.password, fromAuth ? null : spaceKey))
      throw Error("Esta senha já abre outro espaço neste navegador. Nada foi alterado.");
    const target = fromAuth ? (keys.includes("main") ? "space:" + uid() : "main") : spaceKey,
      expected = fromAuth ? 0 : rev;
    const e = await encrypt(d, k, env.salt, env.iterations);
    rev = await writeVault(e, expected, target);
    envelope = { ...e, rev };
    spaceKey = target;
    hasSpaces = true;
    authMode = "auto";
    state = d;
    key = k;
    demo = false;
    setDeviceKind(d.profile.kind);
    closeModal();
    location.hash = "home";
    render();
    toast("Backup restaurado. A senha é a do backup.");
  },

  async password(v) {
    const prob = passwordProblem(v.password);
    if (prob) throw Error(prob);
    if (v.password !== v.confirm) throw Error("Confira a nova senha e sua confirmação.");
    if (await passwordOpensSpace(v.password, spaceKey))
      throw Error("Esta senha já abre outro espaço neste navegador. Escolha uma senha diferente.");
    const old = await derive(v.current, envelope.salt, envelope.iterations);
    try {
      await decrypt(envelope, old);
    } catch {
      throw Error("Senha atual incorreta.");
    }
    const salt = b64(crypto.getRandomValues(new Uint8Array(16))),
      k = await derive(v.password, salt),
      e = await encrypt(state, k, salt);
    rev = await writeVault(e, rev);
    key = k;
    envelope = { ...e, rev };
    closeModal();
    toast("Senha alterada. Exporte um novo backup.");
  },

  /** Abre a cópia só em memória: confere senha, estrutura e vínculos; não altera a base atual. */
  async "test-copy"(v, f) {
    const file = f.elements.file.files[0];
    if (!file || file.size > 80 * 1024 * 1024) throw Error("Selecione uma cópia de até 80 MB.");
    let restored;
    try {
      const env = JSON.parse(await file.text());
      if (!validEnv(env)) throw Error();
      const k = await derive(v.password, env.salt, env.iterations);
      restored = validateData(await decrypt(env, k));
    } catch {
      throw Error(
        "Teste não concluído: senha incorreta, cópia incompatível ou danificada. A base atual foi preservada.",
      );
    }
    const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const result = {
      at: now(),
      file: file.name,
      sha256: Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join(""),
      patients: restored.patients.length,
      notes: restored.notes.length,
      files: restored.files.length,
    };
    await commit((d) => (d.backupTest = result), "Teste de restauração concluído");
    modal(
      "Cópia verificada",
      `<p>Senha, abertura, estrutura e vínculos verificados em memória.</p><p>${result.patients} pacientes · ${result.notes} evoluções · ${result.files} anexos</p><p>Os registros atuais foram preservados. O resultado se refere somente ao arquivo selecionado.</p><p class="small">Identificação SHA-256: ${esc(result.sha256)}</p>`,
    );
  },
});
