// Reads refund emails from shops, and works out which of those refunds were seen reaching a bank account or card. No browser code in here.
import { identify, keyOf } from './parse.js';
import { owner } from './alerts.js';

/** Raise this when the reading below improves, and the app reads earlier refund emails again. */
export const REFUNDS = 1;

const num = s => parseFloat(String(s).replace(/,/g, ''));
const AMT = '(?:₹|Rs\\.?|INR)?\\s*([\\d,]*\\d(?:\\.\\d{1,2})?)';
const DAY = 864e5, day = d => Date.parse(d) / DAY;
const istDay = at => new Date(+at + 19800000).toISOString().slice(0, 10);
const how = s => /credit card|debit card|\bcard\b/i.test(s) ? 'card' : /\bupi\b|bank account/i.test(s) ? 'upi' : '';

/** mail: { from, subject, text, at }. Returns { shop, amt, how: 'card' | 'upi' | '', by: which kind of email said so, order, date } or null. */
export function readRefund(mail) {
  const flat = (mail.text || '').replace(/[\u00a0\u200b-\u200d\u2060\ufeff\u034f]/g, ' ').replace(/\s+/g, ' '), from = owner(mail.from || ''), subject = mail.subject || '';
  const done = (shop, amt, to, by, order = '') => amt > 0 ? { shop, amt: num(amt), how: how(to), by, order, date: istDay(mail.at) } : null;
  let m;
  if (/^@nykaa(fashion)?\.com$/.test(from)) {
    if (!/^refund for your/i.test(subject) || /gift card/i.test(flat.match(/we have (?:initiated|processed) the refund.{0,120}/i)?.[0] || '') || !(m = flat.match(new RegExp(`\\bAmount ?: ?${AMT}`, 'i')))) return null;
    return done('Nykaa', num(m[1]), flat.match(/Refund Mode ?: ?(.{0,20})/i)?.[1] || '', /have processed the refund/i.test(flat) ? 'done' : 'start', flat.match(/Order No ?: ?([\w-]+)/i)?.[1]);
  }
  if (/^@myntra\.com$/.test(from)) {
    if (!/return request processed/i.test(subject) || !(m = flat.match(new RegExp(`Refund amount ?:? ?${AMT}`, 'i')))) return null;
    return done('Myntra', num(m[1]), flat.match(/Refund To (.{0,40})/)?.[1] || '', /Refund Processed/i.test(flat) ? 'done' : 'start', flat.match(/Return (?:number|id) ?:? ?(\d+)/i)?.[1]);
  }
  // Razorpay takes payments for many shops and names the shop in the subject.
  if (/^@razorpay\.com$/.test(from) && (m = subject.match(/^refund successful for (.{2,60})$/i))) {
    const shop = m[1].trim(), known = identify(shop, 'card'), a = flat.match(/₹ ?([\d,]+(?: ?\. ?\d{1,2})?)\.? ?Refund has been initiated/i);
    return a ? done(known.name, num(a[1].replace(/ /g, '')), flat.match(/Payment Via (.{0,80}?)(?:RRN|Refund reference|Mobile)/i)?.[1] || '', 'gateway') : null;
  }
  return null;
}

/**
 * One refund is announced by several emails, and two items in an order can cost the same. So emails are counted by order, kind and day,
 * because shops repeat the same announcement on another day, and the longest count is the number of refunds.
 * Returns { due: refunds nobody has seen arrive, came: { paymentId: refund } for money that did, twice: ids confirmed by hand that the bank reported later }.
 */
export function matchRefunds(tx, mails) {
  const groups = {}, all = Object.values(mails).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0), same = r => keyOf(r.shop) + '|' + r.amt;
  // An email that does not say where the money went belongs with one that does.
  const known = {}; for (const r of all) if (r.how) (known[same(r)] ||= new Set()).add(r.how);
  for (const r of all) {
    const to = r.how || (known[same(r)]?.size === 1 ? [...known[same(r)]][0] : ''), g = groups[same(r) + '|' + to] ||= [];
    let c = g.at(-1); if (!c || day(r.date) - day(c.date) > 20) g.push(c = { shop: r.shop, amt: r.amt, how: to, date: r.date, n: {} });
    const o = c.n[r.order || ''] ||= {}, k = r.order ? r.by + r.date : r.by; o[k] = (o[k] || 0) + 1;
  }
  const list = Object.entries(groups).flatMap(([k, g]) => g.flatMap(({ n: { '': loose = {}, ...orders }, ...c }) => Array.from({ length: Math.max(0, ...Object.values(loose), Object.values(orders).reduce((a, o) => a + Math.max(...Object.values(o)), 0)) }, (_, i) => ({ ...c, id: `refund|${k}|${c.date}|${i}` }))));
  const due = [], came = {}, twice = new Set(), byHand = new Set(tx.filter(t => t.via === 'refund').map(t => t.id));
  // Where the money went is known for some, so those choose first.
  for (const r of list.sort((a, b) => !!b.how - !!a.how)) {
    const t = tx.find(t => t.dir === 'in' && t.via !== 'refund' && !came[t.id] && Math.abs(t.amt - r.amt) < .01 && (!r.how || t.src === r.how) && day(t.date) - day(r.date) >= -3 && day(t.date) - day(r.date) <= 25 && fits(t, r));
    if (t) { came[t.id] = r; if (byHand.has(r.id)) twice.add(r.id); }
    else if (!byHand.has(r.id)) due.push(r);
  }
  return { due, came, twice };
}
/** The bank names the shop, or gives only a UPI ID, which must not be a person's. */
function fits(t, r) {
  const who = identify(t.raw, t.src, t.kind);
  return keyOf(who.name) === keyOf(r.shop) || (t.src === 'upi' && !who.sure && t.kind !== 'person' && /@|credit$/i.test(t.raw));
}
