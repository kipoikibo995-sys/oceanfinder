// BSR -> estimated sales. A log-log interpolation over a reference curve for amazon.com Books,
// scaled per marketplace. These are ESTIMATES (Amazon publishes no sales numbers): good for comparing books, not for accounting.
const { market } = require('./common');

// [BSR, sales per day] on amazon.com, print books
const CURVE = [[1, 4000], [10, 1700], [100, 500], [1000, 110], [5000, 32], [10000, 18], [25000, 8], [50000, 4], [100000, 1.6],
  [200000, 0.7], [300000, 0.4], [500000, 0.18], [1000000, 0.07], [2000000, 0.025], [5000000, 0.005]];
const KINDLE_FACTOR = 1.15; // the Kindle store ranks a little "faster" than print at the same BSR

function salesPerDay(bsr, { marketId = 'us', format = '' } = {}) {
  if (!bsr || bsr < 1) return null;
  let v;
  if (bsr <= CURVE[0][0]) v = CURVE[0][1];
  else if (bsr >= CURVE[CURVE.length - 1][0]) v = CURVE[CURVE.length - 1][1];
  else for (let i = 1; i < CURVE.length; i++) {
    const [x1, y1] = CURVE[i - 1], [x2, y2] = CURVE[i];
    if (bsr <= x2) { const t = (Math.log(bsr) - Math.log(x1)) / (Math.log(x2) - Math.log(x1)); v = Math.exp(Math.log(y1) + t * (Math.log(y2) - Math.log(y1))); break; }
  }
  if (/kindle/i.test(format)) v *= KINDLE_FACTOR;
  return v * market(marketId).mult;
}

const salesPerMonth = (bsr, o) => { const d = salesPerDay(bsr, o); return d == null ? null : d * 30; };

module.exports = { salesPerDay, salesPerMonth, CURVE };

if (require.main === module) {
  const [bsr, m = 'us', f = ''] = process.argv.slice(2);
  const d = salesPerDay(+bsr, { marketId: m, format: f });
  console.log(`estimate: BSR ${bsr} (${m}${f ? ', ' + f : ''}) ≈ ${d.toFixed(2)} sales/day ≈ ${Math.round(d * 30)} /month`);
}
