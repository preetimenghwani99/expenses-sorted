// The small script that runs inside the owner's own Google account and hands bank alerts to this app.
import { BANKS, owner } from './alerts.js';
import { SHOPS } from './orders.js';

/** Read-only permission is fixed here: with this file in place, Google will not let the script send, change or delete mail. */
export const MANIFEST = JSON.stringify({
  timeZone: 'Asia/Kolkata', runtimeVersion: 'V8', exceptionLogging: 'STACKDRIVER',
  dependencies: { enabledAdvancedServices: [{ userSymbol: 'Gmail', serviceId: 'gmail', version: 'v1' }] },
  oauthScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  webapp: { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' },
}, null, 2);

export const script = key => `// Expenses Sorted connector. It can only read mail, and only answers with bank payment alerts, orders, tickets and refunds.
// The key below is private to you. Do not share this file.
const KEY = ${JSON.stringify(key)};
const BANKS = new RegExp(${JSON.stringify('^@(' + BANKS.map(b => b[1]).join('|') + ')')});
const SHOPS = new RegExp(${JSON.stringify('^@(' + SHOPS + ')$')});
const SHOP_QUERY = '((from:(swiggy.in OR instamart.in OR zomato.com OR blinkit.com OR zepto.com OR zeptonow.com OR zepto.co.in OR smartbuyoffers.co OR easemytrip.com OR goibibo.com OR makemytrip.com OR goindigo.in OR airindiaexpress.com OR airindia.com OR travel-akasaair.in OR irctc.co.in) subject:(delivered OR payment OR booking OR booked OR order OR ticket OR e-ticket OR invoice OR itinerary)) OR (from:(nykaa.com OR nykaafashion.com OR myntra.com OR razorpay.com) subject:(refund OR return))) -category:promotions';
const WORDS = 'debited OR credited OR spent OR charged OR transaction OR used OR sent OR withdrawn OR refund';
const SENDERS = 'bank OR bank.in OR hdfcbank.net OR hdfcbank.com OR icicibank.com OR icici.bank.in OR axisbank.com OR sbicard.com OR sbi.co.in OR kotak.com OR idfcfirstbank.com OR indusind.com OR yesbank.in OR rblbank.com OR aubank.in OR federalbank.co.in OR getonecard.app OR americanexpress.com OR sc.com OR hsbc.co.in OR bankofbaroda.com OR bobcard.co.in OR canarabank.com OR pnb.co.in OR unionbankofindia.bank OR bankofindia.co.in OR indianbank.co.in OR dbs.com OR citi.com OR jupiter.money OR sliceit.com OR sib.co.in OR idbi.co.in OR bandhanbank.com';

// Run this once from the editor so Google can ask for your permission.
function allow() {
  const n = (Gmail.Users.Messages.list('me', { q: query_(Date.now() - 30 * 864e5), maxResults: 50 }).messages || []).length;
  console.log('Connected. Emails from banks found in the last 30 days: ' + (n === 50 ? '50 or more' : n));
}

function doGet() { return ContentService.createTextOutput('Expenses Sorted connector is running. Paste this page\\'s address into the app.'); }

function doPost(e) {
  let ask = {};
  try { ask = JSON.parse(e.postData.contents); } catch (err) { }
  if (ask.key !== KEY) return reply_({ error: 'key' });
  const orders = ask.kind === 'orders';
  try {
    const list = Gmail.Users.Messages.list('me', { q: query_(Number(ask.since) || Date.now() - 30 * 864e5, orders), maxResults: 40, pageToken: ask.page || undefined });
    const mails = [];
    (list.messages || []).forEach(function (m) {
      const full = Gmail.Users.Messages.get('me', m.id, { format: 'full' }), head = {};
      (full.payload.headers || []).forEach(function (h) { head[h.name.toLowerCase()] = h.value; });
      const from = head.from || '';
      if (!(orders ? SHOPS : BANKS).test(owner(from))) return;
      const text = body_(full.payload, orders), about = (head.subject || '') + ' ' + text;
      if (/OTP (is|for)|one.time password (is|for)|is (your|the) (OTP|one.time)/i.test(about)) return;
      if (!orders && !/debited|credited|spent|charge|transaction|used|sent|withdrawn|refund|received/i.test(about)) return;
      mails.push({ id: m.id, at: Number(full.internalDate), from: from, subject: head.subject || '', text: text.slice(0, orders ? 5000 : 1500) });
    });
    return reply_({ v: 2, kind: orders ? 'orders' : 'alerts', mails: mails, next: list.nextPageToken || '' });
  } catch (err) { return reply_({ error: 'gmail', detail: String(err).slice(0, 200) }); }
}

function query_(since, orders) { return (orders ? SHOP_QUERY : 'from:(' + SENDERS + ') (' + WORDS + ')') + ' after:' + Math.floor(since / 1000); }
function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function body_(part, all) {
  const found = { plain: '', html: '' };
  (function walk(p) {
    const kind = p.mimeType === 'text/plain' ? 'plain' : p.mimeType === 'text/html' ? 'html' : '';
    if (kind && p.body && p.body.data && !p.filename) found[kind] += text_(p.body.data) + '\\n';
    (p.parts || []).forEach(walk);
  })(part);
  const html = found.html.replace(/<(style|script|head)[\\s\\S]*?<\\/\\1>/gi, ' ').replace(/<!--[\\s\\S]*?-->/g, ' ').replace(/<br[^>]*>|<\\/(p|div|tr|td|li|h\\d)>/gi, '\\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&zwnj;|&#8203;/gi, ' ').replace(/&#8377;|&#x20b9;/gi, '₹').replace(/&amp;/gi, '&').replace(/&#39;|&rsquo;|&apos;/gi, "'").replace(/&quot;/gi, '"').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
  const money = /(₹|Rs\\.?|INR)\\s*\\.?\\s*\\d/i, pick = money.test(found.plain) ? found.plain : html, clean = pick.replace(/[ \\t\\r]+/g, ' ').replace(/\\s*\\n\\s*/g, '\\n').trim();
  if (all) return html.length > found.plain.length / 2 ? html.replace(/[ \\t\\r]+/g, ' ').replace(/\\s*\\n\\s*/g, '\\n').trim() : clean;
  const at = clean.search(money);
  return at > 500 ? clean.slice(at - 400) : clean;
}
${owner}

function text_(data) {
  const bytes = typeof data === 'string' ? Utilities.base64DecodeWebSafe(data) : data;
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}
`;
