// Turns one bank alert email into one payment. No browser code in here.
/** Raise this when the reading below improves, and the app reads earlier emails again. */
export const READER = 6;
import { leadingDate } from './parse.js';

// Sender address -> bank. The connector script uses the same list to decide which emails it may hand over.
export const BANKS = [
  ['HDFC', 'hdfcbank'], ['ICICI', 'icicibank|icici\\.bank'], ['Axis', 'axisbank|axis\\.bank'], ['SBI Card', 'sbicard'], ['SBI', 'sbi\\.co|sbi\\.bank|onlinesbi'], ['Kotak', 'kotak'],
  ['IDFC FIRST', 'idfcfirst'], ['IndusInd', 'indusind'], ['YES Bank', 'yesbank|yes\\.bank'], ['RBL', 'rblbank|rbl\\.bank'], ['AU', 'aubank|au\\.bank'], ['Federal', 'federalbank|federal\\.bank'],
  ['OneCard', 'getonecard|onecard'], ['Amex', 'americanexpress'], ['Standard Chartered', 'sc\\.com|sc\\.bank'], ['HSBC', 'hsbc'], ['Bank of Baroda', 'bankofbaroda|bobcard|bobfinancial'],
  ['Canara', 'canarabank|canara\\.bank'], ['PNB', 'pnb\\.|punjabnational'], ['Union Bank', 'unionbank'], ['Bank of India', 'bankofindia'], ['Indian Bank', 'indianbank|indian\\.bank'], ['DBS', 'dbs\\.|digibank'],
  ['Citi', 'citi(bank)?\\.'], ['Jupiter', 'jupiter\\.money'], ['Slice', 'slice(it|bank|\\.bank)'], ['South Indian', 'southindianbank|sib\\.(co|bank)'], ['IDBI', 'idbi'], ['Bandhan', 'bandhan'],
];
/** The part of an address its owner had to register: alerts@mail.axis.bank.in -> @axis.bank.in, so hdfcbank.evil.com is not HDFC. */
export function owner(from) {
  const a = (/<([^>]+)>/.exec(from) || [0, from])[1].trim().toLowerCase(), p = a.slice(a.lastIndexOf('@') + 1).split('.');
  return '@' + p.slice(/^(co|com|net|org|bank)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2 ? -3 : -2).join('.');
}
const bankOf = from => BANKS.find(([, re]) => new RegExp('^@(' + re + ')').test(owner(from)))?.[0];

const AMT = '(?:₹|\\bRs\\.?|\\bINR)\\s*\\.?\\s*([\\d,]+(?:\\.\\d{1,2})?)';
// Emails that mention money without any having moved.
const IGNORE = /\bOTP (is|for)\b|one[ -]time password (is|for)|is (your|the) (OTP|one[ -]time)|declined|unsuccessful|could not be (processed|completed)|\bfailed\b|will be (auto-?)?debited|scheduled|payment (is )?(over)?due\b|minimum amount due|total amount due|statement (is ready|for the)|e-?statement|requested (money|a payment)|collect request|mandate (has been |is )?(created|registered|set)|limit (has been|is) (increased|enhanced)/i;
const OUT = /\b(debited|spent|thank you for using|used (?:for|at|to)|charged|a charge of|withdrawn|sent|transaction (?:of|amount|alert)|purchase|paid|made a payment)\b/i;
const IN = /\b(credited|refund(?:ed)?|revers(?:ed|al)|received|deposited)\b/i;
const STOP = '(?=\\s*(?:\\bon\\b|\\bat \\d|\\busing\\b|\\bvia\\b|\\bfrom your\\b|\\bwith (?:UPI|ref)|\\bUPI\\b|\\bRef|\\bfor UPI|\\bdated\\b|\\bhas been\\b|\\bis successful|\\bThe available|\\bAvl|\\bAvailable|\\bIf\\b|\\bNot you|\\bAxis Bank|\\bDate|\\.\\s|\\.$|;|,\\s*(?:on|UPI|Ref)|\\(UPI|$))';
const NAME = "([A-Za-z0-9*][^\\n]{1,70}?)";

