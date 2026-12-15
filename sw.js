// CRT 39 GitHub Pages
const BUILD = 'd3e4e300e0e8ad33179badf8';
const FILES = {
  "index.html": "sha256-NEwtL/b9B+RQv37qCS0mmE02200HM7xaoUSQOXPfP3Q=",
  "manifest.webmanifest": "sha256-dVyiVdLaofsCh2Tg5kjikYMe9bGIW6VoGsPLagjtvh8=",
  "app.css": "sha256-LY5ZUY2fcf8XHc9vT1BqRtLI1EmFaAsg3kcvtmN0lWI=",
  "auth.css": "sha256-rAi8B4ATfDL0kC1YuO7fIt/CYhE9earlFJHBJfsP2iY=",
  "executive.css": "sha256-WGipXTnQfBVhJAcUxeF3y3TG5QWwvjlTnngAxICD7is=",
  "history.css": "sha256-n/VjMv+0VzmU43Y4PKJnVhYg3yCZhfZ0M7UKGWSlpQU=",
  "memory.css": "sha256-PSuvnEVnGuM9oMBC1/Gxf6wxvdeL30n2h0skJZHSINY=",
  "mode.css": "sha256-PvPJ3pvu1rFNStNH7tRwvLY4nyvLI898YQG46AhGPJc=",
  "number-search.css": "sha256-XvM8lz8LFkRQbZGSkZ9ED2WXOtPVyQNMsHDHM+aU59A=",
  "reaction.css": "sha256-YTk2DQiT/9ZTe30b/0M8h4CEdlWl0eUdDhUZEIQZ6sU=",
  "scanning.css": "sha256-4nqO8R6yY7kFmvRn+WffaLPHIc2M0b1ucaB8AvvOwZU=",
  "spatial.css": "sha256-1kW6eURo0BLzSNxxGQh6sAeM0DJ9KSSlNEna6C2Lpw0=",
  "storage.css": "sha256-dFRcf78X2zyU0D+tloLRYnGGbGfPcnBpk3dvkstA//0=",
  "tablet.css": "sha256-Lmp+H95CKNDKVMs45PGa3ihM9GMLMZkPqCvGcK+EASY=",
  "trends.css": "sha256-DtQ8qRZb3rXIO87eS/+P3nA4NPhbdAVt2+ulhIbdLqA=",
  "crt-180.png": "sha256-o3TTjuGbgktW3YzKeqCBYBrg2aH6M3lfdNu/Z+n7qYs=",
  "crt-192.png": "sha256-RQgr3azn2KpAaRgzRQD6hGa0jOVH5y8Vh7+W8hnKxmk=",
  "crt-512.png": "sha256-wH7doanWvpj9gNiVoepNGXtHWbkSQH0PHmjxg5dqWmU=",
  "app.js": "sha256-2D9CBUHgGHhBoaHOluBjbB7VvMmPjLskc4u0TDSREjg=",
  "auth.js": "sha256-vAYTZxTQ+0f3HlCFqBkevCaXqAtINRFL4NAH50+ojDg=",
  "categories.js": "sha256-KXJxzYYNbwTHUiM3ijwAJudT/zWrqO65VL9OyS8G8RY=",
  "executive-rounds.js": "sha256-/UQpXMY90ygRLrIT4gZq4dImCHTQoAA2XBbMh/NNj9g=",
  "memory-rounds.js": "sha256-fa6AWfgIQvs9/bMfxOuNoQsRCBh2rzadl9GoyhV+J7E=",
  "search-tasks.js": "sha256-NOzkzvpCo+7/ozNnPk/srlVH0sBpkUhXkmXtrdVVb6s=",
  "difficulty.js": "sha256-akZ6XhY4bAdY4tC3bHaCiKpIZgFH9BIPl+Tuqq7NQZU=",
  "csv.js": "sha256-MxbtDcff/cOmMqR/XkdDpoYGzBJhI+7muvZosaNQA7o=",
  "pdf.js": "sha256-sbTB5gJmOSPM2ZxTjFBwj8JiNjpfz4RJ8Jazqfevh9E=",
  "reports.js": "sha256-OTANCYvXPo0HItS8xPFLC+ku+xrcULEXGq5Bf/H1LAQ=",
  "mode.js": "sha256-wAr0PIouLTb8358mgfgb/LoSRLcZVJYLZHv3A9qwNF8=",
  "purpose.js": "sha256-35EfLT+ChzBlxGPAwsisKKQ886KGApsV8bhgIvKIVcs=",
  "pwa.js": "sha256-SDeonMBwn2Y+BBp6mBftG4MnPec7MJSPiteOiieiKLw=",
  "executive-measures.js": "sha256-l5IVQiIDhz8E6O8b8wjlGEqEG543yTJ1zeiHytBKRjU=",
  "memory-measures.js": "sha256-lDfUAIVglO5XxzgFuJI/Cy5XrSEXBxdpSVHAhgii8TE=",
  "reaction-measures.js": "sha256-HsoZsDELlmuIVwFeMoRjfAp4EXvPafpIaclmGFYv6S8=",
  "reaction-results.js": "sha256-oYdZbdZhWMDHZYc9FKvmWqN5Fx6khDy8QmjxBeWiCz8=",
  "search-measures.js": "sha256-QMaE2ACBRixSspDgB9pt2vT4IOMnlebmWFmCGTzawKM=",
  "search-results.js": "sha256-wB8WH+10A94xPX5NSDWRjkdNFLcJUe3hHNHH1RnKdtM=",
  "spatial.js": "sha256-F3proAqUxf+fxITgYEe754gvO2csLUXl3ElAl5uADMg=",
  "trend-data.js": "sha256-RqWe90rux3O4ycbxaaDdDxYqnUr8WhGHT1s44lB6tpA=",
  "trends.js": "sha256-JKZ7jdaQXa6lxMPHagif9pth14DIrRE7JeFJY0xPlQE=",
  "settings.js": "sha256-Hr/06GM2AIj3X+Kba+5qCDgcJNAnGSaE4bK2ftGasIE=",
  "backup-crypto.js": "sha256-8NXjXmFUY/cn0Xdy82YOchEPeZPIcAGPWk7g1edjruw=",
  "backup.js": "sha256-hUb+RD9mEp7BZtXla1FfK1p32Yv1a4E+0krS/wnikiU=",
  "credentials.js": "sha256-MryS/ARN5jjm6c4Vi/jWjENHfHY2KXb5fXAg9fwnN6k=",
  "database.js": "sha256-P1lBzwFTBu4jPZAXaJHFzM1No4cuGpNlciQDv5ueBJU=",
  "history.js": "sha256-V9/en3nKK7C3VTdbZKzAFngei5QKvVEAr5UTj4mhvZ0=",
  "status.js": "sha256-gh8ZcmX9jXX/o9fpo1r/gLEXZkdjiHIlLOr7bhr/12A=",
  "vault.js": "sha256-Zf6PWGrkoERXkHypTuDk4OvBzBegN8AFKQ3Hrl/ig5E=",
  "executive.js": "sha256-GqxZSWf6fpIpjTRlMaZ805c+6rWrma6OrrpmxAE/VKU=",
  "memory.js": "sha256-tHJ1QNpr8P9tXFj0NeaPEmAaHZvq3XcA9Gt15OtLEmY=",
  "number-search.js": "sha256-THeS/+niYy4engsZo2QvBQ2C7/QPccL28yd1fHAJJuY=",
  "reaction.js": "sha256-7C3CclPIs7KPR0YK5EKEHsQsLYPF+gl7FPjWQ11loe8=",
  "scanning.js": "sha256-MzCuwRoMWDjQWjqIj0HWPjjQ3dAL8yiT2wm+fPVXGTw=",
  "touch.js": "sha256-5338d7K48tPXL7Vf7lh2VqODYoWBlJZIMv+d+ro1Nos="
};
const scope = self.registration.scope;
const prefix = "crt-shell:" + scope + "|";
const current = prefix + BUILD;
const urls = new Map(Object.entries(FILES).map(([path, integrity]) =>
  [new URL(path, scope).href, integrity]));
