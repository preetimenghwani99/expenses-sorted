// Turns one order or booking email into what was bought, and finds the payment it belongs to. No browser code in here.
/** Raise this when the reading below improves, and the app reads earlier emails again. */
export const ORDERS = 1;
// Who may be read for orders, tickets and refunds. The connector script uses the same list.
export const SHOPS = 'swiggy\\.in|instamart\\.in|zomato\\.com|blinkit\\.com|zepto(now)?\\.(com|co\\.in)|smartbuyoffers\\.co|easemytrip\\.com|goibibo\\.com|makemytrip\\.com|goindigo\\.in|airindiaexpress\\.com|airindia\\.com|travel-akasaair\\.in|irctc\\.co\\.in|nykaa\\.com|nykaafashion\\.com|myntra\\.com|razorpay\\.com';

const num = s => parseFloat(String(s).replace(/,/g, ''));
const RS = '(?:₹|Rs\\.?|INR)\\s*';
const neat = s => s.replace(/\s+/g, ' ').replace(/^[\s,|:-]+|[\s,|:-]+$/g, '').trim();
const place = s => { const p = neat(s).split(/\s*,\s*/); return { place: p[0], area: p.slice(1, 3).join(', ') }; };
const station = s => neat(s).replace(/\s*\([A-Z]+\)$/, '').replace(/\b(TRM|JN|JCT|CANTT|T|TERMINUS|TERMINAL|JUNCTION)$/i, '').trim().toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());

