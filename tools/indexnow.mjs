// Tell Bing, Yandex, Seznam, Naver (IndexNow) which pages exist, after a deploy:  npm run indexnow
// Reads the live sitemap. The key is public by design (IndexNow checks it at https://odont.app/<key>.txt).
// Google does not use IndexNow — use Search Console there.
const KEY = 'd0d910c410a80c65a82586ce1c9a7acc';
const HOST = 'odont.app';
const xml = await (await fetch(`https://${HOST}/sitemap.xml`)).text();
const urls = [...xml.matchAll(/<loc>(https:\/\/odont\.app\/[^<]*)<\/loc>/g)].map((m) => m[1]);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls }),
});
console.log(`IndexNow: ${urls.length} URLs → HTTP ${res.status} ${res.statusText}`);
if (res.status >= 300) console.log(await res.text());
