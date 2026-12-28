// Made-up payments, so the app can be tried before any statement is added. Never saved.
export function sample(today = new Date()) {
  const tx = [], pad = n => String(n).padStart(2, '0');
  const plan = [ // name, amounts, days, source
    ['Rajesh Kumar', [22000], [3], 'upi'], ['Swiggy', [412, 356, 689, 298, 540, 465, 720, 388], [2, 5, 8, 11, 14, 18, 22, 26], 'card'],
    ['Zomato', [635, 480, 910], [6, 16, 24], 'card'], ['Uber', [246, 312, 189, 428, 275, 340, 510], [1, 4, 9, 12, 17, 20, 25], 'upi'], ['Rapido', [86, 92, 74], [7, 13, 21], 'upi'],
    ['Blinkit', [534, 289, 712, 430, 365, 610], [3, 7, 12, 16, 20, 25], 'upi'], ['DMart', [2860], [9], 'card'], ['Myntra', [2499, 1180], [10, 23], 'card'], ['Amazon', [1349, 640], [5, 19], 'card'],
    ['Airtel', [1179], [6], 'upi'], ['BESCOM Electricity', [1640], [8], 'upi'], ['Netflix', [499], [4], 'card'], ['Spotify', [119], [15], 'card'], ['Apollo', [845], [18], 'upi'],
    ['Blue Tokai', [420, 380], [10, 24], 'card'], ['Sunita Devi', [3500], [2], 'upi'], ['IRCTC', [1860], [13], 'card'], ['Late payment fee', [590], [20], 'card'], ['Zerodha', [5000], [5], 'upi'],
  ];
  for (let back = 2; back >= 0; back--) {
    const d = new Date(today.getFullYear(), today.getMonth() - back, 1);
    plan.forEach(([raw, amts, days, src], p) => amts.forEach((a, i) => {
      if (back && (p * 3 + i + back) % 5 === 0 && amts.length > 1) return;
      if (raw === 'Late payment fee' && back) return;
      if (!back && days[i] > today.getDate()) return;
      const vary = amts.length > 1 || raw === 'DMart' ? 1 - back * .07 : 1;
      tx.push({ id: `s${back}-${p}-${i}`, date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(days[i])}`, time: '', raw, amt: Math.round(a * vary), dir: 'out', src, acct: src === 'card' ? 'Sample card' : 'Sample bank', ref: '', file: 'sample' });
    }));
  }
  return tx;
}

/** A made-up refund that a shop promised but no bank email has shown. */
export function sampleRefunds(today = new Date()) {
  const d = new Date(today - 9 * 864e5), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { a: { shop: 'Myntra', amt: 1180, how: 'upi', by: 'start', date }, b: { shop: 'Myntra', amt: 640, how: 'upi', by: 'start', date } };
}

/** Made-up orders for some of the payments above, as if their emails had been read. */
export function sampleOrders(tx) {
  const out = {}, give = (raw, list) => tx.filter(t => t.raw === raw).forEach((t, i) => { const o = list[i % list.length]; if (o) out[t.id] = { area: '', items: [], total: t.amt, at: 0, ...o }; });
  give('Swiggy', [{ kind: 'food', title: 'Green Leaf Kitchen', items: [{ n: 'Paneer Tikka Roll', q: 2, amt: 260 }, { n: 'Sweet Lassi', q: 1, amt: 90 }] }, { kind: 'food', title: 'Dosa Corner', items: [{ n: 'Masala Dosa', q: 2, amt: 240 }] }, null]);
  give('Blinkit', [{ kind: 'grocery', title: 'Blinkit', items: [{ n: 'Whole Wheat Bread', q: 1, amt: 55 }, { n: 'Cow Milk 500 ml', q: 2, amt: 64 }, { n: 'Bananas, 6 pieces', q: 1, amt: 48 }] }, null]);
  give('IRCTC', [{ kind: 'train', title: 'Train to Mysuru', area: 'From Bengaluru, 2 people' }]);
  return out;
}
