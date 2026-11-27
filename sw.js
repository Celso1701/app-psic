'use strict';
// Cache do "casco" do app (arquivos públicos). Não guarda dados de pacientes.
// Ao publicar uma nova versão: troque o número em CACHE e confira a lista FILES.
const CACHE = 'psicologia-shell-1.07.1';
const FILES = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/core.js', './js/vault.js', './js/demo.js', './js/shell.js', './js/pages.js', './js/forms.js',
  './js/documents.js', './js/finance2.js', './js/records.js', './js/packages.js', './js/psiquiatria.js', './js/guideddocs.js', './js/media.js', './js/backup.js',
  './js/tutorial.js', './js/actions.js', './js/devpanel.js', './js/boot.js',
  './assets/icon-180.png', './assets/icon-192.png', './assets/icon-512.png', './assets/favicon-64.png', './assets/logo.png', './assets/logo-mark.png',
  './assets/equilibrio.jpg', './assets/acolhimento.jpg', './assets/conexoes.jpg', './assets/ideias.jpg', './assets/conhecimento.jpg'
];
self.addEventListener('install', (e) => {
  // cache: 'reload' evita copiar do cache HTTP do navegador uma versão antiga dos arquivos.
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' }))))));
});
self.addEventListener('activate', (e) => {
  // Remove só versões antigas do cache de interface; nunca toca no banco de dados do app.
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith('psicologia-shell-') && k !== CACHE).map((k) => caches.delete(k)))));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const allowed = FILES.map((p) => new URL(p, self.registration.scope).href);
  if (!allowed.includes(u.href.split('#')[0])) return;
  e.respondWith(caches.match(e.request).then((cached) => cached || fetch(e.request)));
});
