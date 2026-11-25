"use strict";
// ===========================================================================
// packages.js — pacotes de sessões
// Um pacote (`packages`) reúne N sessões por um valor combinado. Ele se liga à agenda
// (`appointment.packageId`) e ao financeiro (`charge.packageId`). O contador "sessão 3 de 4"
// é calculado a partir da agenda; nada é duplicado.
// Regra de contagem: sessões canceladas não consomem o pacote; falta consome apenas se o
// pacote foi criado com essa opção.
// ===========================================================================
const pkgBy = (id) => state.packages.find((k) => k.id === id);
const byDateTime = (a, b) => (a.date + a.time + a.id).localeCompare(b.date + b.time + b.id);

/** Este atendimento conta como sessão do pacote? */
function pkgConsumes(k, a) {
  if (a.status === "Cancelado") return false;
  if (a.status === "Faltou") return !!k.faltaConsome;
  return true;
}

/** Situação calculada: realizadas, agendadas, ainda livres. `list` permite simular a agenda. */
function pkgInfo(k, list = state.appointments) {
  const aps = list.filter((a) => a.packageId === k.id && pkgConsumes(k, a)).sort(byDateTime),
    used = aps.filter((a) => a.status === "Concluído" || a.status === "Faltou").length;
  return {
    aps,
    used,
    scheduled: aps.length - used,
    free: Math.max(0, k.sessions - aps.length),
    left: Math.max(0, k.sessions - used),
    done: used >= k.sessions,
  };
}

/** "Sessão 3 de 4" para o atendimento, ou "" quando não pertence a um pacote ou não conta nele. */
function pkgLabel(a) {
  const k = a.packageId && pkgBy(a.packageId);
  if (!k || !pkgConsumes(k, a)) return "";
  const i = pkgInfo(k).aps.findIndex((x) => x.id === a.id);
  return i < 0 ? "" : `Sessão ${i + 1} de ${k.sessions}`;
}

function pkgStatusLabel(k) {
  return k.status === "Encerrado" ? "Encerrado" : pkgInfo(k).done ? "Concluído" : "Ativo";
}

/** Campo "Pacote" do formulário de atendimento, para o paciente informado. */
function pkgSelect(patientId, current = "") {
  const opts = state.packages
    .filter((k) => k.patientId === patientId && (k.status === "Ativo" || k.id === current))
    .map((k) => {
      const i = pkgInfo(k);
      return [k.id, `${k.name} · ${i.used} de ${k.sessions} realizadas${i.free ? "" : " · completo"}`];
    });
  return select("Pacote de sessões", "packageId", [["", "Sem pacote"], ...opts], current);
}

function packageForm(patientId) {
  if (!state.patients.length) {
    toast("Cadastre um paciente primeiro.");
    patientForm();
    return;
  }
  modal(
    "Novo pacote de sessões",
    `<div class="fields">${patientSelect(patientId)}${field("Nome do pacote", "name", "Pacote de 4 sessões", "text", 'required maxlength="120"')}${field("Quantidade de sessões", "sessions", 4, "number", 'required min="1" max="60" step="1"')}${field("Valor total (R$)", "amount", "", "number", 'required min="0.01" step="0.01"')}${select("Falta sem aviso", "falta", [["nao", "Não consome sessão do pacote"], ["sim", "Consome uma sessão do pacote"]], "nao")}<label class="check full"><input type="checkbox" name="createCharge" checked><span>Criar o recebível do pacote no Financeiro (um lançamento com o valor total)</span></label>${field("Vencimento do recebível", "dueDate", today(), "date", "required")}<label class="check full"><input type="checkbox" name="schedule"><span>Já agendar as sessões, uma por semana, a partir da data abaixo</span></label>${field("Primeira sessão", "startDate", selectedDay, "date", "required")}${field("Horário", "time", "09:00", "time", "required")}${field("Duração em minutos", "duration", 50, "number", 'required min="10" max="240" step="5"')}${select("Modalidade", "mode", ["Presencial", "Online"])}</div><p class="form-note layout-end">A agenda e o financeiro continuam sendo os registros de cada sessão e de cada pagamento. O pacote só os reúne.</p>`,
    "package",
    "Criar pacote",
  );
}

