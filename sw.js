/* Buen Plato · service worker
   Guarda la app en el teléfono para que abra sin internet.
   Si cambias index.html, súbele el número a VERSION para que
   el teléfono se traiga la versión nueva. */

const VERSION = 'buenplato-v7';
// Todas las apps de urouno.github.io comparten el mismo espacio para sus copias.
// Aquí solo se borran las de esta app, también las de cuando se llamaba de otra forma.
const MIAS = /^(buenplato|alimentacion|mi-dia)-/;
const ARCHIVOS = [
  './',
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' }))))   // directo de la red: la copia es la versión nueva
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())   // si falla un archivo, igual instala
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => MIAS.test(k) && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const ESPERA = 3000;   // con mala señal, a los 3 segundos abre la copia guardada

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;            // los POST van directo a Apps Script

  // Nunca guardes en caché las respuestas de Google: siempre datos frescos,
  // y si no hay red, que falle rápido para que la app use lo del teléfono.
  if (new URL(req.url).hostname.indexOf('google.com') !== -1) return;

  const esApp = req.mode === 'navigate';
  const sirve = res => res.ok || res.type === 'opaque';   // «opaque»: la letra de Google, que no deja ver su estado

  // Se pide a la red y se guarda lo que llegue bien, aunque ya se haya abierto la copia:
  // así la siguiente vez ya está la versión nueva.
  const red = fetch(req);
  e.waitUntil(red.then(res => {
    if (!sirve(res)) return;
    const copia = res.clone();
    return caches.open(VERSION).then(c => c.put(req, copia));
  }).catch(() => {}));

  e.respondWith((async () => {
    const guardada = await caches.match(req) || (esApp ? await caches.match('./index.html') : undefined);
    if (guardada && !esApp) return guardada;   // letra e íconos: la copia de inmediato
    if (!guardada && esApp) return red;        // primera vez: no hay copia, toca esperar
    // La app: primero la red, ya descargada completa. Si falla, se corta, contesta mal o tarda, la copia guardada.
    const completa = red.then(res => res.clone().arrayBuffer().then(() => res)).catch(() => null);
    const tarde = new Promise(r => setTimeout(r, ESPERA));
    const res = await Promise.race([completa, tarde]);
    return res && (sirve(res) || !guardada) ? res : guardada || Response.error();
  })());
});
