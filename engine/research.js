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

// id -> group, name, what it tells a KDP publisher, search URL.
// via: 'google' = the site has no public search page, so we search the site through Google.
// openOnly: needs the customer's sign-in or has no search link: opened as a tab for them, not read by the hidden browser.
const G = (site, k) => `https://www.google.com/search?q=${q(`site:${site} ${k}`)}`;
const tag = k => k.toLowerCase().replace(/[^a-z0-9]+/g, '');
const PLATFORMS = {
  // ── KDP itself
  amazon:          { group: 'core', name: 'Amazon Books', why: 'what sells now (BSR, reviews)', url: (k, m) => `https://${market(m).domain}/s?k=${q(k)}&i=stripbooks` },
  google:          { group: 'core', name: 'Google Search', why: 'related searches, shopping, People also ask', url: k => `https://www.google.com/search?q=${q(k)}` },
  // ── 1. book stores outside Amazon
  bn:              { group: 'stores', name: 'Barnes & Noble', why: 'bestsellers, print, kids & activity books', url: k => `https://www.barnesandnoble.com/s/${q(k)}` },
  kobo:            { group: 'stores', name: 'Kobo', why: 'ebooks: fiction, romance, mystery', url: k => `https://www.kobo.com/us/en/search?query=${q(k)}` },
  applebooks:      { group: 'stores', name: 'Apple Books', why: 'ebook bestsellers, genre trends', url: k => G('books.apple.com', k), via: 'google' },
  googleplay:      { group: 'stores', name: 'Google Play Books', why: 'ebooks, fiction & non-fiction', url: k => `https://play.google.com/store/search?q=${q(k)}&c=books` },
  bookshop:        { group: 'stores', name: 'Bookshop.org', why: 'traditional book trends', url: k => `https://bookshop.org/search?keywords=${q(k)}` },
  waterstones:     { group: 'stores', name: 'Waterstones', why: 'UK book market', url: k => `https://www.waterstones.com/books/search/term/${q(k)}` },
  bam:             { group: 'stores', name: 'Books-A-Million', why: 'US book market', url: k => `https://www.booksamillion.com/search?query=${q(k)}` },
  abebooks:        { group: 'stores', name: 'AbeBooks', why: 'used, rare & special niches', url: k => `https://www.abebooks.com/servlet/SearchResults?kn=${q(k)}` },
  audible:         { group: 'stores', name: 'Audible', why: 'audiobook demand, fiction & non-fiction', url: k => `https://www.audible.com/search?keywords=${q(k)}` },
  everand:         { group: 'stores', name: 'Everand', why: 'ebooks, audiobooks, reader interests', url: k => `https://www.everand.com/search?query=${q(k)}` },
  // ── 2. niche & trend discovery
  trends:          { group: 'trends', name: 'Google Trends', why: '5-year trend, seasonality, countries, rising queries', url: (k, m) => `https://trends.google.com/trends/explore?date=today%205-y&geo=${m === 'uk' ? 'GB' : m.toUpperCase()}&q=${q(k)}` },
  pinterest:       { group: 'trends', name: 'Pinterest', why: 'coloring, planners, journals, crafts, kids & seasonal', url: k => `https://www.pinterest.com/search/pins/?q=${q(k)}` },
  pinteresttrends: { group: 'trends', name: 'Pinterest Trends', why: 'search volume trend on Pinterest', url: () => 'https://trends.pinterest.com/', openOnly: true },
  explodingtopics: { group: 'trends', name: 'Exploding Topics', why: 'emerging topics, hobbies, growing markets', url: k => G('explodingtopics.com', k), via: 'google' },
  tiktok:          { group: 'trends', name: 'TikTok', why: 'BookTok, viral topics, views', url: k => `https://www.tiktok.com/search?q=${q(k)}` },
  tiktokcc:        { group: 'trends', name: 'TikTok Creative Center', why: 'trending hashtags & content', url: () => 'https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en', openOnly: true },
  answerthepublic: { group: 'trends', name: 'AnswerThePublic', why: 'questions people search: non-fiction ideas', url: () => 'https://answerthepublic.com/', openOnly: true },
  youtube:         { group: 'trends', name: 'YouTube', why: 'views on how-to, hobby, education topics', url: k => `https://www.youtube.com/results?search_query=${q(k)}` },
  quora:           { group: 'trends', name: 'Quora', why: 'questions people ask', url: k => `https://www.quora.com/search?q=${q(k)}` },
  // ── 3. low- & medium-content marketplaces
  etsy:            { group: 'lowcontent', name: 'Etsy', why: 'coloring, planners, journals, printables, puzzles', url: k => `https://www.etsy.com/search?q=${q(k)}` },
  creativefabrica: { group: 'lowcontent', name: 'Creative Fabrica', why: 'coloring, craft, activity, patterns', url: k => `https://www.creativefabrica.com/search/?query=${q(k)}` },
  tpt:             { group: 'lowcontent', name: 'Teachers Pay Teachers', why: 'worksheets, workbooks, kids education', url: k => `https://www.teacherspayteachers.com/browse?search=${q(k)}` },
  gumroad:         { group: 'lowcontent', name: 'Gumroad', why: 'ebooks, guides, workbooks, self-help', url: k => `https://gumroad.com/discover?query=${q(k)}` },
  creativemarket:  { group: 'lowcontent', name: 'Creative Market', why: 'journal & planner design', url: k => `https://creativemarket.com/search?q=${q(k)}` },
  designbundles:   { group: 'lowcontent', name: 'Design Bundles', why: 'craft, coloring, seasonal activities', url: k => `https://designbundles.net/search?search=${q(k)}` },
  twinkl:          { group: 'lowcontent', name: 'Twinkl', why: 'education, worksheets, kids books', url: k => `https://www.twinkl.com/search?q=${q(k)}` },
  educationcom:    { group: 'lowcontent', name: 'Education.com', why: 'workbooks, learning activities', url: k => `https://www.education.com/resources/?q=${q(k)}` },
  udemy:           { group: 'lowcontent', name: 'Udemy', why: 'learning topics that can become books', url: k => `https://www.udemy.com/courses/search/?q=${q(k)}` },
  // ── 4. fiction & novels
  goodreads:       { group: 'fiction', name: 'Goodreads', why: 'reviews, ratings, genres', url: k => `https://www.goodreads.com/search?q=${q(k)}` },
  listopia:        { group: 'fiction', name: 'Goodreads Listopia', why: 'reader-made lists of a niche', url: k => `https://www.goodreads.com/search?q=${q(k)}&search_type=lists` },
  storygraph:      { group: 'fiction', name: 'The StoryGraph', why: 'mood, pacing, reader taste', url: k => `https://app.thestorygraph.com/browse?search_term=${q(k)}` },
  bookbub:         { group: 'fiction', name: 'BookBub', why: 'popular books, subgenres', url: k => `https://www.bookbub.com/search?search=${q(k)}` },
  romanceio:       { group: 'fiction', name: 'Romance.io', why: 'romance tropes, micro-niches', url: k => `https://www.romance.io/search?q=${q(k)}` },
  fantasticfiction:{ group: 'fiction', name: 'Fantastic Fiction', why: 'series, authors, genres', url: k => `https://www.fantasticfiction.com/search/?searchfor=book&keywords=${q(k)}` },
  wattpad:         { group: 'fiction', name: 'Wattpad', why: 'story trends, tropes, reads', url: k => `https://www.wattpad.com/search/${q(k)}` },
  royalroad:       { group: 'fiction', name: 'Royal Road', why: 'fantasy, LitRPG, progression', url: k => `https://www.royalroad.com/fictions/search?title=${q(k)}` },
  webnovel:        { group: 'fiction', name: 'Webnovel', why: 'fantasy, system, cultivation, romance', url: k => `https://www.webnovel.com/search?keywords=${q(k)}` },
  reddit:          { group: 'fiction', name: 'Reddit', why: 'unmet reader needs, questions', url: k => `https://www.reddit.com/search/?q=${q(k)}` },
  librarything:    { group: 'fiction', name: 'LibraryThing', why: 'book tags, collections, niches', url: k => `https://www.librarything.com/tag/${q(k)}` },
  libby:           { group: 'fiction', name: 'Libby / OverDrive', why: 'library borrowing demand', url: k => `https://www.overdrive.com/search?q=${q(k)}` },
  novelupdates:    { group: 'fiction', name: 'Novel Updates', why: 'Asian fantasy, romance, micro-tropes', url: k => `https://www.novelupdates.com/?s=${q(k)}&post_type=seriesplus` },
};
// presets: "@name" in --platforms or project.json "platforms"; bookType in project.json picks one by default
const PRESETS = {
  default:    ['amazon', 'trends', 'google', 'etsy', 'pinterest', 'youtube', 'tiktok', 'reddit'],
  lowcontent: ['amazon', 'trends', 'etsy', 'creativefabrica', 'designbundles', 'pinterest', 'pinteresttrends', 'creativemarket', 'tiktok'],
  kids:       ['amazon', 'trends', 'etsy', 'tpt', 'twinkl', 'educationcom', 'pinterest', 'bn', 'youtube'],
  nonfiction: ['amazon', 'trends', 'google', 'answerthepublic', 'youtube', 'reddit', 'quora', 'udemy', 'gumroad', 'explodingtopics'],
  fiction:    ['amazon', 'goodreads', 'listopia', 'storygraph', 'bookbub', 'tiktok', 'reddit', 'kobo', 'wattpad'],
  romance:    ['amazon', 'romanceio', 'goodreads', 'storygraph', 'bookbub', 'tiktok', 'kobo', 'wattpad', 'reddit'],
  fantasy:    ['amazon', 'royalroad', 'webnovel', 'novelupdates', 'goodreads', 'reddit', 'fantasticfiction', 'storygraph', 'audible'],
  stores:     Object.keys(PLATFORMS).filter(id => PLATFORMS[id].group === 'stores'),
  trendsall:  Object.keys(PLATFORMS).filter(id => PLATFORMS[id].group === 'trends'),
  lowall:     Object.keys(PLATFORMS).filter(id => PLATFORMS[id].group === 'lowcontent'),
  fictionall: Object.keys(PLATFORMS).filter(id => PLATFORMS[id].group === 'fiction'),
  all:        Object.keys(PLATFORMS),
};
const expand = list => [...new Set(list.flatMap(x => x.startsWith('@') ? (PRESETS[x.slice(1)] || (() => { throw new Error('unknown preset ' + x + ' (' + Object.keys(PRESETS).map(p => '@' + p).join(' ') + ')'); })()) : [x]))];

