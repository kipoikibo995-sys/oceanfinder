---
name: kdp-profit-calculator
description: Calculate KDP royalties, print cost, minimum list price and monthly earnings by BSR for paperback, hardcover and Kindle eBook. Use when the user asks how much a KDP book earns, what price to set, or print cost for a page count / trim / ink.
---
# KDP profit calculator

```
node "${CLAUDE_PLUGIN_ROOT}/engine/profit.js" --format paperback --pages 120 --price 9.99 [--ink bw|standard|premium] [--trim regular|large] [--bsr 50000]
node "${CLAUDE_PLUGIN_ROOT}/engine/profit.js" --format ebook --price 4.99 --mb 2
node "${CLAUDE_PLUGIN_ROOT}/engine/profit.js" "<project>"     # scenarios from a scanned niche -> profit.json
```
Output JSON: royaltyRate, printCost, royaltyPerSale, minListPrice, and `byBsr` (monthly royalty at BSR 1k…500k).

Rules used (amazon.com, approximate):
- Paperback/hardcover: 60% of list price (50% when under $9.99) − print cost.
- B&W paperback, regular trim: $2.30 for 24–108 pages; $1.00 + $0.012/page from 110 pages (large trim $2.84 / $0.017).
- eBook: 70% for $2.99–$9.99 minus $0.15/MB delivery, else 35%.

Show results as a small table. Remind the user to confirm in KDP's own calculator before publishing.