function packagesPage(id) {
  const list = state.packages.filter((k) => k.patientId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return `<div class="section-head"><h2>Pacotes de sessões</h2>${btn(icon("plus") + "Novo pacote", "package", `data-patient="${id}"`)}</div>${list.length ? list.map(packageCard).join("") : empty("Nenhum pacote.", "Crie um pacote para acompanhar “sessão 3 de 4” e o pagamento.", "package")}`;
}

function packageCard(k) {
  const i = pkgInfo(k),
    c = k.chargeId && state.charges.find((x) => x.id === k.chargeId),
    pct = Math.min(100, Math.round((i.used / k.sessions) * 100));
  return `<article class="card layout-end package-card"><header class="section-head"><div><b>${esc(k.name)}</b><div class="small muted">${k.sessions} sessões · ${money(k.amount)}</div></div><span class="chip ${pkgStatusLabel(k) === "Ativo" ? "" : "gray"}">${pkgStatusLabel(k)}</span></header><div class="bar" role="img" aria-label="${i.used} de ${k.sessions} sessões realizadas"><span style="width:${pct}%"></span></div><p class="small"><b>${i.used} de ${k.sessions}</b> realizadas · ${i.scheduled} agendada(s) · ${i.free} ainda sem horário</p>${c ? `<p class="small">${balance(c) === 0 ? "Pagamento quitado." : "Saldo a receber: <b>" + money(balance(c)) + "</b> de " + money(c.amount)}</p>` : '<p class="small muted">Sem recebível vinculado.</p>'}${i.aps.length ? `<div class="pkg-sessions">${i.aps.map((a, n) => `<span class="chip gray">${n + 1} · ${fmt(a.date)} ${esc(a.time)} · ${esc(a.status)}</span>`).join("")}</div>` : ""}<div class="actions">${k.status === "Ativo" && i.free ? btn(icon("calendar") + "Agendar sessão do pacote", "appointment", `data-patient="${k.patientId}" data-package="${k.id}"`, "secondary small") : ""}${c && balance(c) > 0 ? btn("Receber", "payment", `data-id="${c.id}"`, "small") : ""}${btn(k.status === "Ativo" ? "Encerrar pacote" : "Reabrir pacote", "toggle-package", `data-id="${k.id}"`, "secondary small")}</div></article>`;
}

/** Pacotes ativos com uma sessão (ou nenhuma) por realizar, para a visão geral. */
const lowPackages = () =>
  state.packages.filter((k) => {
    const i = pkgInfo(k);
    return k.status === "Ativo" && !i.done && i.left <= 1;
  });

function lowPackagesModal() {
  modal(
    "Pacotes perto do fim",
    lowPackages()
      .map((k) => {
        const i = pkgInfo(k);
        return `<div class="setting-row"><div><b>${esc(pName(k.patientId))}</b><p>${esc(k.name)} · ${i.used} de ${k.sessions} realizadas</p></div>${btn("Abrir pacotes", "open-packages", `data-patient="${k.patientId}"`, "secondary small")}</div>`;
      })
      .join(""),
  );
}

/** Resumo dos pacotes ativos de todos os pacientes, para a tela Financeiro. */
function packagesSummary() {
  const list = state.packages.filter((k) => k.status === "Ativo" && !pkgInfo(k).done);
  return `<section class="card layout-end pkg-summary"><div class="section-head"><h2>Pacotes em andamento</h2><span class="chip gray">${list.length}</span></div>${list.length ? list.map((k) => { const i = pkgInfo(k), c = k.chargeId && state.charges.find((x) => x.id === k.chargeId); return `<div class="appointment"><div class="info"><b>${esc(pName(k.patientId))}</b><small>${esc(k.name)} · ${i.used} de ${k.sessions} realizadas${c ? " · " + (balance(c) === 0 ? "quitado" : "saldo " + money(balance(c))) : ""}</small></div>${btn(icon("arrow"), "open-packages", `data-patient="${k.patientId}" aria-label="Abrir pacotes de ${esc(pName(k.patientId))}"`, "secondary small")}</div>`; }).join("") : empty("Nenhum pacote em andamento.", "Crie um pacote na ficha do paciente ou pelo botão Pacote.", "package")}</section>`;
}

Object.assign(ACTIONS, {
  package: (b) => packageForm(b.dataset.patient),
  "low-packages": () => lowPackagesModal(),
  "open-packages"(b) {
    closeModal();
    navTo("patients/" + b.dataset.patient + "/packages");
  },
  async "toggle-package"(b) {
    const k = pkgBy(b.dataset.id),
      closing = k.status === "Ativo";
    if (closing && !confirm("Encerrar este pacote? Sessões já agendadas continuam na agenda.")) return;
    await commit(
      (d) => {
        d.packages.find((x) => x.id === k.id).status = closing ? "Encerrado" : "Ativo";
      },
      closing ? "Pacote encerrado" : "Pacote reaberto",
      k.id,
    );
  },
});

Object.assign(SUBMITS, {
  async package(v) {
    if (!pBy(v.patientId)) throw Error("Selecione um paciente.");
    const name = v.name.trim(),
      sessions = Number(v.sessions);
    if (!name) throw Error("Dê um nome ao pacote.");
    if (!Number.isInteger(sessions) || sessions < 1 || sessions > 60) throw Error("Informe de 1 a 60 sessões.");
    const total = amount(v.amount),
      id = uid(),
      chargeId = v.createCharge === "on" ? uid() : "",
      k = { id, patientId: v.patientId, name, sessions, amount: total, faltaConsome: v.falta === "sim", status: "Ativo", chargeId, createdAt: now() };
    let appts = [];
    if (v.schedule === "on") {
      const duration = Number(v.duration);
      if (!Number.isInteger(duration) || duration < 10 || duration > 240) throw Error("Duração inválida.");
      if (Number(v.time.slice(0, 2)) * 60 + Number(v.time.slice(3)) + duration > 1440)
        throw Error("O atendimento deve terminar no mesmo dia.");
      appts = Array.from({ length: sessions }, (_, i) => {
        const date = new Date(v.startDate + "T12:00:00");
        date.setDate(date.getDate() + 7 * i);
        return {
          id: uid(),
          patientId: v.patientId,
          date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
          time: v.time,
          duration,
          mode: v.mode,
          status: "Agendado",
          note: "",
          packageId: id,
        };
      });
      for (const a of appts)
        if (state.appointments.some((b) => overlaps(a, b)))
          throw Error("Há conflito de horário em " + fmt(a.date) + ". Escolha outro horário inicial.");
    }
    await commit(
      (d) => {
        d.packages.push(k);
        if (chargeId)
          d.charges.push({
            id: chargeId,
            patientId: v.patientId,
            date: v.dueDate,
            description: `${name} · ${sessions} sessão(ões)`,
            amount: total,
            payments: [],
            packageId: id,
          });
        d.appointments.push(...appts);
      },
      "Pacote de sessões criado",
      id,
    );
    closeModal();
    if (appts.length) {
      selectedDay = appts[0].date;
      calendarMonth = selectedDay.slice(0, 7);
    }
    navTo("patients/" + v.patientId + "/packages");
    toast("Pacote criado.");
  },
});
