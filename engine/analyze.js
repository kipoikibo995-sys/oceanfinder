#!/usr/bin/env node
// Data Analyst's tool: books.json -> analysis.json (per-book sales & revenue estimates + niche score) and a short summary.
//   node analyze.js "<project>"
// Optional filters in project.json: "filters": {"maxBsr": 200000, "minPrice": 0, "format": "paperback", "indieOnly": false}
const path = require('path'), fs = require('fs');
const { readJ, writeJ, say, toCsv } = require('./common');
const { salesPerDay } = require('./estimate');
const { royalty } = require('./profit');
const S = m => say('analyze', m);

const median = a => { const s = a.filter(x => x != null && !Number.isNaN(x)).sort((x, y) => x - y); if (!s.length) return null; const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const avg = a => { const s = a.filter(x => x != null); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; };
const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
const ageMonths = d => { const t = Date.parse(d); return Number.isFinite(t) ? (Date.now() - t) / (30.44 * 864e5) : null; };

function main() {
  const project = process.argv[2];
  if (!project) throw new Error('usage: node analyze.js "<project>"');
  const p = readJ(path.join(project, 'project.json'), {}), data = readJ(path.join(project, 'books.json'));
  if (!data) throw new Error('books.json is missing: run scan.js first');
  const f = p.filters || {};
  const mkt = data.market || 'us';

  let books = data.books.map(b => {
    const fmt = /kindle/i.test(b.format) ? 'ebook' : /hardcover/i.test(b.format) ? 'hardcover' : 'paperback';
    const day = salesPerDay(b.bsr, { marketId: mkt, format: b.format });
    const roy = b.price ? royalty({ format: fmt, price: b.price, pages: b.pageCount || 120, mb: 1 }).royalty : null;
    return { ...b, fmt, salesDay: day == null ? null : +day.toFixed(2), salesMonth: day == null ? null : Math.round(day * 30),
      revenueMonth: day != null && b.price ? Math.round(day * 30 * b.price) : null,
      royaltyMonth: day != null && roy != null ? Math.round(day * 30 * Math.max(0, roy)) : null, ageMonths: ageMonths(b.published) };
  });
  if (f.maxBsr) books = books.filter(b => b.bsr && b.bsr <= f.maxBsr);
  if (f.minPrice) books = books.filter(b => (b.price || 0) >= f.minPrice);
  if (f.format) books = books.filter(b => b.fmt === f.format);
  if (f.indieOnly) books = books.filter(b => b.indie);

  const organic = books.filter(b => !b.sponsored), top = organic.slice(0, 20), ranked = top.filter(b => b.bsr);
  const s = {
    keyword: data.keyword, market: mkt, books: books.length, organic: organic.length, withBsr: ranked.length,
    medianBsr: median(ranked.map(b => b.bsr)), bestBsr: ranked.length ? Math.min(...ranked.map(b => b.bsr)) : null,
    under100k: ranked.filter(b => b.bsr <= 100000).length, under30k: ranked.filter(b => b.bsr <= 30000).length,
    medianReviews: Math.round(median(top.map(b => b.reviews || 0)) ?? 0), avgReviews: Math.round(avg(top.map(b => b.reviews || 0)) || 0),
    lowReviewSellers: ranked.filter(b => b.bsr <= 100000 && (b.reviews || 0) < 100).length,
    medianPrice: median(top.map(b => b.price)), avgRating: +(avg(top.map(b => b.rating)) || 0).toFixed(2),
    indieShare: ranked.length ? Math.round(100 * ranked.filter(b => b.indie).length / ranked.length) : null,
    newSellers: ranked.filter(b => b.bsr <= 100000 && b.ageMonths != null && b.ageMonths <= 12).length,
    sponsoredShare: books.length ? Math.round(100 * books.filter(b => b.sponsored).length / books.length) : 0,
    estSalesMonthTop20: Math.round(ranked.reduce((x, b) => x + (b.salesMonth || 0), 0)),
    estRevenueMonthTop20: Math.round(ranked.reduce((x, b) => x + (b.revenueMonth || 0), 0)),
  };

  // Score 0–100: demand (books selling) + opportunity (sellers with few reviews, indie, new) - saturation (many reviews, ads)
  const demand = clamp(s.under100k / Math.max(1, ranked.length) * 100);
  const weak = clamp(100 - 35 * Math.log10(1 + (s.medianReviews || 0)));
  const opening = clamp((s.lowReviewSellers * 12) + (s.newSellers * 10) + ((s.indieShare || 0) * 0.3));
  const ads = clamp(100 - s.sponsoredShare * 2);
  s.scores = { demand: Math.round(demand), weakCompetition: Math.round(weak), opening: Math.round(opening), adPressure: Math.round(ads) };
  s.nicheScore = Math.round(0.35 * demand + 0.3 * weak + 0.25 * opening + 0.1 * ads);
  s.verdict = s.withBsr < 5 ? 'NOT ENOUGH DATA' : s.nicheScore >= 65 ? 'BLUE OCEAN — promising' : s.nicheScore >= 45 ? 'WORTH A LOOK — find an angle' : 'RED OCEAN — crowded or no demand';

  // books that prove the niche: selling well with few reviews
  s.winners = ranked.filter(b => b.bsr <= 150000).sort((a, b) => (a.reviews || 0) - (b.reviews || 0) || a.bsr - b.bsr).slice(0, 8)
    .map(b => ({ asin: b.asin, title: b.title, bsr: b.bsr, reviews: b.reviews, price: b.price, salesMonth: b.salesMonth, published: b.published }));

  writeJ(path.join(project, 'analysis.json'), { summary: s, books });
  fs.writeFileSync(path.join(project, 'analysis.csv'), toCsv(books, ['position', 'asin', 'title', 'author', 'fmt', 'price', 'rating', 'reviews', 'bsr', 'salesDay', 'salesMonth', 'revenueMonth', 'royaltyMonth', 'published', 'pageCount', 'indie', 'sponsored', 'url']));
  S(`DONE score ${s.nicheScore}/100 (${s.verdict}) · median BSR ${s.medianBsr ?? '–'} · median reviews ${s.medianReviews ?? '–'} · ${s.under100k}/${s.withBsr} under 100k · ~${s.estSalesMonthTop20} sales/month in the top 20`);
}

try { main(); } catch (e) { S('ERROR ' + e.message); process.exitCode = 1; }