// open the URLs as tabs in the customer's default browser
function openTabs(urls) {
  for (const u of urls) {
    const c = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u.replace(/&/g, '^&')]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
    try { spawn(c[0], c[1], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref(); } catch {}
  }
}

module.exports = { PLATFORMS, PRESETS, expand };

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
  if (a.includes('--list')) {
    let g0; for (const [id, p] of Object.entries(PLATFORMS)) { if (p.group !== g0) console.log(`\n[${g0 = p.group}]`); console.log(`  ${id.padEnd(16)} ${p.name.padEnd(24)} ${p.why}${p.openOnly ? '  (tab only)' : ''}${p.via ? '  (via Google)' : ''}`); }
    console.log('\npresets: ' + Object.entries(PRESETS).map(([k, v]) => `@${k} (${v.length})`).join('  ')); return;
  }
  const project = a[0] && !a[0].startsWith('--') ? a[0] : null;
  const p = project ? readJ(path.join(project, 'project.json'), {}) : {};
  const topic = get('topic') || p.keyword, mkt = (get('market') || p.market || 'us').toLowerCase();
  if (!topic) throw new Error('usage: node research.js "<project>" | --topic "<words>"  [--platforms a,b] [--no-open] [--open-only]');
  const ids = expand((get('platforms') ? get('platforms').split(',') : p.platforms || ['@' + (PRESETS[p.bookType] ? p.bookType : 'default')]).map(s => s.trim().toLowerCase()).filter(Boolean));
  const bad = ids.filter(id => !PLATFORMS[id]); if (bad.length) throw new Error('unknown platform(s): ' + bad.join(', ') + ' (see --list)');
  const list = ids.map(id => ({ id, ...PLATFORMS[id], url: PLATFORMS[id].url(topic, mkt) }));

  if (!a.includes('--no-open')) { openTabs(list.map(x => x.url)); S(`opened ${list.length} tabs in your browser: ${list.map(x => x.name).join(', ')}`); }
  if (a.includes('--open-only') || !project) { S('DONE'); return; }

  if (list.length > 15) S(`${list.length} platforms: this takes a few minutes`);
  const pages = [...await readPages(list.filter(x => !x.openOnly), path.join(project, 'platforms')),
    ...list.filter(x => x.openOnly).map(x => ({ id: x.id, name: x.name, why: x.why, url: x.url, ok: false, note: 'tab only (sign-in / no search link): look at it in your browser' }))];
  writeJ(path.join(project, 'platforms.json'), { topic, market: mkt, at: new Date().toISOString(), platforms: pages });
  S(`DONE ${pages.filter(x => x.ok).length}/${pages.length} platforms read -> platforms/`);
}

if (require.main === module) main().catch(e => { S('ERROR ' + e.message); process.exitCode = 1; });
