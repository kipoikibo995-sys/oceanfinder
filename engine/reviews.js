#!/usr/bin/env node
// Review Auditor's tool: collects the reviews shown on the top competitors' Amazon pages into <project>/reviews.json.
//   node reviews.js "<project>" [--books 6]
// Picks the best-selling organic books from analysis.json (or books.json). The Review Auditor agent then reads reviews.json.
const path = require('path');
const { market, readJ, writeJ, say, jitter, launch, blocked } = require('./common');
const S = m => say('reviews', m);

async function main() {
  const [project, ...rest] = process.argv.slice(2);
  if (!project) throw new Error('usage: node reviews.js "<project>" [--books N]');
  const i = rest.indexOf('--books'), n = i >= 0 ? +rest[i + 1] || 6 : 6;
  const p = readJ(path.join(project, 'project.json'), {}), m = market(p.market);
  const src = readJ(path.join(project, 'analysis.json')) || readJ(path.join(project, 'books.json'));
  if (!src) throw new Error('run scan.js (and analyze.js) first');
  const pick = src.books.filter(b => !b.sponsored && (b.reviews || 0) > 0).sort((a, b) => (a.bsr || 9e9) - (b.bsr || 9e9)).slice(0, n);

  const ctx = await launch(), page = ctx.pages()[0] || await ctx.newPage();
  const out = [];
  try {
    for (const b of pick) {
      await page.goto(`https://${m.domain}/dp/${b.asin}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (await blocked(page)) { S('robot check: stopping here'); break; }
      const reviews = await page.$$eval('[data-hook="review"]', rs => rs.map(r => ({
        stars: parseFloat((r.querySelector('[data-hook*="review-star-rating"] span, i[class*="a-star"] span')?.textContent || '').replace(',', '.')) || null,
        title: (r.querySelector('[data-hook="review-title"] span:not(.a-icon-alt), [data-hook="review-title"]')?.textContent || '').trim().replace(/^\d[.,]\d out of 5 stars\s*/, ''),
        text: (r.querySelector('[data-hook="review-body"]')?.textContent || '').trim().replace(/\s+/g, ' ').replace(/Read more$/, ''),
      })).filter(r => r.text));
      out.push({ asin: b.asin, title: b.title, bsr: b.bsr, rating: b.rating, reviewCount: b.reviews, reviews });
      S(`${b.asin}: ${reviews.length} reviews`);
      await jitter(1500, 3500);
    }
  } finally { await ctx.close().catch(() => {}); }
  writeJ(path.join(project, 'reviews.json'), { at: new Date().toISOString(), books: out });
  S(`DONE ${out.reduce((x, b) => x + b.reviews.length, 0)} reviews from ${out.length} books -> reviews.json`);
}

main().catch(e => { S('ERROR ' + e.message); process.exitCode = 1; });
