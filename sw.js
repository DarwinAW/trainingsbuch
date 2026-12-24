'use strict';
importScripts('js/version.js');

const PREFIX = 'trainingsbuch-';           // andere Apps unter derselben Adresse nicht anrühren
const CACHE = PREFIX + self.APP_VERSION;
const FILES = [
  './', 'manifest.webmanifest',
  'css/fonts.css', 'css/themes.css', 'css/app.css',
  'js/version.js', 'js/theme.js', 'js/app.js', 'js/home.js', 'js/run.js', 'js/timer.js', 'js/edit.js', 'js/hist.js', 'js/poster.js',
  'js/more.js', 'js/archive.js', 'js/model.js', 'js/catalog.js', 'js/store.js', 'js/cloud.js', 'js/sync.js', 'js/i18n.js', 'js/util.js', 'js/ui.js',
  'js/lang/de.js', 'js/lang/en.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'fonts/anton-latin-400-normal.woff2', 'fonts/anton-latin-ext-400-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2',
  'fonts/barlow-condensed-latin-ext-600-normal.woff2', 'fonts/barlow-condensed-latin-ext-700-normal.woff2',
  'fonts/figtree-latin-400-normal.woff2', 'fonts/figtree-latin-600-normal.woff2', 'fonts/figtree-latin-700-normal.woff2',
  'fonts/figtree-latin-ext-400-normal.woff2', 'fonts/figtree-latin-ext-600-normal.woff2', 'fonts/figtree-latin-ext-700-normal.woff2',
];

self.addEventListener('install', e => {
  // Am Browser-Zwischenspeicher vorbei laden, sonst mischen sich alte und neue Dateien.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))));
});

// Erst wenn der Nutzer „Aktualisieren“ antippt, übernimmt die neue Version.
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? self.registration.scope : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(key, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