const home = new URL("index.html", scope).href;

// Publish only complete, matching releases. Leave the active worker in use during training.
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(current);
    await cache.addAll([...urls].map(([url, integrity]) =>
      new Request(url, {cache:"reload", integrity, redirect:"error"})));
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.allSettled(keys.filter(key => key.startsWith(prefix) && /^[a-f0-9]{24}$/.test(key.slice(prefix.length)) && key !== current)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  url.hash = "";
  if (req.mode === "navigate") url.search = "";
  const key = url.href === scope ? home : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(current);
    const hit = await cache.match(key, {ignoreVary:true});
    if (hit && await valid(hit.clone(),urls.get(key))) return hit;
    const response = await fetch(key, {cache:"reload", integrity:urls.get(key), redirect:"error"});
    if (response.ok) await cache.put(key, response.clone()).catch(() => {});
    return response;
  })());
});
// Only the static release list is read or repaired. Never scan patient storage.
async function valid(response, integrity) {
  if (!response?.ok) return false;
  try {
    const hash = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
    return "sha256-" + btoa(String.fromCharCode(...new Uint8Array(hash))) === integrity;
  } catch { return false; }
}

async function verify(repair) {
  const cache = await caches.open(current);
  let missing = 0;
  for (const [url, integrity] of urls) {
    try {
      if (await valid(await cache.match(url,{ignoreVary:true}),integrity)) continue;
      if (repair) {
        const res = await fetch(url,{cache:"reload",integrity,redirect:"error"});
        if (await valid(res.clone(),integrity)) {
          await cache.put(url,res);
          if (await valid(await cache.match(url,{ignoreVary:true}),integrity)) continue;
        }
      }
    } catch { /* Keep the other files available. */ }
    missing++;
  }
  return {missing,total:urls.size,build:BUILD};
}

self.addEventListener("message", event => {
  const port = event.ports[0];
  if (!port || !["crt-check","crt-verify","crt-repair"].includes(event.data)) return;
  event.waitUntil(verify(event.data === "crt-repair").then(
    result => port.postMessage(event.data === "crt-check" ? !result.missing : result),
    () => port.postMessage(false)));
});
