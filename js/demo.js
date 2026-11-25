"use strict";
// ===========================================================================
// demo.js — dados fictícios da demonstração
// Nada disso é gravado: a demonstração vive só em memória.
// ===========================================================================
function makeDemo() {
  const d = blank();
  d.profile = { name: "Marina Oliveira", crp: "Demonstração", city: "São Paulo", email: "", kind: "psicologia", document: "52998224725", address: "Rua Exemplo, 100 — demonstração" };
  const people = [
    ["Ana Luiza Martins", "AL", "Em acompanhamento", "1994-04-17"],
    ["Rafael Mendes", "RM", "Em acompanhamento", "1988-09-02"],
    ["Beatriz Costa", "BC", "Em avaliação", "2001-11-23"],
    ["Lucas Ferreira", "LF", "Em acompanhamento", "1996-02-10"],
    ["Helena Rodrigues", "HR", "Pausa", "1979-06-14"],
    ["Pedro Almeida", "PA", "Alta", "1990-12-07"],
  ];
  d.patients = people.map(([name, id, status, birth]) => ({
    id,
    name,
    status,
    birth,
    phone: "",
    email: "",
    occupation: "",
    guardian: "",
    emergency: "",
    address: "",
    createdAt: now(),
    cpf: id === "AL" ? "11144477735" : "",
    anamnesis:
      "Exemplo fictício: procura acompanhamento para compreender melhor sua rotina e seus objetivos pessoais.",
    plan: "Revisar objetivos de acompanhamento com a pessoa atendida.",
    medications: "Não informado.",
    consents: [],
  }));
  d.appointments = [
    ["AL", "09:00"],
    ["RM", "10:30"],
    ["BC", "14:00"],
    ["LF", "16:00"],
  ].map(([patientId, time], i) => ({
    id: "a" + i,
    patientId,
    date: today(),
    time,
    duration: 50,
    mode: i === 1 ? "Online" : "Presencial",
    status: i === 0 ? "Concluído" : i === 1 ? "Confirmado" : "Agendado",
    note: "",
  }));
  // Pacote fictício de 4 sessões para Ana Luiza: a de hoje já concluída e três semanais agendadas.
  const plus = (days) => {
    const x = new Date();
    x.setDate(x.getDate() + days);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  };
  d.appointments[0].packageId = "k1";
  d.appointments.push(
    ...[7, 14, 21].map((n, i) => ({ id: "a1" + i, patientId: "AL", date: plus(n), time: "09:00", duration: 50, mode: "Presencial", status: "Agendado", note: "", packageId: "k1" })),
  );
  d.packages = [{ id: "k1", patientId: "AL", name: "Pacote de 4 sessões", sessions: 4, amount: 64000, faltaConsome: false, status: "Ativo", chargeId: "cpk", createdAt: now() }];
  d.notes = [
    {
      id: "n1",
      patientId: "AL",
      date: today(),
      status: "Finalizado",
      theme: "Organização da rotina",
      report: "Relatou interesse em reservar mais tempo para atividades pessoais.",
      intervention: "Exploração dos objetivos relatados e das possibilidades de organização da semana.",
      plan: "Retomar o tema no próximo encontro.",
      author: "Marina Oliveira • demonstração",
      createdAt: now(),
      finalizedAt: now(),
    },
  ];
  d.charges = d.patients
    .slice(0, 4)
    .map((p, i) => ({
      id: "c" + i,
      patientId: p.id,
      date: today(),
      description: "Sessão individual",
      amount: 18000,
      payments: i < 2 ? [{ id: uid(), amount: 18000, date: today(), method: "Pix" }] : [],
    }));
  d.charges.push({ id: "cpk", patientId: "AL", date: today(), description: "Pacote de 4 sessões · 4 sessão(ões)", amount: 64000, payments: [{ id: "pk1", amount: 32000, date: today(), method: "Pix" }], packageId: "k1" });
  d.privateNotes = [{ id: "pn1", patientId: "AL", noteId: "n1", date: today(), text: "Exemplo fictício de anotação pessoal: impressões do profissional que não fazem parte do registro documental.", createdAt: now(), updatedAt: now() }];
  d.expenses = [
    {
      id: "e1",
      date: today(),
      description: "Sala de atendimento — exemplo",
      category: "Consultório",
      amount: 12000,
    },
  ];
  return d;
}
