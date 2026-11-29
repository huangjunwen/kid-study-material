/* 猪小嘻的学习资料 - Service Worker
 * 更新内容时：把 VERSION 改成新值（如 v2），部署后客户端会自动换新版并刷新 */
const VERSION = 'v9';
const CACHE = 'kidstudy-' + VERSION;

const PRECACHE = [
  './',
  'index.html',
  'gaosi/',
  'gaosi/index.html',
  'gaosi/3b/',
  'gaosi/3b/index.html',
  'gaosi/3b/ch02/',
  'gaosi/3b/ch02/index.html',
  'gaosi/3b/ch02/lesson.html',
  'gaosi/3b/ch02/ex1.html',
  'gaosi/3b/ch02/ex2.html',
  'gaosi/3b/ch02/ex3.html',
  'gaosi/3b/ch02/ex4.html',
  'gaosi/3b/ch02/ex5.html',
  'gaosi/3b/ch02/ex6.html',
  'gaosi/3b/ch02/practice.html',
  'gaosi/3b/ch02/homework.html',
  'english/',
  'english/index.html',
  'english/sesame/',
  'english/sesame/index.html',
  'english/sesame/game.css',
  'english/sesame/words.js',
  'english/sesame/engine.js',
  'english/sesame/game.js',
  'english/sesame/img/cap.svg',
  'english/sesame/img/crown.svg',
  'english/sesame/img/feast.svg',
  'english/sesame/img/gift.svg',
  'english/sesame/img/millet.svg',
  'english/sesame/img/mop.svg',
  'english/sesame/img/poop.svg',
  'english/sesame/img/robot.svg',
  'english/sesame/img/salad.svg',
  'english/sesame/img/seed.svg',
  'english/sesame/img/tissue.svg',
  'english/sesame/img/tophat.svg',
  'english/sesame/img/ui-eye.svg',
  'english/sesame/img/ui-speaker.svg',
  'english/sesame/img/wand.svg',
  'english/sesame/img/LICENSE',
  'english/sesame/img/pic/airport.svg',
  'english/sesame/img/pic/chameleon.svg',
  'english/sesame/img/pic/desert.svg',
  'english/sesame/img/pic/dinosaur.svg',
  'english/sesame/img/pic/electric.svg',
  'english/sesame/img/pic/embarrassed.svg',
  'english/sesame/img/pic/experiment.svg',
  'english/sesame/img/pic/flamingo.svg',
  'english/sesame/img/pic/fog.svg',
  'english/sesame/img/pic/hedgehog.svg',
  'english/sesame/img/pic/hotel.svg',
  'english/sesame/img/pic/internet.svg',
  'english/sesame/img/pic/invention.svg',
  'english/sesame/img/pic/island.svg',
  'english/sesame/img/pic/keyboard.svg',
  'english/sesame/img/pic/lazy.svg',
  'english/sesame/img/pic/lightning.svg',
  'english/sesame/img/pic/luggage.svg',
  'english/sesame/img/pic/message.svg',
  'english/sesame/img/pic/museum.svg',
  'english/sesame/img/pic/nervous.svg',
  'english/sesame/img/pic/octopus.svg',
  'english/sesame/img/pic/owl.svg',
  'english/sesame/img/pic/passport.svg',
  'english/sesame/img/pic/password.svg',
  'english/sesame/img/pic/peacock.svg',
  'english/sesame/img/pic/rainbow.svg',
  'english/sesame/img/pic/schedule.svg',
  'english/sesame/img/pic/screen.svg',
  'english/sesame/img/pic/shark.svg',
  'english/sesame/img/pic/squirrel.svg',
  'english/sesame/img/pic/subway.svg',
  'english/sesame/img/pic/sunset.svg',
  'english/sesame/img/pic/thunder.svg',
  'english/sesame/img/pic/traffic.svg',
  'english/sesame/img/pic/volcano.svg',
  'english/sesame/img/sesame/front-a.webp',
  'english/sesame/img/sesame/front-b.webp',
  'english/sesame/img/sesame/front-open.webp',
  'english/sesame/img/sesame/side-r-a.webp',
  'english/sesame/img/sesame/side-r-b.webp',
  'english/sesame/img/sesame/side-r-c.webp',
  'english/sesame/img/sesame/side-l-a.webp',
  'english/sesame/img/sesame/side-l-b.webp',
  'english/sesame/img/sesame/side-l-c.webp',
  'english/sesame/img/sesame/fly-a.webp',
  'english/sesame/img/sesame/fly-b.webp',
  'english/sesame/img/sesame/fly-c.webp',
  'english/sesame/img/sesame/back-a.webp',
  'english/sesame/img/sesame/back-b.webp',
  'english/sesame/img/sesame/back-open.webp',
  'assets/style.css',
  'assets/app.js',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/touch.png',
  'manifest.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const accept = req.headers.get('accept') || '';
  const isNav = req.mode === 'navigate' || accept.includes('text/html');

  if (isNav) {
    // 页面：网络优先，保证有网时永远是最新内容；断网回退缓存
    e.respondWith(
      fetch(req).then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return resp;
      }).catch(() =>
        caches.match(req, { ignoreSearch: true }).then((h) => h || caches.match('./'))
      )
    );
  } else {
    // 静态资源：缓存优先，后台静默更新（stale-while-revalidate）
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req).then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return resp;
        }).catch(() => hit);
        return hit || net;
      })
    );
  }
});
