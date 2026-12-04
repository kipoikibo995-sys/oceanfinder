#!/usr/bin/env node
// Trend Scout's tool: researches one topic across many platforms at once.
//  1. OPEN: opens one tab per platform in the customer's own browser (their sign-ins, they can look around themselves).
//  2. READ: reads the same pages in OceanFinder's own (hidden) Chrome and saves each page's text + a screenshot
//     to <project>/platforms/<id>.txt / .jpg, with an index in <project>/platforms.json.
//
//   node research.js "<project>"                       keyword + "platforms" from project.json
//   node research.js "<project>" --platforms etsy,pinterest,trends
//   node research.js --topic "gratitude journal" --open-only
//   node research.js "<project>" --no-open             only read (no tabs for the customer)
//   node research.js --list                            list the platforms
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { readJ, writeJ, say, jitter, launch, blocked, market } = require('./common');
const S = m => say('research', m);
const q = encodeURIComponent;

// id -> name, what it tells a KDP publisher, search URL
const PLATFORMS = {
  amazon:     { name: 'Amazon Books', why: 'what sells now (BSR, reviews)', url: (k, m) => `https://${market(m).domain}/s?k=${q(k)}&i=stripbooks` },
  trends:     { name: 'Google Trends', why: 'demand over 5 years, seasonality, rising queries', url: (k, m) => `https://trends.google.com/trends/explore?date=today%205-y&geo=${m === 'us' ? 'US' : m.toUpperCase().replace('UK', 'GB')}&q=${q(k)}` },
  google:     { name: 'Google Search', why: 'related searches, shopping, People also ask', url: k => `https://www.google.com/search?q=${q(k)}` },
  etsy:       { name: 'Etsy', why: 'printables/journals demand, bestseller badges, prices', url: k => `https://www.etsy.com/search?q=${q(k)}` },
  pinterest:  { name: 'Pinterest', why: 'visual trends, styles, cover/interior inspiration', url: k => `https://www.pinterest.com/search/pins/?q=${q(k)}` },
  youtube:    { name: 'YouTube', why: 'interest and views, flip-throughs, how-to demand', url: k => `https://www.youtube.com/results?search_query=${q(k)}` },
  tiktok:     { name: 'TikTok', why: 'BookTok / viral trends, hashtag views', url: k => `https://www.tiktok.com/search?q=${q(k)}` },
  reddit:     { name: 'Reddit', why: 'real reader questions and pain points', url: k => `https://www.reddit.com/search/?q=${q(k)}` },
  goodreads:  { name: 'Goodreads', why: 'readers, ratings and lists (fiction & non-fiction)', url: k => `https://www.goodreads.com/search?q=${q(k)}` },
  bn:         { name: 'Barnes & Noble', why: 'competition outside Amazon', url: k => `https://www.barnesandnoble.com/s/${q(k)}` },
  ebay:       { name: 'eBay', why: 'used/collectible demand, sold prices', url: k => `https://www.ebay.com/sch/i.html?_nkw=${q(k)}` },
  quora:      { name: 'Quora', why: 'questions people ask on the topic', url: k => `https://www.quora.com/search?q=${q(k)}` },
};
const DEFAULT = ['amazon', 'trends', 'google', 'etsy', 'pinterest', 'youtube', 'tiktok', 'reddit'];

// open the URLs as tabs in the customer's default browser
function openTabs(urls) {
  for (const u of urls) {
    const c = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u.replace(/&/g, '^&')]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
    try { spawn(c[0], c[1], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref(); } catch {}
  }
}

async function readPages(list, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await launch(), out = [];
  try {
    for (const p of list) {
      const page = await ctx.newPage(), r = { id: p.id, name: p.name, why: p.why, url: p.url, ok: false };
      try {
        await page.goto(p.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.waitForTimeout(3500);
        for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 1600); await page.waitForTimeout(700); }
        if (await blocked(page)) r.note = 'robot check';
        const text = await page.evaluate(() => document.body.innerText.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim());
        const login = /log in|sign in|sign up|anmelden|connexion/i.test(text.slice(0, 600)) && text.length < 1500;
        fs.writeFileSync(path.join(dir, p.id + '.txt'), `${p.name}\n${p.url}\n\n` + text.slice(0, 9000));
        await page.screenshot({ path: path.join(dir, p.id + '.jpg'), type: 'jpeg', quality: 60 }).catch(() => {});
        Object.assign(r, { ok: text.length > 300, chars: text.length, note: r.note || (login ? 'needs sign-in' : undefined) });
        S(`${p.name}: ${r.ok ? 'read' : 'little or no content'}${r.note ? ' (' + r.note + ')' : ''}`);
      } catch (e) { r.note = e.message.split('\n')[0]; S(`${p.name}: could not load (${r.note})`); }
      await page.close().catch(() => {});
      out.push(r);
      await jitter(800, 1800);
    }
  } finally { await ctx.close().catch(() => {}); }
  return out;
}

async function main() {
  const a = process.argv.slice(2), get = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null; };
  if (a.includes('--list')) { for (const [id, p] of Object.entries(PLATFORMS)) console.log(`${id.padEnd(10)} ${p.name.padEnd(15)} ${p.why}`); return; }
  const project = a[0] && !a[0].startsWith('--') ? a[0] : null;
  const p = project ? readJ(path.join(project, 'project.json'), {}) : {};
  const topic = get('topic') || p.keyword, mkt = (get('market') || p.market || 'us').toLowerCase();
  if (!topic) throw new Error('usage: node research.js "<project>" | --topic "<words>"  [--platforms a,b] [--no-open] [--open-only]');
  const ids = (get('platforms') ? get('platforms').split(',') : p.platforms || DEFAULT).map(s => s.trim().toLowerCase()).filter(Boolean);
  const bad = ids.filter(id => !PLATFORMS[id]); if (bad.length) throw new Error('unknown platform(s): ' + bad.join(', ') + ' (see --list)');
  const list = ids.map(id => ({ id, ...PLATFORMS[id], url: PLATFORMS[id].url(topic, mkt) }));

  if (!a.includes('--no-open')) { openTabs(list.map(x => x.url)); S(`opened ${list.length} tabs in your browser: ${list.map(x => x.name).join(', ')}`); }
  if (a.includes('--open-only') || !project) { S('DONE'); return; }

  const pages = await readPages(list, path.join(project, 'platforms'));
  writeJ(path.join(project, 'platforms.json'), { topic, market: mkt, at: new Date().toISOString(), platforms: pages });
  S(`DONE ${pages.filter(x => x.ok).length}/${pages.length} platforms read -> platforms/`);
}

main().catch(e => { S('ERROR ' + e.message); process.exitCode = 1; });