function payee(s) {
  const tries = [
    /\bYour ([^.]{2,50}?) bill, set up through E-?mandate/i,
    /VPA\s+[\w.*-]+@[\w.-]+\s*\(\s*([^)\n]{2,60})\)/i,
    new RegExp(`VPA\\s+[\\w.*-]+@\\w+\\s+${NAME}${STOP}`, 'i'),
    /\b(?:UPI|IMPS|NEFT)\/(?:P2[AMP]\/|DR\/|CR\/)?\d{6,}\/(?:DR\/|CR\/)?([^/\n.]{2,50})/i,
    new RegExp(`\\bMerchant(?: Name)?\\s*[:\\-]\\s*${NAME}${STOP}`, 'i'),
    new RegExp(`\\bInfo\\s*[:\\-]\\s*${NAME}${STOP}`, 'i'),
    new RegExp(`\\b(?:towards|at|to|by|from)\\s+(?!your\\b|you\\b|the\\b|a/?c\\b|account\\b|VPA\\b|\\d)(?!(?:HDFC|ICICI|Axis|SBI|Kotak|IDFC|YES|RBL|AU|Federal|IndusInd|Canara)[^\\n]{0,25}\\b(?:a/?c|account|card)\\b)${NAME}${STOP}`, 'i'),
    /\bVPA\s+([\w.-]+@[\w.-]+)/i, /\b([\w.-]{3,}@[a-z]{2,})\b(?!\.)/i,
  ];
  for (const re of tries) { const n = s.match(re)?.[1]?.replace(/\s+/g, ' ').replace(/^[\s*:-]+|[\s.,:;*-]+$/g, '').trim(); if (n && /[a-z]{2}/i.test(n) && !/unsubscribe|click here|customer care|https?:|www\.|registered e-?mail/i.test(n)) return n.replace(/^(mr|mrs|ms|m\/s)\.? +/i, ''); }
  return '';
}
/** What the end of a UPI ID says about its owner. Shop QR codes and payment companies have endings of their own; many others are used by both. */
export function upiKind(s) {
  const end = s.match(/VPA\s+[\w.*-]+@([\w.]+)/i)?.[1]?.toLowerCase().replace(/\.$/, '') || '';
  if (/^(okbiz\w*|pty(s|bl)?|mairtel|kotakpay|axisb|rxaxis|yespay|cashfree\w*|\w*razor\w*|bharatpe\w*|fbpe)$/.test(end)) return 'biz';
  return /^ok(hdfcbank|icici|axis|sbi)$/.test(end) ? 'person' : '';
}
function when(s, sent) {
  // Gmail gives the moment the email was sent; Indian time decides the day.
  const ist = new Date(+sent + 19800000).toISOString(), day = ist.slice(0, 10);
  for (const m of s.matchAll(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[ -][A-Za-z]{3,9}[ ,'-]+\d{2,4}|[A-Za-z]{3,9} \d{1,2}, ?\d{4})\b/g)) {
    const d = leadingDate(m[0].replace(/, ?(?=\d{4}$)/, ', '))?.[0];
    if (d && Math.abs(Date.parse(d) - Date.parse(day)) <= 4 * 864e5) return { date: d, time: d === day ? ist.slice(11, 16) : '' };
  }
  return { date: day, time: ist.slice(11, 16) };
}

/** mail: { id, from, subject, text, at }. Returns { tx }, { ignore: true } or { unread: true }. */
export function readAlert(mail) {
  const bank = bankOf(mail.from || '');
  if (!bank || /@(offers|mailers?|promo\w*|marketing|news\w*)\./i.test(mail.from)) return { ignore: true };
  const body = (mail.text || '').replace(/[\u00a0\u200b-\u200d\u2060\ufeff\u034f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
  // The sentence with the money in it, not the balance or the limit.
  let m = null;
  for (const x of body.matchAll(new RegExp(AMT, 'gi'))) {
    if (/(balance|limit|outstanding|avl\.?|available|bal)[^.]{0,30}$/i.test(body.slice(Math.max(0, x.index - 45), x.index))) continue;
    if (/(eligible|pre-?approved|offer|every|earn|flat|extra|min(?:imum)?|up ?to|cashback|win|save|worth|above|below|over)[^.]{0,25}$/i.test(body.slice(Math.max(0, x.index - 40), x.index))) continue;
    m = x; break;
  }
  if (!m) return { ignore: true };
  const amt = parseFloat(m[1].replace(/,/g, ''));
  // Only words close to the money count: banks add adverts and safety notes further down.
  if (IGNORE.test(`${mail.subject || ''} . ${body.slice(Math.max(0, m.index - 220), m.index + 160).replace(/\bIf\b[^.]*(\.|$)/g, '')}`)) return { ignore: true };
  const near = body.slice(Math.max(0, m.index - 220), m.index + 420);
  const o = near.search(OUT), i = near.search(IN);
  if (o < 0 && i < 0) return { ignore: true };
  if (!(amt > 0)) return { unread: true };
  const card = /credit card|\bcard (?:no|ending|xx|member)|\bSBI Card\b/i.test(near) && !/debit card/i.test(near) || ['Amex', 'OneCard', 'SBI Card'].includes(bank);
  let dir = o >= 0 && (i < 0 || o < i || /debited/i.test(near) && !/refund|revers/i.test(near)) ? 'out' : 'in';
  if (/refund|revers(ed|al)/i.test(near) && /credited|refund|revers/i.test(near)) dir = 'in';
  if (dir === 'out' && card && /payment (?:of|has been|was)?[^.]{0,60}(?:received|credited)|thank you for (?:your|the) payment/i.test(near)) dir = 'payment';
  if (dir === 'in' && card && /payment/i.test(near) && !/refund|revers/i.test(near)) dir = 'payment';
  const last4 = near.match(/(?:ending(?: with| in)?|card(?: no\.?| number)?|a\/?c(?: no\.?)?|account(?: no\.?| number)?)\s*[:.]?\s*(?:ending(?: with| in)?\s*)?[Xx*•.\s-]*(\d{3,4})\b/i)?.[1] || '';
  const ref = near.match(/(?:reference|ref(?:erence)?\.?|RRN|UTR|transaction ID)(?: ?(?:number|no\.?|id))?\s*(?:is|:|-)?\s*(\d{12})\b/i)?.[1] || near.match(/\b(?:UPI|IMPS)\/(?:\w{2,3}\/)?(\d{12})\b/)?.[1] || '';
  const mandate = /set up through E-?mandate/i.test(body);
  // Who was paid comes after the amount. Text before it is a greeting, so it is only a last resort.
  const raw = (mandate && payee(body)) || payee(body.slice(m.index, m.index + 420)) || payee(near.replace(/greetings from [^.!]*[.!]/i, '')) || (/ATM|cash withdrawal|withdrawn/i.test(near) ? 'Cash withdrawal' : dir === 'payment' ? 'Card bill payment' : '');
  if (!raw && dir === 'out') return { unread: true };
  const acct = `${bank}${card && !/card/i.test(bank) ? ' card' : ''}${last4 ? ' ' + last4 : ''}`;
  return { tx: { ...when(near, mail.at), raw: raw || `${bank} credit`, amt, dir, src: card ? 'card' : 'upi', acct, ref, via: 'mail', id: 'mail|' + mail.id, ...(mandate && { mandate }), ...(upiKind(near) && { kind: upiKind(near) }) } };
}

/**
 * The same money can be reported twice: by an alert and an uploaded statement, by two alerts,
 * or as "sent" from one of your accounts and "received" in another.
 * Returns { dup: ids to set aside, own: ids of transfers between your own accounts }.
 */
export function overlaps(tx) {
  const dup = new Set(), own = new Set(), used = new Set(), day = d => Date.parse(d) / 864e5, four = a => a.match(/(\d{3,4})\s*$/)?.[1].slice(-3);
  const mails = tx.filter(t => t.via === 'mail'), rest = tx.filter(t => t.via !== 'mail' && t.src !== 'cash');
  const byRef = {};
  for (const t of tx) if (t.ref) (byRef[t.ref] ||= []).push(t);
  for (const g of Object.values(byRef)) {
    const out = g.filter(t => t.dir === 'out'), inn = g.filter(t => t.dir === 'in');
    if (out.length && inn.length && out[0].acct !== inn[0].acct && out[0].amt === inn[0].amt) g.forEach(t => { own.add(t.id); used.add(t.id); });
    for (const side of [out, inn]) if (side.length > 1) { const keep = side.find(t => t.via !== 'mail') || side[0]; used.add(keep.id); side.forEach(t => t !== keep && t.via === 'mail' && dup.add(t.id)); }
  }
  // Auto-payments send a receipt as well as the usual card alert.
  for (const a of mails) if (a.mandate && mails.some(b => !b.mandate && b.acct === a.acct && b.amt === a.amt && b.dir === 'out' && Math.abs(day(a.date) - day(b.date)) <= 1)) dup.add(a.id);
  for (const a of mails) {
    if (dup.has(a.id) || own.has(a.id)) continue;
    const s = rest.find(s => !used.has(s.id) && s.dir === a.dir && Math.abs(s.amt - a.amt) < .01 && Math.abs(day(s.date) - day(a.date)) <= 1
      && !(s.ref && a.ref) && (!four(s.acct) || !four(a.acct) || four(s.acct) === four(a.acct)));
    if (s) { used.add(s.id); dup.add(a.id); }
  }
  return { dup, own };
}