/** mail: { id, from, subject, text, at }. Returns { kind, title, area, items, total, at } or null. */
export function readOrder(mail) {
  const text = (mail.text || '').replace(/[\u00a0\u200b-\u200d\u2060\ufeff\u034f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim(), flat = text.replace(/\n/g, ' ');
  const from = (mail.from || '').toLowerCase(), subject = mail.subject || '', done = o => ({ area: '', items: [], total: 0, ...o, at: mail.at });
  if (/failed|cancelled|canceled|refund/i.test(subject)) return null;
  let m;
  if (/@instamart\.in|@swiggy\.in/.test(from) && (m = flat.match(/Order Items (.*?)(?:Order Summary|Item Bill)/i))) {
    const items = [...m[1].matchAll(new RegExp(`(\\d+) ?x (.+?) ${RS}([\\d,.]+)`, 'gi'))].map(x => ({ n: neat(x[2]), q: +x[1], amt: num(x[3]) }));
    const total = flat.match(new RegExp(`Grand Total ${RS}([\\d,.]+)`, 'i'));
    return items.length ? done({ kind: 'grocery', title: 'Swiggy Instamart', items, total: total ? num(total[1]) : 0 }) : null;
  }
  if (/@swiggy\.in/.test(from)) {
    if (/dineout/i.test(subject + flat.slice(0, 200)) && (m = text.match(/Paid to: ?\n?([^\n]{2,120}?)(?= Here are|\n|$)/i))) {
      const total = flat.match(new RegExp(`Total Paid ${RS}([\\d,.]+)`, 'i')) || flat.match(new RegExp(`payment of ${RS}([\\d,.]+)`, 'i')), p = place(m[1]);
      return done({ kind: 'dineout', title: p.place, area: p.area, total: total ? num(total[1]) : 0 });
    }
    if (m = subject.match(/booked .{0,30}deal at (.+)$/i)) { const p = place(m[1]); return done({ kind: 'dineout', title: p.place, area: p.area }); }
    if ((m = text.match(/ORDER JOURNEY\n([^\n]{2,80})/i)) && /delivered/i.test(subject)) {
      const bill = flat.match(/BILL DETAILS (.*?)(?:Restaurant Packaging|Platform fee|Discount Applied|Delivery Fee|Taxes|Paid Via)/i)?.[1] || '';
      const items = [...bill.matchAll(new RegExp(`(.+?) ?x ?(\\d+) ${RS}([\\d,.]+)`, 'gi'))].map(x => ({ n: neat(x[1]), q: +x[2], amt: num(x[3]) }));
      const total = flat.match(new RegExp(`Paid Via [^₹]{0,60}${RS}([\\d,.]+)`, 'i'));
      return done({ kind: 'food', title: neat(m[1]), items, total: total ? num(total[1]) : 0 });
    }
    return null;
  }
  if (/@smartbuyoffers\.co/.test(from) && /booking .*successful/i.test(subject)) {
    const legs = [...text.matchAll(/(?:Departure|Return|Onward) Flight\n([A-Z][A-Za-z .]+? to [A-Z][A-Za-z .]+?)\n[|\s]*\w{3}, (\d{1,2} \w{3} \d{4})/g)];
    if (!legs.length) return null;
    const [from, to] = neat(legs[0][1]).split(' to ');
    const total = flat.match(new RegExp(`Convenience Fee[^₹]{0,30}${RS}[\\d,.]+ Total ${RS}([\\d,.]+)`, 'i')) || flat.match(new RegExp(`\\bTotal ${RS}([\\d,.]+)`));
    return done({ kind: 'flight', title: `Flight to ${to}`, area: `From ${from}, ${legs.map((l, i) => (i ? 'back ' : '') + l[2].replace(/^0/, '')).join(', ')}`, total: total ? num(total[1]) : 0 });
  }
  if (/@makemytrip\.com/.test(from) && /rail e-?ticket/i.test(subject)) {
    const a = flat.match(/Booked From:? ([A-Z][A-Z .]+?) ?\(/i), b = flat.match(/\bTo:? ([A-Z][A-Z .]+?) ?\([A-Z]+\) Arrival/i), d = flat.match(/Departure\*? (?:\d\d:\d\d )?(\d{1,2}[ -]\w{3}[ -]\d{4})/), n = (flat.match(/\b\d{1,2} (Male|Female|Transgender)\b/g) || []).length;
    const total = flat.match(new RegExp(`Total Fare \\(all inclusive\\) ${RS}([\\d,.]+)`, 'i'));
    return a && b ? done({ kind: 'train', title: `Train to ${station(b[1])}`, total: total ? num(total[1]) : 0, area: [`From ${station(a[1])}`, d?.[1].replace(/-/g, ' '), n > 1 ? `${n} people` : ''].filter(Boolean).join(', ') }) : null;
  }
  return null;
}

const FITS = { food: /swiggy(?!.*(dineout|insta))/i, dineout: /dineout/i, grocery: /swiggy|insta ?mart/i, flight: /flight|easemytrip|\bemt\b|goibibo|makemytrip|\bmmt\b|smartbuy|airlines?/i, train: /rail|irctc/i };
// How long after paying the email may come, in hours.
const LATE = { food: 5, dineout: 1, grocery: 5, flight: 3, train: 3 };
/** Matches orders to payments by company, amount and time. Returns { paymentId: order }. */
export function matchOrders(tx, orders) {
  const out = {}, when = t => Date.parse(`${t.date}T${t.time || '12:00'}:00+05:30`), taken = new Set();
  const list = Object.values(orders).sort((a, b) => (b.total > 0) - (a.total > 0) || a.at - b.at);
  // First by the exact amount. Then a ticket partly paid with points: a little less was charged, minutes before the email.
  for (const part of [false, true]) for (const o of list) {
    if (part && (o.kind !== 'flight' || !o.total || Object.values(out).includes(o))) continue;
    let best = null, gap = Infinity;
    for (const t of tx) {
      if (t.dir !== 'out' || taken.has(t.id) || !(FITS[o.kind]?.test(t.raw) || (o.total > 0 && !part && /^ecom@/i.test(t.raw)))) continue;   // ecom@: the bank did not name the shop
      if (part ? t.amt >= o.total || t.amt < o.total * .6 : o.total > 0 && Math.abs(t.amt - o.total) > (o.kind === 'grocery' ? 1.5 : 1)) continue;   // Instamart may round the bill down by a rupee or so
      const hours = (o.at - when(t)) / 36e5, slack = t.time ? 0 : 13;
      if (part && (!t.time || Math.abs(hours) > .25)) continue;
      // Some banks send their alert hours late, which is safe to allow when the amount is the same.
      if (hours < (o.total > 0 ? -8 : -.5) - slack || hours > (o.total > 0 ? LATE[o.kind] : Math.min(1, LATE[o.kind])) + slack) continue;
      if (Math.abs(hours) < gap) { gap = Math.abs(hours); best = t; }
    }
    if (best) { taken.add(best.id); out[best.id] = o; }
  }
  return out;
}

/** Every item in these payments' orders, the same thing bought twice counted together, dearest first. */
export function itemsIn(list) {
  const all = new Map();
  for (const t of list) for (const i of t.order?.items || []) {
    const k = i.n.toLowerCase(), was = all.get(k) || { n: i.n, q: 0, amt: 0, dates: [] };
    was.q += i.q; was.amt += i.amt; was.dates.push(t.date); all.set(k, was);
  }
  return [...all.values()].map(i => ({ ...i, dates: [...new Set(i.dates)].sort().reverse() })).sort((a, b) => b.amt - a.amt);
}
