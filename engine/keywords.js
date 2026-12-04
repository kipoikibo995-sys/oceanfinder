#!/usr/bin/env node
// Keyword Researcher's tool: real Amazon search suggestions (autocomplete) for a seed, "alphabet soup" style.
//   node keywords.js "<project>"            seed = project.json keyword (+ extra seeds in "seeds": [...])
//   node keywords.js --seed "gratitude journal" --market uk
// Writes <project>/keywords.json + keywords.csv. Suggestions are ordered by how often Amazon offers them (a demand signal).
const path = require('path'), fs = require('fs');
const { readJ, writeJ, say, sleep, toCsv } = require('./common');
const S = m => say('keywords', m);

const MID = { us: 'ATVPDKIKX0DER', ca: 'A2EUQ1WTGCTBG2', uk: 'A1F83G8C2ARO7P', de: 'A1PA6795UKMFR9', fr: 'A13V1IB3VIYZZH', it: 'APJ6JRA9NG5V4',
  es: 'A1RKKUPIHCS9HS', nl: 'A1805IZSGTT6HS', au: 'A39IBJ37TRP1C6', jp: 'A1VC38T7YXB528' };
const HOST = { us: 'completion.amazon.com', ca: 'completion.amazon.com', uk: 'completion.amazon.co.uk', de: 'completion.amazon.co.uk', fr: 'completion.amazon.co.uk',
  it: 'completion.amazon.co.uk', es: 'completion.amazon.co.uk', nl: 'completion.amazon.co.uk', au: 'completion.amazon.com.au', jp: 'completion.amazon.co.jp' };

async function suggest(prefix, mkt, alias) {
  const u = new URL(`https://${HOST[mkt] || HOST.us}/api/2017/suggestions`);
  Object.entries({ 'session-id': '000-0000000-0000000', mid: MID[mkt] || MID.us, alias, prefix, 'suggestion-type': 'KEYWORD', 'page-type': 'Search', 'site-variant': 'desktop', 'lop': 'en_US' })
    .forEach(([k, v]) => u.searchParams.set(k, v));
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
      if (r.ok) return ((await r.json()).suggestions || []).map(s => s.value).filter(Boolean);
    } catch {}
    await sleep(800 * (k + 1));
  }
  return [];
}

async function main() {
  const a = process.argv.slice(2), get = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null; };
  const project = a[0] && !a[0].startsWith('--') ? a[0] : null;
  const p = project ? readJ(path.join(project, 'project.json'), {}) : {};
  const mkt = (get('market') || p.market || 'us').toLowerCase();
  const alias = p.format === 'kindle' ? 'digital-text' : 'stripbooks';
  const seeds = [get('seed') || p.keyword, ...(p.seeds || [])].filter(Boolean);
  if (!seeds.length) throw new Error('usage: node keywords.js "<project>"  or  --seed "<words>"');

  const score = new Map(); // keyword -> {hits, best (position), from}
  const add = (list, from) => list.forEach((kw, i) => { const k = kw.toLowerCase().trim(); const e = score.get(k) || { keyword: k, hits: 0, best: 99, from }; e.hits++; e.best = Math.min(e.best, i + 1); score.set(k, e); });
  for (const seed of seeds) {
    S(`seed "${seed}" on ${mkt}`);
    add(await suggest(seed, mkt, alias), 'seed');
    add(await suggest(seed + ' ', mkt, alias), 'seed');
    for (const ch of 'abcdefghijklmnopqrstuvwxyz') { add(await suggest(`${seed} ${ch}`, mkt, alias), 'a-z'); await sleep(150); }
    for (const w of ['for', 'with', 'and', 'book', 'kids', 'women', 'men', 'adults', 'teens', 'large print', 'gift']) { add(await suggest(`${seed} ${w}`, mkt, alias), 'modifier'); await sleep(150); }
    for (const w of ['best', 'easy', 'funny', 'simple']) { add(await suggest(`${w} ${seed}`, mkt, alias), 'prefix'); await sleep(150); }
  }
  const list = [...score.values()].map(e => ({ ...e, words: e.keyword.split(/\s+/).length, demand: Math.round(e.hits * 10 + (11 - Math.min(10, e.best)) * 3) }))
    .sort((x, y) => y.demand - x.demand);
  const out = { market: mkt, seeds, at: new Date().toISOString(), keywords: list };
  if (project) {
    writeJ(path.join(project, 'keywords.json'), out);
    fs.writeFileSync(path.join(project, 'keywords.csv'), toCsv(list, ['keyword', 'demand', 'hits', 'best', 'words', 'from']));
  } else list.slice(0, 50).forEach(k => console.log(`${k.demand}\t${k.keyword}`));
  S(`DONE ${list.length} suggestions` + (list.length ? ` · top: ${list.slice(0, 5).map(k => k.keyword).join(' | ')}` : ' (Amazon returned nothing: try again later)'));
}

main().catch(e => { S('ERROR ' + e.message); process.exitCode = 1; });
