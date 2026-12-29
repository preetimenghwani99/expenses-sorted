import { CATS, identify, bought, typeOf, keyOf, readStatement, readCsv, withIds, doubles, itemsToLines, ideas, rentGuesses } from './parse.js';
import { sample, sampleOrders, sampleRefunds } from './sample.js';
import { readAlert, overlaps, READER } from './alerts.js';
import { MANIFEST, script } from './connector.js';
import { readOrder, matchOrders, itemsIn, ORDERS } from './orders.js';
import { readRefund, matchRefunds, REFUNDS } from './refunds.js';

const $ = s => document.querySelector(s), view = $('#view'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const inr = n => { const a = Math.abs(n), few = a >= .005 && a < 1; return (n < 0 && a >= .005 ? '−' : '') + '₹' + (few ? a.toFixed(2) : Math.round(a).toLocaleString('en-IN')); };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const monthName = m => m === 'all' ? 'All months' : `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
const dayName = d => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1].slice(0, 3)}`;
const localIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftMonth = (m, by) => localIso(new Date(+m.slice(0, 4), +m.slice(5) - 1 + by, 1)).slice(0, 7);
/** Fewest words for a part of the whole. */
const share = (a, all) => { const p = a / all * 100; return p < 1 ? 'under 1%' : Math.round(p) + '%'; };
const sum = r => r.reduce((a, t) => a + t.amt, 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- saved data (this phone only) ----------
const KEY = 'paisa-trail'; // the app's first name: changing this would lose everyone's saved payments
const blank = () => ({ v: 1, tx: [], rules: {}, one: {}, files: [], notRent: {}, notes: {}, limit: 0, orders: {}, refunds: {}, notDue: {}, split: {}, mail: null });
let S = blank(), demo = false, month = null, pieBy = 'all', by = 'place', find = '', came = '#home';
try { S = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* unreadable or blocked storage: start empty */ }
function save() {
  if (demo) return true;
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { toast('This phone is not letting the app save. Free up some space, or leave private browsing.'); return false; }
}

// ---------- working out what each payment is ----------
let rows = [], due = [];   // due: refunds a shop says it sent, that no bank email has shown arriving
function refresh() {
  const src = demo ? sample() : S.tx, dup = doubles(src), ov = overlaps(src), orders = demo ? sampleOrders(src) : matchOrders(src.filter(t => !dup.has(t.id) && !ov.dup.has(t.id)), S.orders);
  const live = src.filter(t => !dup.has(t.id) && !ov.dup.has(t.id)), { due: owed, came: landed, twice } = matchRefunds(live, demo ? sampleRefunds() : S.refunds);
  due = owed.filter(r => !S.notDue[r.id]);
  const paidBefore = t => src.filter(o => o.dir === 'out' && o.amt === t.amt && o.date <= t.date && Date.parse(t.date) - Date.parse(o.date) <= 60 * 864e5 && keyOf(identify(o.raw, o.src, o.kind).name) === keyOf(identify(t.raw, t.src, t.kind).name)).at(-1);
  const clock = t => Date.parse(`${t.date}T${t.time}:00`);
  // The exact amount coming back within half an hour of a payment is that payment failing, whatever name the bank gives.
  const failed = t => t.dir === 'in' && t.src === 'upi' && t.amt >= 1 && /^\d\d:\d\d$/.test(t.time) ? src.filter(o => o.dir === 'out' && o.src === 'upi' && o.acct === t.acct && o.amt === t.amt && clock(t) - clock(o) >= 0 && clock(t) - clock(o) <= 18e5).at(-1) : null;
  rows = src.map(t => {
    const undo = failed(t), from = undo || t, paid = !undo && landed[t.id], who = paid ? identify(paid.shop, 'card') : identify(from.raw, from.src, from.kind), o = orders[t.id];
    // An order email names the real restaurant, or tells that it was groceries.
    const app = o?.kind === 'grocery' ? o.title : o && !who.sure ? 'Swiggy' : who.name, known = o && identify(o.title, 'card'), name = !o ? who.name : known.sure ? known.name : o.title, key = keyOf(name), ruled = S.rules[key] || S.rules[keyOf(who.name)];
    let cat = S.one[t.id] || ruled || (o ? { grocery: 'groceries', food: 'food', dineout: 'food' }[o.kind] || 'travel' : who.cat);
    // Money from a person is only taken off when it is plainly a return: the owner said so, or the same person sent back the exact amount.
    const fromPerson = t.dir === 'in' && t.src === 'upi' && !who.sure && !paid, same = fromPerson && !S.one[t.id] && (undo || paidBefore(t));
    if (same) cat = S.one[same.id] || cat;
    let skip = '';
    if (dup.has(t.id)) skip = 'Also in your Google Pay statement';
    else if (ov.own.has(t.id)) { cat = 'self'; skip = 'Transfer between your own accounts'; }
    else if (ov.dup.has(t.id) || twice.has(t.id)) skip = 'Counted already from another alert or statement';
    else if (t.dir === 'payment') { cat = 'cardbill'; skip = 'Card bill payment'; }
    else if (t.dir === 'self') { cat = 'self'; skip = 'Transfer between your own accounts'; }
    // Money back from a shop lowers what was spent there. Money from a person is not an expense at all.
    else if (fromPerson && !same && !S.one[t.id]) skip = 'Money you received';
    else if (CATS[cat].skip) skip = CATS[cat].name;
    return { ...t, name, app, order: o, note: String(S.notes[t.id] || ''), what: !o ? bought(t.raw) : o.items.length ? plural(o.items.reduce((a, i) => a + i.q, 0), 'item') : o.area, type: o ? { food: 'Ordered on ' + app, dineout: 'Restaurant, paid on Dineout', grocery: 'Grocery delivery', flight: 'Flight', train: 'Train' }[o.kind] : who.sure ? typeOf(who.name, t.raw) : '', key, cat, skip, sure: !!o || who.sure || !!ruled || !!S.one[t.id], amt: t.dir === 'in' ? -t.amt : t.amt };
  }).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const ms = months();
  if (!month || (month !== 'all' && !ms.includes(month))) month = ms[0] || localIso().slice(0, 7);
}
const months = () => [...new Set(rows.map(t => t.date.slice(0, 7)))].sort().reverse();
const inMonth = (m = month) => rows.filter(t => m === 'all' || t.date.startsWith(m));
const spent = (m = month) => inMonth(m).filter(t => !t.skip);
function group(list, f) {
  const g = {};
  for (const t of list) { const k = f(t), o = g[k] ||= { k, name: t.name, cat: t.cat, sum: 0, n: 0 }; o.sum += t.amt; o.n++; }
  return Object.values(g).sort((a, b) => b.sum - a.sum);
}
/** Last month's payments, only when the two months can fairly be compared. */
function comparable() {
  if (month === 'all') return null;
  const p = shiftMonth(month, -1), today = localIso();
  let was = spent(p);
  const sources = r => [...new Set(r.map(t => t.src + t.acct))].filter(x => x.startsWith('card')).sort().join() + r.some(t => t.src === 'upi');
  if (!was.length || +was.at(-1).date.slice(8) > 6 || (![...was, ...spent()].every(t => t.via === 'mail' || t.src === 'cash') && sources(was) !== sources(spent()))) return null;
  const running = month === today.slice(0, 7);
  if (running) was = was.filter(t => t.date.slice(8) <= today.slice(8));
  return { rows: was, label: running ? `the same days in ${MONTHS[+p.slice(5) - 1]}` : MONTHS[+p.slice(5) - 1] };
}

// ---------- pieces ----------
const monthPicker = () => `<label class="month"><span class="sr">Month</span><select id="month">${[...months(), 'all'].map(m => `<option value="${m}" ${m === month ? 'selected' : ''}>${monthName(m)}</option>`).join('')}</select></label>`;
const bar = (g, max, href, sub) => `<li><a href="${href}" style="--c:${CATS[g.cat].color}"><i>${CATS[g.cat].icon}</i><span class="nm">${esc(g.name)}<small>${sub}</small></span><b>${inr(g.sum)}</b><u style="width:${Math.max(2, g.sum / max * 100)}%"></u></a></li>`;
/** "Today, 1:29 pm" or "Fri 25 Dec, 1:29 pm". */
const paidOn = t => {
  const y = new Date(); y.setDate(y.getDate() - 1);
  const [Y, M, D] = t.date.split('-').map(Number), day = t.date === localIso() ? 'Today' : t.date === localIso(y) ? 'Yesterday' : `${'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[new Date(Y, M - 1, D).getDay()]} ${dayName(t.date)}`;
  const h = t.time.match(/^(\d\d):(\d\d)$/);
  return day + (h ? `, ${h[1] % 12 || 12}:${h[2]} ${h[1] < 12 ? 'am' : 'pm'}` : t.time ? ', ' + t.time.toLowerCase() : '');
};
/** Which of the owner's accounts the money left. Only shown when a payment is opened. */
const paidFrom = t => t.via === 'refund' ? 'refund confirmed by you' : t.src === 'cash' ? 'Cash' : (t.acct || 'UPI').replace(/^(.*?)( card)? (\d{3,4})$/i, (_, bank, card, n) => `${bank}${card || (/card$/i.test(bank) ? '' : ' account')} ending ${n}`);
const kindOf = t => t.type || (t.sure ? '' : t.kind === 'biz' || t.cat === 'other' ? 'Business, type not known yet' : t.kind === 'person' ? 'Person' : '');
/** A company the app does not know can be looked up. Many small shops are paid under the owner's own name, so names that look like a person's get no link. */
const canLook = t => !t.sure && t.cat === 'other' && !/^Online shop/.test(t.name) && (t.src === 'card' || !/\s/.test(t.name) || /\b(private|pvt|limited|ltd|llp|enterprises?|solutions|technologies|industries|services|traders|company)\b/i.test(t.raw));
const lookUp = t => canLook(t) ? `<a class="look" href="https://www.google.com/search?q=${encodeURIComponent(t.name + ' India company brand')}" target="_blank" rel="noopener noreferrer">🔍 Search this name online</a>` : '';
/** Booking sites and Dineout hide the real place, so these ask for it. */
const vague = t => t.what && !t.order && t.amt > 0 && !t.note;
const question = t => t.what === 'Restaurant bill' ? 'Which restaurant?' : t.cat === 'travel' ? 'Where did you go?' : 'What was this for?';
const line = (...parts) => parts.filter(Boolean).map(esc).join(' · ');
const under = (t, named) => `<small>${line(t.note && named ? t.name : '', t.what || (named ? kindOf(t) : ''), t.amt < 0 ? 'Money back' : '', paidOn(t), S.split[t.id] ? '✓ Splitwise' : '')}${vague(t) ? `<br><em>＋ ${question(t)}</em>` : ''}</small>`;
/** One person or shop. With several payments, tapping opens the list of each one right there. */
const payeeRow = (p, max, list) => {
  const mine = list.filter(t => t.key === p.k).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0), one = mine[0], c = CATS[p.cat], money = `<b class="${p.sum < 0 ? 'back' : ''}">${inr(p.sum)}</b><u style="width:${Math.min(100, Math.max(2, p.sum / max * 100))}%"></u>`;
  if (mine.length === 1) return `<li><button data-edit="${esc(one.id)}" style="--c:${c.color}"><i>${c.icon}</i><span class="nm">${esc(one.note || p.name)}${under(one, true)}</span>${money}</button></li>`;
  return `<li><details data-k="${esc(p.k)}" style="--c:${c.color}"><summary><i>${c.icon}</i><span class="nm">${esc(p.name)}<small>${line(kindOf(one), plural(p.n, 'payment'))}, tap to see each</small></span>${money}</summary>
    <ul>${mine.map(t => `<li><button data-edit="${esc(t.id)}"><span class="nm">${esc(t.note || paidOn(t))}${t.note ? under(t) : t.what || t.amt < 0 || S.split[t.id] ? `<small>${line(t.what, t.amt < 0 ? 'Money back' : '', S.split[t.id] ? '✓ Splitwise' : '')}${vague(t) ? `<br><em>＋ ${question(t)}</em>` : ''}</small>` : ''}</span><b class="${t.amt < 0 ? 'back' : ''}">${inr(t.amt)}</b></button></li>`).join('')}</ul><a class="more" href="#place-${encodeURIComponent(p.k)}">See other months</a></details></li>`;
};
const pay = t => `<li><button data-edit="${esc(t.id)}" style="--c:${CATS[t.cat].color}"><i>${CATS[t.cat].icon}</i><span class="nm">${esc(t.note || t.name)}${t.skip ? `<small>${esc(paidOn(t))}<br>${esc(t.skip)}</small>` : under(t, true)}</span><b class="${t.amt < 0 ? 'back' : ''}">${t.skip === 'Money you received' ? '+' + inr(-t.amt) : inr(t.amt)}</b></button></li>`;
/** The pie. Slices keep their category's colour; the smallest ones share a grey slice, so none is too thin to see. */
function pie(cats, total) {
  const big = cats.filter((c, i) => i < 7 && c.sum / total >= .02), rest = cats.slice(big.length), R = 38, W = 21;
  const parts = [...big.map(c => ({ ...c, ...CATS[c.k] })), ...(rest.length ? [{ sum: sum(rest.map(r => ({ amt: r.sum }))), name: 'Small ones', color: '#A9A6BC', icon: '' }] : [])];
  let at = 0;
  const arcs = parts.map(p => {
    const f = p.sum / total * 100, mid = (at + f / 2) / 100 * 2 * Math.PI, gap = parts.length > 1 ? .7 : 0;
    const arc = `<circle cx="50" cy="50" r="${R}" pathLength="100" stroke="${p.color}" stroke-dasharray="${Math.max(.3, f - gap)} 100" stroke-dashoffset="${-at}" transform="rotate(-90 50 50)"><title>${esc(p.name)}: ${inr(p.sum)}, ${share(p.sum, total)}</title></circle>${f >= 7 && p.icon ? `<text x="${50 + R * Math.sin(mid)}" y="${50 - R * Math.cos(mid)}">${p.icon}</text>` : ''}`;
    at += f;
    return p.k ? `<a href="#cat-${p.k}" aria-label="${esc(p.name)}, ${inr(p.sum)}">${arc}</a>` : arc;
  }).join('');
  return `<div class="pie"><svg viewBox="0 0 100 100" stroke-width="${W}" role="group" aria-label="Share of spending by category">${arcs}</svg><p><small>Total</small><b>${inr(total)}</b></p></div>${rest.length ? `<p class="lead mid">Grey is the ${rest.length === 1 ? 'smallest category' : `${rest.length} smallest categories`} together.</p>` : ''}`;
}
const top = (title, back = '#home') => `<header class="bar"><a href="${back}" aria-label="Back">←</a><h1>${title}</h1></header>`;
const demoNote = () => demo ? `<p class="demo">These are made-up sample payments. <button data-act="leave">Start with mine</button></p>` : '';

const QUICK = [['cabs', 'Cab or auto'], ['food', 'Food'], ['groceries', 'Groceries'], ['stationery', 'Stationery'], ['shopping', 'Shopping'], ['health', 'Medicine'], ['home', 'House help'], ['family', 'Family'], ['rent', 'Rent'], ['self', 'My own account']];
const unsorted = () => group(spent().filter(t => !t.sure && ['people', 'other'].includes(t.cat)), t => t.key).filter(p => p.sum > 0);
/** Seven bars, one per day, ending today. Only for the running month. */
function week() {
  if (month !== localIso().slice(0, 7)) return '';
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; }), all = rows.filter(t => !t.skip && !['rent', 'family'].includes(t.cat));
  const v = days.map(d => Math.max(0, sum(all.filter(t => t.date === localIso(d))))), max = Math.max(...v);
  return max ? `<section><h2>Last 7 days</h2><p class="lead">Without rent and family</p><div class="cols week">${days.map((d, i) => `<div><b>${v[i] ? inr(v[i]) : '–'}</b><i style="height:${v[i] / max * 90}px"></i><span>${i === 6 ? 'Today' : 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[d.getDay()]}</span></div>`).join('')}</div></section>` : '';
}

const APART = ['rent', 'family'];
/** What the Spending screens count: everything, or everyday spending without rent and family. */
function view_() {
  const all = spent(), split = all.some(t => APART.includes(t.cat)), daily = split && pieBy === 'daily', in_ = t => !(daily && APART.includes(t.cat)), list = all.filter(in_);
  const cats = group(list, t => t.cat).filter(c => c.sum > 0);
  return { all, split, daily, in_, list, cats, of: sum(cats.map(c => ({ amt: c.sum }))) };
}
const boxes = (cats, list, of) => `<div class="boxes">${cats.map(c => { const names = group(list.filter(t => t.cat === c.k), t => t.key).slice(0, 2).map(x => x.name).join(', '); return `<a href="#cat-${c.k}" style="--c:${CATS[c.k].color}"><i>${CATS[c.k].icon}</i><em>${share(c.sum, of)}</em><span>${esc(CATS[c.k].name)}</span><b>${inr(c.sum)}</b><small>${esc(names)}</small></a>`; }).join('')}</div>`;
const seg = v => v.split ? `<div class="seg" role="group" aria-label="What to show"><button data-pie="all" aria-pressed="${!v.daily}">Total</button><button data-pie="daily" aria-pressed="${v.daily}">Without rent & family</button></div>` : '';
/** The monthly limit is for everyday spending, because rent and family do not change from day to day. */
function limitCard(all) {
  if (month === 'all') return '';
  const now = month === localIso().slice(0, 7), max = +S.limit || 0;
  if (!max) return now ? '<button class="nudge" data-act="limit"><span><b>Set a monthly limit</b>See how much you can still spend each day</span><i>→</i></button>' : '';
  const used = Math.max(0, sum(all.filter(t => !APART.includes(t.cat)))), left = max - used, [y, m] = month.split('-').map(Number), days = new Date(y, m, 0).getDate() - new Date().getDate() + 1;
  const tone = left < 0 ? 'over' : used > max * .8 ? 'near' : 'fine';
  return `<button class="limit ${tone}" data-act="limit"><b>${left < 0 ? `${inr(-left)} over your limit` : `${inr(left)} ${now ? 'left' : 'under your limit'}`}</b><span>${now && left > 0 ? (days === 1 ? 'Today is the last day of the month' : `About ${inr(left / days)} a day for the next ${days} days`) : ''}</span><u><i style="width:${Math.min(100, used / max * 100)}%"></i></u><small>${inr(used)} of ${inr(max)}, without rent and family. Tap to change.</small></button>`;
}

/** Refunds a shop says it sent. They are only taken off once the bank reports the money, or the owner says it came. */
const dueGroups = () => { const g = {}; for (const r of due) (g[r.shop + r.how + r.date.slice(0, 7)] ||= []).push(r); return Object.entries(g).map(([k, list]) => ({ k, list: list.sort((a, b) => b.amt - a.amt) })); };
const paise = n => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dueCards = () => !due.length ? '' : `<section><h2>Did these reach you?</h2><p class="lead">The shop says it sent this money, but no bank email shows it arriving. It is not taken off yet.</p>${dueGroups().map(({ k, list }) => { const r = list[0], late = Date.now() - Date.parse(r.date) > 10 * 864e5, where = r.how === 'card' ? 'your card' : r.how === 'upi' ? 'your bank account by UPI' : 'you';
  return `<article class="todo due"><h2>${esc(r.shop)}<b>${inr(sum(list))}</b></h2><p>Sent to ${where} on ${esc(dayName(list.map(r => r.date).sort()[0]))}${late ? '. It should have arrived by now' : ''}. Look for ${list.length > 1 ? 'these amounts' : 'this amount'} in your bank app${late ? ', and ask the shop if you cannot find ' + (list.length > 1 ? 'them' : 'it') : ''}.</p>
    <ul>${list.map(r => `<li><b>${paise(r.amt)}</b>${list.length > 1 ? `<button data-got="${esc(r.id)}">This came</button>` : ''}</li>`).join('')}</ul><div><button data-gotall="${esc(k)}" style="--c:#6FD66B">✓ ${list.length > 1 ? 'All of it' : 'It'} reached me</button><button data-notdue="${esc(k)}">Stop asking</button></div></article>`; }).join('')}</section>`;
function gotRefund(list) {
  if (demo) return toast('This is sample data');
  for (const r of list) if (!S.tx.some(t => t.id === r.id)) S.tx.push({ id: r.id, date: r.date, time: '', raw: r.shop, amt: r.amt, dir: 'in', src: 'cash', acct: 'Refund', ref: '', via: 'refund', file: '' });
  if (save()) { draw(true); toast(`${inr(sum(list))} taken off your spending`); }
}

// ---------- screens ----------
const screens = {
  welcome: () => `<section class="hello"><div class="blocks" aria-hidden="true"><i style="--c:#FF9A4D">🍜</i><i style="--c:#FFD23F">🚕</i><i style="--c:#FF8AC4">🛍️</i><i style="--c:#6FD66B">🥦</i><i style="--c:#93AAFF">🏠</i></div>
    <h1>See where your money goes</h1><p>Your banks and cards email you when you pay. This app picks those up by itself and sorts them into colourful blocks you can tap.</p>
    <a class="btn" href="#connect">Connect Gmail</a><a class="btn plain" href="#add">Add a statement instead</a><button class="btn plain" data-act="demo">Try it with sample data</button>
    <p class="fine">Your payments are kept on this phone and are not shared with anyone.</p></section>`,

  home() {
    const v = view_(), { all, list, cats, of } = v, prev = comparable(), diff = prev && sum(list) - sum(prev.rows.filter(v.in_)), now = month === localIso().slice(0, 7);
    const places = group(list, t => t.key).filter(p => p.sum > 0).slice(0, 3), todo = unsorted(), skipped = inMonth().filter(t => t.skip), guess = rentGuesses(rows.filter(t => !t.skip)).filter(g => !S.notRent[g.key])[0];
    const back = list.filter(t => t.amt < 0), apart = sum(all.filter(t => APART.includes(t.cat))), few = cats.length > 7 ? cats.slice(0, 6) : cats;
    return `<header class="hero home"><div>${monthPicker()}${syncPill()}</div><p>${v.daily ? 'Spent without rent and family' : 'Total spent'}${now ? ' so far' : ''}</p><h1>${inr(sum(list))}</h1>${diff ? `<p class="vs">${inr(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${prev.label}</p>` : ''}${v.split && apart > 0 ? `<p class="vs">${v.daily ? `Rent and family: ${inr(apart)} more` : `Rent and family ${inr(apart)}, everything else ${inr(sum(all) - apart)}`}</p>` : ''}${back.length ? `<a class="came" href="#back">${inr(-sum(back))} came back to you, already taken off →</a>` : ''}</header>${demoNote()}
      ${seg(v)}${limitCard(all)}
      ${cats.length ? `<section><h2>Where it went</h2>${pie(cats, of)}${boxes(few, list, of)}${few.length < cats.length ? `<a class="btn plain" href="#cats">See all ${cats.length} categories</a>` : ''}</section>` : '<p class="empty">No spending in this month.</p>'}
      ${guess ? `<div class="ask"><p><b>Is ${esc(guess.name)} your landlord?</b> You pay them about ${inr(guess.amt)} every month.</p><button class="btn" data-rent="${esc(guess.key)}">Yes, it's rent</button><button class="btn plain" data-notrent="${esc(guess.key)}">No</button></div>` : ''}
      ${due.length ? `<a class="nudge" href="#back"><span><b>${inr(sum(due))} refund to check</b>${esc([...new Set(due.map(r => r.shop))].join(' and '))} sent it. Did it reach you?</span><i>→</i></a>` : ''}
      ${todo.length ? `<a class="nudge" href="#sort"><span><b>${plural(todo.length, 'payee')} to sort</b>Tell me what ${inr(todo.reduce((a, p) => a + p.sum, 0))} was for</span><i>→</i></a>` : ''}
      ${week()}
      ${places.length ? `<section><h2>Where you paid the most</h2><ol class="rows">${places.map(p => payeeRow(p, places[0].sum, list)).join('')}</ol></section>` : ''}
      ${skipped.length ? `<section><p class="lead">${plural(skipped.length, 'payment')} not counted, such as card bills. <a href="#skipped">See them</a></p></section>` : ''}`;
  },
  cats() {
    const v = view_();
    return `${top('All categories')}<div class="pad">${monthPicker()}</div>${demoNote()}${seg(v)}<section>${v.cats.length ? boxes(v.cats, v.list, v.of) : '<p class="lead">No spending in this month.</p>'}</section>`;
  },
  back() {
    const got = inMonth().filter(t => t.dir === 'in'), off = got.filter(t => !t.skip), not = got.filter(t => t.skip === 'Money you received');
    return `${top('Money that came back')}<div class="pad">${monthPicker()}</div>${dueCards()}<section><h2>Taken off your spending</h2>${off.length ? `<p class="lead">${inr(-sum(off))} in ${plural(off.length, 'refund')} and returns</p><ol class="rows">${off.map(pay).join('')}</ol>` : '<p class="lead">Nothing came back in this month.</p>'}</section>
      ${not.length ? `<section><h2>Not taken off</h2><p class="lead">People sent you this. If it was for something you had paid for, tap it to take it off.</p><ol class="rows">${not.map(pay).join('')}</ol></section>` : ''}`;
  },
  sort() {
    const todo = unsorted();
    return `${top('What were these for?')}<div class="pad">${monthPicker()}</div><section>${todo.length ? `<p class="lead">Tap one answer for each. I will remember it for next time.</p>${todo.map(p => { const mine = spent().filter(t => t.key === p.k); return `<article class="todo"><h2>${esc(p.name)}<b>${inr(p.sum)}</b></h2><p>${kindOf(mine[0]) ? kindOf(mine[0]) + '. ' : ''}${mine.length > 1 ? plural(mine.length, 'payment') + ', last on ' : ''}${esc(paidOn(mine[0]))}</p><div>${QUICK.map(([c, n]) => `<button data-quick="${c}" data-key="${esc(p.k)}" style="--c:${CATS[c].color}">${CATS[c].icon} ${n}</button>`).join('')}<button data-sort="${esc(p.k)}">More…</button></div>${lookUp(mine[0])}</article>`; }).join('')}` : '<p class="lead">All sorted. Nice work!</p>'}</section>`;
  },

  cat(k) {
    if (!CATS[k]) return screens.home();
    const list = spent().filter(t => t.cat === k), total = sum(list), places = group(list, t => t.key), c = CATS[k];
    const byAmount = [...list].sort((a, b) => b.amt - a.amt), listed = list.some(t => t.order?.items.length), show = by === 'items' && !listed ? 'place' : by;
    return `<header class="hero cat" style="--c:${c.color}"><div><a href="${came}" aria-label="Back">←</a>${monthPicker()}</div><h1><em>${c.icon} ${esc(c.name)}</em>${inr(total)}</h1><p>${!places.length ? 'No payments' : 'You paid '}${!places.length ? '' : places.length === 1 ? 'one person or shop' : `${places.length} people and shops`}</p></header>${demoNote()}
      ${list.length ? `<div class="seg" role="group" aria-label="List by">${listed ? `<button data-by="items" aria-pressed="${show === 'items'}">What I bought</button>` : ''}<button data-by="place" aria-pressed="${show === 'place'}">Who I paid</button><button data-by="pay" aria-pressed="${show === 'pay'}">Every payment</button></div>
      ${show === 'items' ? basket(list) : `<section><p class="lead">Biggest first</p><ol class="rows">${show === 'place' ? places.map(p => payeeRow(p, places[0].sum, list)).join('') : byAmount.map(pay).join('')}</ol></section>`}` : '<p class="empty">Nothing here for this month.</p>'}`;
  },

  place(k) {
    const list = spent().filter(t => t.key === k).sort((a, b) => b.amt - a.amt), all = rows.filter(t => t.key === k), one = list[0] || all[0];
    if (!one) return screens.home();
    const ms = months().slice(0, 6).reverse().map(m => [m, sum(spent(m).filter(t => t.key === k))]), max = Math.max(1, ...ms.map(m => m[1]));
    return `<header class="hero cat" style="--c:${CATS[one.cat].color}"><div><a href="#cat-${one.cat}" aria-label="Back">←</a>${monthPicker()}</div><h1><em>${CATS[one.cat].icon} ${esc(one.name)}</em>${inr(sum(list))}</h1><p>${plural(list.length, 'payment')}</p></header>${demoNote()}
      <div class="pad"><button class="btn plain" data-sort="${esc(k)}">Change category</button></div>
      ${ms.length > 1 ? `<section><h2>Month by month</h2><div class="cols" style="--c:${CATS[one.cat].color}">${ms.map(([m, v]) => `<div><b>${v ? inr(v) : '–'}</b><i style="height:${Math.max(0, v) / max * 90}px"></i><span>${MONTHS[+m.slice(5) - 1].slice(0, 3)}</span></div>`).join('')}</div></section>` : ''}
      <section><h2>Payments, largest first</h2>${list.length ? `<ol class="rows">${list.map(pay).join('')}</ol>` : '<p class="lead">None in this month.</p>'}</section>`;
  },

  ideas() {
    const prev = comparable(), totals = {}; prev?.rows.forEach(t => totals[t.cat] = (totals[t.cat] || 0) + t.amt);
    const list = spent(), r = month === 'all' ? { list: [], total: 0 } : ideas(list, prev && totals, inr, prev?.label);
    return `<header class="hero save"><div>${monthPicker()}</div>${month === 'all' ? '<h1><em>Ways to save</em></h1>' : `<h1><em>You could have kept about</em>${inr(r.total)}<small>${month === localIso().slice(0, 7) ? 'this month' : 'in ' + MONTHS[+month.slice(5) - 1]}</small></h1><p>Based on what you actually paid</p>`}</header>${demoNote()}
      <section class="tips">${month === 'all' ? '<p class="lead">Pick one month above to see ideas for it.</p>' : r.list.length ? r.list.map(i => `<article style="--c:${CATS[i.cat].color}"><h2>${CATS[i.cat].icon} ${esc(i.title)}</h2><p>${esc(i.body)}</p><p class="go">${i.save ? `<b>Up to ${inr(i.save)}</b>` : ''}<a href="${i.all ? '#all' : '#cat-' + i.cat}">See the payments</a></p></article>`).join('') : '<p class="lead">Nothing stands out this month. Ideas appear when rides, food orders, fees or subscriptions add up, or when a category jumps.</p>'}</section>`;
  },

  all() {
    return `${top('All payments')}${demoNote()}<div class="pad tools">${monthPicker()}<label><span class="sr">Search</span><input id="find" type="search" placeholder="Search a name or amount" value="${esc(find)}"></label></div><section><ol class="rows" id="found">${found()}</ol></section>`;
  },
  skipped: () => `${top('Not counted as spending')}<div class="pad">${monthPicker()}</div><section><p class="lead">These moved money without spending it, or appear twice. Tap one to see more.</p><ol class="rows">${inMonth().filter(t => t.skip).map(pay).join('')}</ol></section>`,

  connect() {
    if (S.mail?.url) return `${top('Gmail connection', '#add')}<section><div class="res"><p class="ok">✓ Connected</p><p id="prog">${checked()}</p>${S.mail.error ? `<p class="warn">${esc(S.mail.error)}</p>` : ''}</div>
      <button class="btn" data-act="sync">Check now</button></section>
      ${accounts().length ? `<section><h2>Accounts found</h2><p class="lead">Missing one? Turn on email alerts for it in that bank's app.</p><ul class="files">${accounts().map(a => `<li><span><b>${esc(a.k)}</b><small>${plural(a.n, 'alert')}</small></span></li>`).join('')}</ul></section>` : ''}
      ${S.mail.unread?.length ? `<section><h2>Emails I could not read</h2><p class="lead">These look like payments, but I could not tell who was paid. They are not counted.</p><ul class="files">${S.mail.unread.slice(0, 20).map(u => `<li><span><b>${esc(u.subject)}</b><small>${esc(u.from)} · ${dayName(u.date)}</small></span></li>`).join('')}</ul></section>` : ''}
      <section><h2>Use it on another device</h2><p class="lead">Scan this with your phone's camera to open the app there, already connected. Or copy the code and paste it on the phone's Connect Gmail screen. Anyone with this code can see your bank alerts, orders and tickets, so do not share it.</p><div id="qr"></div><button class="btn plain" data-act="copylink">Copy connection code</button></section>
      <section><button class="btn plain danger" data-act="unlink">Disconnect</button><p class="lead">To remove the permission itself, delete the Expenses Sorted project at script.google.com.</p></section>`;
    return `${top('Connect Gmail', '#add')}<section><p class="lead">Set this up once, on a computer, in about ten steps. A small script runs inside your own Google account and hands your bank alerts, orders and tickets to this app. Its permission is read-only: it cannot send, change or delete email.</p>
      <ol class="steps"><li>In each bank and card app, turn on <b>email alerts for all transactions</b>.</li>
      <li>Open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a>, signed in to the Gmail that gets those alerts. A new project opens. Name it Expenses Sorted.</li>
      <li>Delete what is in the editor, then paste this. <button class="btn plain" data-copy="script">Copy script</button></li>
      <li>Click the gear, <b>Project Settings</b>, and tick <b>Show "appsscript.json" manifest file in editor</b>.</li>
      <li>Go back to the editor, open <b>appsscript.json</b>, replace everything in it with this, and save. <button class="btn plain" data-copy="manifest">Copy settings</button></li>
      <li>Open <b>Code.gs</b>, save, choose <b>allow</b> at the top and click <b>Run</b>.</li>
      <li>Google asks for permission. Because you made this script yourself, it says the app is not verified: click <b>Advanced</b>, then <b>Go to Expenses Sorted</b>, then <b>Allow</b>.</li>
      <li>Click <b>Deploy</b>, <b>New deployment</b>. Click the gear, choose <b>Web app</b>. Keep <b>Execute as: Me</b> and <b>Who has access: Anyone</b>, then <b>Deploy</b>. Only this app has the private key the script asks for.</li>
      <li>Copy the <b>Web app URL</b> and paste it below.</li></ol>
      <label>Web app URL, or a connection code from another device<input id="link" autocomplete="off" spellcheck="false"></label><button class="btn" data-act="link">Connect</button></section>`;
  },

  add: () => `${top('Add payments')}<div class="pad"><a class="btn big" href="#connect">${S.mail?.url ? 'Gmail is connected<small>Payments arrive by themselves. Tap for details</small>' : 'Connect Gmail<small>Picks up payments by itself</small>'}</a></div><section><h2>Other ways</h2><button class="btn plain" data-act="pick">Choose a statement<small>PDF or CSV, one or many</small></button><button class="btn plain" data-act="cash">Type in a cash payment</button></section>
    <section><h2>Get your Google Pay statement</h2><ol class="steps"><li>Open Google Pay and scroll to <b>See transaction history</b>.</li><li>Tap the <b>⋮</b> next to the search bar, then <b>Get statement</b>.</li><li>Pick the dates and tap <b>Continue</b>.</li><li>Save it and choose it here. On Android, once this app is on your home screen, you can also tap <b>Share</b> and pick Expenses Sorted.</li></ol></section>
    <section><h2>Get your credit card statement</h2><p class="lead">Use the monthly PDF your bank emails you, or download it from the bank's app. If it asks for a password, the email says what it is. The password is used once and never saved.</p></section>
    ${!demo && S.files.length ? `<section><h2>Statements added</h2><ul class="files">${S.files.map(f => `<li><span><b>${esc(f.label)}</b><small>${f.from ? `${dayName(f.from)} to ${dayName(f.to)} ${f.to.slice(0, 4)} · ` : ''}${plural(f.n, 'payment')}</small></span><button data-del="${esc(f.id)}">Remove</button></li>`).join('')}</ul></section>` : ''}
    ${!demo && S.tx.length ? `<section><h2>Keep a copy</h2><p class="lead">Your data lives only on this phone. Save a backup now and then, especially before changing phones.</p><div class="two"><button class="btn plain" data-act="backup">Save backup</button><button class="btn plain" data-act="restore">Load backup</button><button class="btn plain danger" data-act="wipe">Delete everything</button></div></section>` : `<div class="pad"><button class="btn plain" data-act="restore">Load a backup</button></div>`}`,
};
const found = () => {
  const q = find.trim().toLowerCase(), num = /^[₹\d,.\s]+$/.test(q) ? q.replace(/[₹,\s]/g, '') : q, has = t => !q || `${t.name} ${t.note} ${t.raw} ${t.order ? t.order.area + ' ' + t.order.items.map(i => i.n).join(' ') : ''} ${CATS[t.cat].name} ${Math.abs(t.amt)}`.toLowerCase().includes(num), list = inMonth().filter(has), more = q && month !== 'all' ? rows.filter(has).length - list.length : 0;
  // A heading for each day, with what was spent that day. Payments that do not count are listed but not added.
  const totals = {}; for (const t of list) totals[t.date] = (totals[t.date] || 0) + (t.skip ? 0 : t.amt);
  let last = '';
  return (list.slice(0, 300).map(t => { const day = esc(paidOn({ date: t.date, time: '' })), head = t.date === last ? '' : `<li class="day"><span>${day}</span><b>${inr(totals[t.date])}</b></li>`; last = t.date; return head + pay(t).replace(day + ', ', '').replace(' · ' + day, ''); }).join('') + (list.length > 300 ? `<li class="lead">Showing the first 300 of ${list.length}. Search or pick a month to narrow it down.</li>` : '') || `<li class="lead">No payments match${month === 'all' ? '' : ' in ' + monthName(month)}.</li>`) + (more ? `<li class="lead"><button class="btn plain" data-act="everywhere">See ${more} more in other months</button></li>` : '');
};

function draw(keep) {
  refresh();
  let h = location.hash.slice(1) || 'home', arg = '';
  const m = h.match(/^(cat|place)-(.*)$/); if (m) { h = m[1]; try { arg = decodeURIComponent(m[2]); } catch { h = 'home'; } }
  if (!screens[h]) h = 'home';
  if (['home', 'cats', 'ideas'].includes(h)) came = '#' + h;
  if (!rows.length && !['add', 'connect'].includes(h)) h = S.mail?.url ? 'connect' : 'welcome';
  const open = keep ? [...view.querySelectorAll('details[open]')].map(d => d.dataset.k) : [];
  view.innerHTML = screens[h](arg);
  view.querySelectorAll('details').forEach(d => { d.open = open.includes(d.dataset.k); });
  $('#nav').hidden = h === 'welcome';
  $('#nav').innerHTML = [['home', '🧱', 'Spending'], ['ideas', '✂️', 'Save more'], ['all', '📜', 'Payments'], ['add', '➕', 'Add']].map(([k, i, n]) => `<a href="#${k}" ${k === h || (k === 'home' && ['cat', 'place', 'skipped', 'sort', 'back', 'cats'].includes(h)) ? 'aria-current="page"' : ''}><i>${i}</i>${n}</a>`).join('');
  if (h === 'connect' && S.mail?.url) drawQr();
  if (!keep) scrollTo(0, 0);
}

// ---------- small windows ----------
let toastTimer;
function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 4500); }
/** Shows a dialog and resolves with the value of the button pressed, or null. */
function ask(html, before) {
  return new Promise(done => {
    dlg.innerHTML = `<form method="dialog">${html}</form>`; dlg.returnValue = '';
    dlg.onclose = () => { if (!dlg.open) done(dlg.returnValue || null); };
    dlg.showModal(); before?.();
  });
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(''); });
const sure = (title, body, yes) => ask(`<h2>${title}</h2><p>${body}</p><button class="btn danger" value="yes">${yes}</button><button class="btn plain" value="">Cancel</button>`);
const catButtons = now => `<div class="cats">${Object.entries(CATS).map(([k, c]) => `<button value="${k}" style="--c:${c.color}" ${k === now ? 'aria-pressed="true"' : ''}><i>${c.icon}</i>${esc(c.name)}</button>`).join('')}</div>`;

async function sortPlace(key) {
  const t = rows.find(t => t.key === key); if (!t) return;
  const c = await ask(`<h2>What is ${esc(t.name)}?</h2><p>This applies to all ${plural(rows.filter(r => r.key === key).length, 'payment')}, and to new ones.</p>${catButtons(t.cat)}`);
  if (!CATS[c]) return;
  S.rules[key] = c; rows.filter(r => r.key === key && r.dir !== 'in').forEach(r => delete S.one[r.id]);
  save(); draw(true); toast(`${t.name} is now in ${CATS[c].name}`);
}
/** What was in the order. Fees, taxes and discounts make up the rest of what was paid. */
function bill(t) {
  const items = t.order?.items || []; if (!items.length) return '';
  const rest = Math.abs(t.amt) - items.reduce((a, i) => a + i.amt, 0);
  return `<h3>What you ordered</h3><ul class="bill">${items.map(i => `<li><span>${i.q > 1 ? i.q + ' × ' : ''}${esc(i.n)}</span><b>${inr(i.amt)}</b></li>`).join('')}${Math.abs(rest) >= 1 ? `<li><span>${rest > 0 ? 'Delivery, fees and taxes' : 'Discounts, after fees'}</span><b>${inr(rest)}</b></li>` : ''}</ul>`;
}
/** Splitwise publishes no way to fill in its form, so the bill is copied, ready to paste, and its app is opened. */
const canSplit = t => ['food', 'groceries'].includes(t.cat) && t.amt > 0 && !t.skip;
const splitText = t => `${t.note || t.name} ${inr(t.amt)}`;
function splitLink() {
  const ua = navigator.userAgent;
  // Without the app, or if it does not take the link, Android shows it in the Play Store, which has an Open button.
  if (/Android/i.test(ua)) return `intent://secure.splitwise.com/applinks/#Intent;scheme=https;package=com.Splitwise.SplitwiseMobile;S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=com.Splitwise.SplitwiseMobile')};end`;
  return /iPhone|iPad/i.test(ua) ? 'https://secure.splitwise.com/applinks/' : 'https://secure.splitwise.com/';
}
/** Everything bought in a category, and the payments whose shop did not email a list. */
function basket(list) {
  const items = itemsIn(list), known = list.filter(t => t.order?.items.length), rest = list.filter(t => !t.order?.items.length && t.amt > 0);
  return `<section><h2>${plural(items.length, 'thing')} you bought</h2><p class="lead">From ${plural(known.length, 'order')} worth ${inr(sum(known))}. Prices are before discounts, delivery and fees.</p><ul class="bill">${items.map(i => `<li><span>${i.q > 1 ? i.q + ' × ' : ''}${esc(i.n)}<small>${i.dates.length > 1 ? `${i.dates.length} times, last on ` : ''}${esc(dayName(i.dates[0]))}</small></span><b>${inr(i.amt)}</b></li>`).join('')}</ul></section>
    ${rest.length ? `<section><h2>No item list</h2><p class="lead">${plural(rest.length, 'payment')}, ${inr(sum(rest))}. No email listing the items was found for these. Tap one to add a note.</p><ol class="rows">${rest.sort((a, b) => b.amt - a.amt).map(pay).join('')}</ol></section>` : ''}`;
}
const splitButton = t => !canSplit(t) ? '' : `<a class="btn split" data-split="${esc(t.id)}" href="${esc(splitLink())}" ${/Android/i.test(navigator.userAgent) ? '' : 'target="_blank" rel="noopener noreferrer"'}>${S.split[t.id] ? 'Open Splitwise again' : 'Add to Splitwise'}<small>Copies “${esc(splitText(t))}” for you to paste</small></a>${S.split[t.id] ? '<button class="btn plain" value="unsplit">Remove the Splitwise tick</button>' : ''}`;
dlg.addEventListener('click', e => {
  const a = e.target.closest('[data-split]'), t = a && rows.find(t => t.id === a.dataset.split); if (!t) return;
  navigator.clipboard?.writeText(splitText(t)).catch(() => {});
  S.split[t.id] = 1; save(); toast('Copied. In Splitwise, add an expense and paste.');
  setTimeout(() => { if (dlg.open) dlg.close(''); draw(true); }, 400);   // after the link has opened
});
async function editPay(id) {
  const t = rows.find(t => t.id === id); if (!t) return;
  const fixed = ['payment', 'self'].includes(t.dir) || (t.dir === 'in' && t.skip) || /^(Also|Counted|Transfer)/.test(t.skip);
  const back = t.amt < 0, person = t.dir === 'in' && t.src === 'upi' && t.skip === 'Money you received'; let note = t.note;
  const note_ = `<label>${t.order ? 'Your note' : question(t)}<input id="note" maxlength="60" value="${esc(t.note)}" placeholder="${t.what === 'Restaurant bill' ? 'Name of the restaurant' : t.cat === 'travel' ? 'Such as Flight to Goa' : 'Add a short note'}" autocomplete="off"></label><button class="btn ${t.order ? 'plain' : ''}" value="note">Save</button>`;
  const r = await ask(`<h2>${back ? 'Money back from' : 'You paid'} ${esc(t.name)}</h2><p class="amt">${inr(Math.abs(t.amt))}</p>${splitButton(t)}
    ${t.order ? '' : note_}${bill(t)}<dl><dt>When</dt><dd>${esc(paidOn(t))}</dd>${t.order?.area ? `<dt>${t.order.kind === 'dineout' ? 'Where' : 'Trip'}</dt><dd>${esc(t.order.area)}</dd>` : ''}${kindOf(t) ? `<dt>Type</dt><dd>${esc(kindOf(t))}${lookUp(t)}</dd>` : ''}<dt>Category</dt><dd>${CATS[t.cat].icon} ${esc(CATS[t.cat].name)}</dd></dl>${t.order ? note_ : ''}
    ${person ? '<button class="btn plain" value="one">Take this off my spending</button>' : fixed ? `<p>${esc(t.skip)}. This is not counted as spending.</p>` : `<button class="btn plain" value="all">Change category for ${esc(t.name)}</button><button class="btn plain" value="one">Change only this payment</button>`}
    ${t.src === 'cash' ? `<button class="btn plain danger" value="del">${t.via === 'refund' ? 'It has not reached me after all' : 'Delete this payment'}</button>` : ''}<button class="btn plain" value="">Close</button><p><small>Bank record: ${esc(t.raw)}, ${esc(paidFrom(t))}${t.ref ? ', UPI ' + esc(t.ref) : ''}</small></p>`,
    () => { $('#note').oninput = e => { note = e.target.value.trim(); }; dlg.focus(); });
  if (r === 'note') { if (note) S.notes[id] = note; else delete S.notes[id]; save(); draw(true); return toast('Saved'); }
  if (r === 'unsplit') { delete S.split[id]; save(); return draw(true); }
  if (r === 'all') return sortPlace(t.key);
  if (r === 'del') { S.tx = S.tx.filter(x => x.id !== id); save(); return draw(true); }
  if (r === 'one') { const c = await ask(`<h2>${person ? 'What was it for?' : 'Just this payment'}</h2>${person ? '<p>It will be taken off that category.</p>' : ''}${catButtons(t.cat)}`); if (CATS[c]) { S.one[id] = c; save(); draw(true); } }
}
async function setLimit() {
  let v = '';
  const past = months().filter(m => m < localIso().slice(0, 7))[0], was = past && sum(spent(past).filter(t => !APART.includes(t.cat)));
  const r = await ask(`<h2>Monthly limit</h2><p>For everyday spending. Rent and family are not counted.${was > 0 ? ` You spent ${inr(was)} in ${MONTHS[+past.slice(5) - 1]}.` : ''}</p><label>Limit in ₹<input id="lim" type="number" inputmode="numeric" min="1" step="1" value="${+S.limit || ''}" required></label><button class="btn" value="ok">Save</button>${S.limit ? '<button class="btn plain" value="off" formnovalidate>Remove the limit</button>' : ''}<button class="btn plain" value="" formnovalidate>Cancel</button>`, () => { v = $('#lim').value; $('#lim').oninput = e => { v = e.target.value; }; });
  if (r === 'off') S.limit = 0; else if (r === 'ok' && +v > 0) S.limit = Math.round(+v); else return;
  save(); draw(true); toast(S.limit ? 'Limit saved' : 'Limit removed');
}
async function cash() {
  let v;
  const r = await ask(`<h2>Cash payment</h2><label>Amount in ₹<input id="c-amt" type="number" inputmode="decimal" min="1" step="any" required></label><label>Paid to<input id="c-name" maxlength="60" required></label><label>Date<input id="c-date" type="date" value="${localIso()}" max="${localIso()}" required></label>
    <label>Category<select id="c-cat">${Object.entries(CATS).filter(([, c]) => !c.skip).map(([k, c]) => `<option value="${k}">${c.icon} ${esc(c.name)}</option>`).join('')}</select></label><button class="btn" value="ok">Save</button><button class="btn plain" value="" formnovalidate>Cancel</button>`,
    () => $('#dlg form').addEventListener('submit', () => { v = { amt: +$('#c-amt').value, raw: $('#c-name').value.trim(), date: $('#c-date').value, cat: $('#c-cat').value }; }));
  if (r !== 'ok' || !v.raw || !(v.amt > 0)) return;
  leaveDemo();
  const id = 'cash|' + Date.now();
  S.tx.push({ id, date: v.date, time: '', raw: v.raw, amt: v.amt, dir: 'out', src: 'cash', acct: 'Cash', ref: '', file: '' }); S.one[id] = v.cat;
  if (save()) { month = v.date.slice(0, 7); location.hash = '#home'; draw(); toast('Saved'); }
}

// ---------- reading statements ----------
let pdfjs;
async function readPdf(file) {
  if (!pdfjs) { pdfjs = await import('./vendor/pdf.min.js'); pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js'; }
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, verbosity: 0 });
  let stopped = false;
  task.onPassword = async (give, why) => {
    let pw = '';
    const r = await ask(`<h2>${why === 2 ? 'That password did not work' : 'This statement has a password'}</h2><p>${esc(file.name)}</p><label>Password<input id="pw" type="password" autocomplete="off" required></label><p><small>Used once to open the file. It is never saved.</small></p><button class="btn" value="ok">Open</button><button class="btn plain" value="" formnovalidate>Skip this file</button>`,
      () => $('#dlg form').addEventListener('submit', () => { pw = $('#pw').value; }));
    dlg.innerHTML = '';
    if (r === 'ok') give(pw); else { stopped = true; task.destroy(); }
  };
  let doc;
  try { doc = await task.promise; } catch (e) { if (stopped) return null; throw new Error(e.name === 'InvalidPDFException' ? 'This file is damaged or is not a PDF.' : 'This PDF could not be opened.'); }
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) lines.push(...itemsToLines((await (await doc.getPage(p)).getTextContent()).items));
  task.destroy();
  return lines;
}
function leaveDemo() { if (demo) { demo = false; S.rules = kept.rules; S.one = kept.one; S.notRent = kept.notRent; S.notes = kept.notes; S.limit = kept.limit; S.split = kept.split; } }
let kept = {}, busy = false;

async function addFiles(files) {
  if (busy || !files.length) return;
  busy = true; const done = [];
  try {
    leaveDemo();
    for (const f of files) {
      toast(`Reading ${f.name}…`);
      try {
        const csv = /\.csv$/i.test(f.name) || f.type === 'text/csv';
        const lines = csv ? null : await readPdf(f);
        if (!csv && !lines) continue;
        const r = csv ? readCsv(await f.text()) : readStatement(lines);
        if (!r.tx.length) throw new Error('I could not find any payments in this file. Check that it is a Google Pay, PhonePe or credit card statement.');
        const have = new Set(S.tx.map(t => t.id)), id = 'f' + Date.now() + done.length, all = withIds(r.tx), fresh = all.filter(t => !have.has(t.id));
        const days = all.map(t => t.date).sort();
        if (fresh.length) { S.tx.push(...fresh.map(t => ({ ...t, file: id }))); S.files.push({ id, label: r.label, n: fresh.length, from: days[0], to: days.at(-1) }); }
        done.push({ f, r, fresh: fresh.length, again: all.length - fresh.length, last: days.at(-1) });
      } catch (e) { done.push({ f, err: e.message }); }
    }
    const good = done.filter(d => d.r);
    const saved = !good.length || save();
    if (good.length) month = good.map(d => d.last).sort().pop().slice(0, 7);
    navigator.storage?.persist?.().catch(() => {});
    draw();
    if (!done.length) return;
    await ask(`<h2>${good.length ? 'Statements read' : 'That did not work'}</h2>${saved ? '' : '<p class="warn">These could not be saved and will be gone when you close the app.</p>'}${done.map(d => d.err ? `<div class="res bad"><b>${esc(d.f.name)}</b><p>${esc(d.err)}</p></div>` : `<div class="res"><b>${esc(d.r.label)}</b><p>${plural(d.fresh, 'new payment')}${d.again ? `, ${d.again} already here` : ''}. Money out: ${inr(d.r.tx.filter(t => t.dir === 'out').reduce((a, t) => a + t.amt, 0))}.</p>
      ${d.r.check ? d.r.check.ok ? '<p class="ok">✓ Matches the total printed on the statement.</p>' : `<p class="warn">The statement says ${inr(d.r.check.printed)} was sent, but I read ${inr(d.r.check.read)}. Some payments may be missing.</p>` : '<p><small>Please compare the money out with the purchases total on your statement.</small></p>'}
      ${d.r.unread.length ? `<details><summary class="warn">${plural(d.r.unread.length, 'line')} I could not read</summary>${d.r.unread.map(u => `<small>${esc(u)}</small>`).join('')}</details>` : ''}</div>`).join('')}<button class="btn" value="ok">${good.length ? 'Show me' : 'OK'}</button>`);
    if (good.length) location.hash = '#home';
  } finally { busy = false; }
}
/** Statements shared from another app wait in a small inbox kept by the service worker. */
async function inbox() {
  if (!('caches' in self)) return;
  const box = await caches.open('paisa-inbox'), files = [];
  for (const k of await box.keys()) { const r = await box.match(k), b = await r.blob(); files.push(new File([b], decodeURIComponent(r.headers.get('x-name') || 'statement.pdf'), { type: b.type })); await box.delete(k); }
  if (files.length) addFiles(files);
}

// ---------- automatic pick-up from Gmail ----------
const GOOD_URL = /^https:\/\/script\.google\.com\/(?:a\/(?:macros\/)?[\w.-]+\/)?macros\/s\/[\w-]+\/exec$/;
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.round(m / 60), 'hour') + ' ago' : plural(Math.round(m / 1440), 'day') + ' ago'; };
const syncPill = () => demo || !S.mail?.url ? '' : `<button class="pill" data-act="sync">${syncing ? 'Checking…' : S.mail.error ? '⚠ Not updated' : S.mail.last ? 'Updated ' + ago(S.mail.last) : 'Check now'}</button>`;
const accounts = () => { const g = {}; S.tx.filter(t => t.via === 'mail').forEach(t => g[t.acct] = (g[t.acct] || 0) + 1); return Object.entries(g).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n); };
const newKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
/** The code also carries the owner's sorting, up to `room` letters of it so a QR code stays easy to scan. */
const linkCode = (room = 6000) => { const r = {}; for (const [k, c] of Object.entries(S.rules)) { r[k] = c; if (JSON.stringify(r).length > room) { delete r[k]; break; } } return pack({ u: S.mail.url, k: S.mail.key, r }); };
const pack = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function readCode(s) { try { const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); return GOOD_URL.test(j.u) && /^[0-9a-f]{48}$/.test(j.k) ? { url: j.u, key: j.k, rules: Object.fromEntries(Object.entries(j.r || {}).filter(([, c]) => Object.hasOwn(CATS, c))) } : null; } catch { return null; } }
const HOME = 'https://preetimenghwani99.github.io/expenses-sorted/';
async function drawQr() {
  try { const { default: qr } = await import('./vendor/qrcode.js'), q = qr(0, 'M'); q.addData((/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? HOME : new URL('./', location.href).href) + '#link-' + linkCode(350)); q.make(); const box = $('#qr'); if (box) box.innerHTML = q.createSvgTag({ cellSize: 5, margin: 16, scalable: true }); } catch { /* the copy button still works */ }
}

let syncing = false, tried = 0, touched = Date.now(), stale = false;   // stale: something new was saved while a form was open
/** Asks the owner's script for new bank alerts and adds the payments in them. */
function sync(loud, auto) {
  // One tab at a time, so two open copies do not both read the mail.
  return navigator.locks ? navigator.locks.request('paisa-sync', { ifAvailable: true }, lock => lock ? readMail(loud, auto) : loud && toast('Already checking in another tab.')) : readMail(loud, auto);
}
const progress = () => `Reading your bank emails: ${plural(S.tx.filter(t => t.via === 'mail').length, 'payment')} so far. The first time takes about five minutes, so keep this open.`;
const checked = () => syncing || S.mail.resume ? progress() : S.mail.last ? `Last checked ${ago(S.mail.last)}. ${plural(S.tx.filter(t => t.via === 'mail').length, 'payment')} picked up.` : 'Not checked yet.';
/** Shows what is new, unless the owner is filling something in; then it waits. Otherwise only the time of the last check changes. */
function settle() {
  // A month list stays selected long after it was used, so it only holds things up for half a minute.
  const on = document.activeElement?.tagName, busy = dlg.open || on === 'INPUT' || (on === 'SELECT' && Date.now() - touched < 3e4);
  if (stale && !busy) { stale = false; return draw(true); }
  const pill = $('.pill'), now = syncPill(), p = $('#prog');
  if (pill && now && pill.outerHTML !== now) pill.outerHTML = now;
  if (p && S.mail?.url && p.textContent !== checked()) p.textContent = checked();
}
async function readMail(loud, auto) {
  if (syncing || demo || !S.mail?.url) return;
  syncing = true; tried = Date.now(); const link = S.mail;
  if ($('.pill')) $('.pill').textContent = 'Checking…'; else if (loud) toast('Checking your bank alerts…');
  // Reading has improved since these were read: read them again. Their ids stay the same, so your own sorting is kept.
  if (link.reader === 5 && READER === 6) Object.assign(link, { reader: 6, last: 0, resume: null });   // only a new bank address: keep what is here
  if (link.reader !== READER) { S.tx = S.tx.filter(t => t.via !== 'mail'); Object.assign(link, { reader: READER, last: 0, unread: [], resume: null }); }
  let added = 0, error = '', page = link.resume?.page || '', waits = 0;
  try {
    // The first time, go back to the start of last month so there is something to compare with. Later, overlap by three days for late emails.
    const now = new Date(), since = link.resume?.since || (link.last ? link.last - 3 * 864e5 : +new Date(now.getFullYear(), now.getMonth() - 1, 1)), started = link.resume?.started || Date.now(), seen = new Set(S.tx.map(t => t.id)), unread = new Map((link.unread || []).map(u => [u.id, u]));
    for (;;) {
      let r;
      try { r = await (await fetch(link.url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: link.key, since, page }) })).json(); }
      catch { throw new Error(navigator.onLine ? 'Your Google script did not answer. Check that it is deployed as a web app with access for Anyone.' : 'You are offline. New payments will appear when you are back online.'); }
      if (r.error === 'key') throw new Error('The script has a different key. Copy the script from this app again, paste it over the old one, and deploy a new version.');
      // Google limits how much mail can be read per minute, which the first big catch-up can reach. Wait, then ask for the same page again.
      if (r.error && /quota|rate limit|too many/i.test(r.detail) && waits++ < 8) {
        if ($('.pill')) $('.pill').textContent = 'Catching up…';
        if (loud) toast(`${plural(added, 'payment')} so far. Google asked me to slow down, so I will carry on in half a minute.`);
        await new Promise(r => setTimeout(r, 30000));
        if (S.mail !== link) return;
        continue;
      }
      if (r.error) { link.resume = null; throw new Error('Google said: ' + r.detail); }
      if (S.mail !== link) return;                       // disconnected while waiting
      for (const m of r.mails) {
        if (seen.has('mail|' + m.id)) continue;
        const a = readAlert(m);
        if (a.tx) { S.tx.push({ ...a.tx, file: 'mail' }); seen.add(a.tx.id); unread.delete(m.id); added++; }
        else if (a.unread) unread.set(m.id, { id: m.id, from: m.from, subject: m.subject, date: localIso(new Date(m.at)) });
      }
      link.unread = [...unread.values()].slice(-50); page = r.next; waits = 0; link.error = '';
      link.resume = page ? { page, since, started } : null;   // closing the app half way does not start over
      if (page) { save(); if ($('#prog')) $('#prog').textContent = progress(); if (loud) toast(`${plural(added, 'payment')} so far…`); }
      if (!page) break;
    }
    link.last = started;
    // The repeat checks read order emails only when a payment came in, or every 15 minutes, to stay inside Google's daily limits.
    if (!auto || added || link.ordersAt || link.orders !== ORDERS || link.refunds !== REFUNDS || Date.now() - (link.ordersLast || 0) > 9e5) { await readOrders(link); stale = true; }
  } catch (e) { error = e.message; }
  finally { syncing = false; }
  link.error = error; save();
  if (added && (loud || month === null)) month = null;
  if (!auto || added) stale = true;
  settle();
  if (error ? loud : loud || added) toast(error || (added ? plural(added, 'new payment') + ' added' : 'You are up to date'));
  return !error;
}
/** Then the order and ticket emails, which say which restaurant, which groceries and which journey. The payments are complete without them, so a failure waits for next time. */
async function readOrders(link) {
  if (link.orders !== ORDERS) { S.orders = {}; Object.assign(link, { orders: ORDERS, ordersLast: 0, ordersAt: null }); }
  if (link.refunds !== REFUNDS) { S.refunds = {}; Object.assign(link, { refunds: REFUNDS, ordersLast: 0, ordersAt: null }); }
  const now = new Date(), started = link.ordersAt?.started || Date.now(), since = link.ordersAt?.since || (link.ordersLast ? link.ordersLast - 3 * 864e5 : +new Date(now.getFullYear(), now.getMonth() - 1, 1));
  try {
    for (let page = link.ordersAt?.page || '', n = 0, waits = 0; n < 40; n++) {
      const r = await (await fetch(link.url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: link.key, kind: 'orders', since, page }) })).json();
      if (S.mail !== link) return;
      // Google limits how much mail can be read per minute: wait, then ask for the same page again.
      if (r.error && /quota|rate limit|too many/i.test(r.detail) && waits++ < 6) { if ($('.pill')) $('.pill').textContent = 'Catching up…'; await new Promise(r => setTimeout(r, 20000)); if (S.mail !== link) return; continue; }
      if (r.kind !== 'orders') { link.ordersAt = null; return; }   // disconnected, or a script from before orders
      // A newer script can find more kinds of email, so go back over the earlier ones once.
      if ((r.v || 1) !== (link.script || 1)) { link.script = r.v || 1; link.ordersLast = 0; link.ordersAt = null; return readOrders(link); }
      for (const m of r.mails) { const o = readOrder(m), back = readRefund(m); if (o) S.orders[m.id] = o; if (back) S.refunds[m.id] = back; }
      waits = 0;
      if (!(page = r.next)) { link.ordersLast = started; link.ordersAt = null; return; }
      link.ordersAt = { page, since, started }; save();   // closing the app half way does not start over
    }
  } catch { /* tried again at the next check */ }
}
async function connect(text) {
  const s = text.trim(), code = readCode(s.replace(/^.*#link-/, ''));
  if (!code && !GOOD_URL.test(s)) return toast('That is not a web app URL. It starts with https://script.google.com and ends with /exec.');
  leaveDemo();
  if (code) S.rules = { ...code.rules, ...S.rules };
  S.mail = { ...(code ? { url: code.url, key: code.key } : { url: s, key: S.mail?.key }), last: 0, unread: [], error: '' };
  save(); location.hash = '#connect'; draw();
  if (await sync(true) && S.tx.length) location.hash = '#home';
}
/** A phone that scanned the code arrives with the connection in the address. */
async function arrive() {
  const m = location.hash.match(/^#link-(.+)$/); if (!m) return;
  history.replaceState(null, '', '#connect'); draw();
  if (!readCode(m[1])) return toast('That connection code is not complete.');
  if (await ask('<h2>Connect this device?</h2><p>Only say yes if you just scanned the code from your own Expenses Sorted app.</p><button class="btn" value="yes">Yes, connect</button><button class="btn plain" value="">Cancel</button>') === 'yes') connect(m[1]);
}
const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); toast(done); } catch {
  ask('<h2>Copy this</h2><p>Select all of it, then copy.</p><textarea id="copyme" rows="8" readonly></textarea><button class="btn plain" value="">Done</button>', () => { const t = $('#copyme'); t.value = text; t.focus(); t.select(); if (document.execCommand('copy')) { dlg.close(''); toast(done); } });
} };

const acts = {
  everywhere() { month = 'all'; draw(true); },
  limit() { setLimit(); }, sync() { sync(true); }, link() { connect($('#link').value); }, copylink() { copy(linkCode(), 'Copied. Keep it private.'); },
  async unlink() { if (await sure('Disconnect Gmail?', 'New payments will stop arriving. The ones already here stay.', 'Disconnect') === 'yes') { S.mail = null; save(); draw(); } },
  demo() { kept = { rules: S.rules, one: S.one, notRent: S.notRent, notes: S.notes, limit: S.limit, split: S.split }; S.split = {}; S.notes = {}; S.limit = 0; S.rules = {}; S.one = {}; S.notRent = {}; demo = true; month = null; location.hash = '#home'; draw(); },
  leave() { leaveDemo(); month = null; location.hash = '#add'; draw(); },
  pick() { $('#pick').click(); }, cash, restore() { $('#restore').click(); },
  backup() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...S, mail: null })], { type: 'application/json' })); a.download = `expenses-sorted-${localIso()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Backup saved to your downloads. It holds your payments, so keep it private.');
  },
  async wipe() { if (await sure('Delete everything?', 'All payments and your sorting will be removed from this phone. This cannot be undone.', 'Delete everything') === 'yes') { S = blank(); save(); month = null; location.hash = '#home'; draw(); } },
};
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.closest('dialog')) return;
  const d = b.dataset;
  if (d.act) acts[d.act]();
  else if (d.copy) {
    leaveDemo(); if (!S.mail) { S.mail = { key: newKey() }; save(); }
    copy(d.copy === 'script' ? script(S.mail.key) : MANIFEST, 'Copied. Now paste it in the editor.');
  }
  else if (d.pie) { pieBy = d.pie; draw(true); }
  else if (d.by) { by = d.by; draw(true); }
  else if (d.edit) editPay(d.edit);
  else if (d.sort) sortPlace(d.sort);
  else if (d.quick) { const n = rows.find(t => t.key === d.key)?.name; S.rules[d.key] = d.quick; save(); draw(true); toast(`${n} is now in ${CATS[d.quick].name}`); }
  else if (d.rent) { S.rules[d.rent] = 'rent'; save(); draw(true); toast('Moved to Rent'); }
  else if (d.notrent) { S.notRent[d.notrent] = 1; save(); draw(true); }
  else if (d.got) gotRefund(due.filter(r => r.id === d.got));
  else if (d.gotall) gotRefund(dueGroups().find(g => g.k === d.gotall)?.list || []);
  else if (d.notdue) {
    if (demo) return toast('This is sample data');
    if (await sure('Stop asking about this refund?', 'It will not be taken off your spending. Choose this if the shop paid you another way, such as a gift card.', 'Stop asking') !== 'yes') return;
    for (const r of dueGroups().find(g => g.k === d.notdue)?.list || []) S.notDue[r.id] = 1;
    save(); draw(true);
  }
  else if (d.del) {
    const f = S.files.find(f => f.id === d.del);
    if (f && await sure('Remove this statement?', `${plural(f.n, 'payment')} from ${esc(f.label)} will be removed. You can add the file again later.`, 'Remove') === 'yes') { S.tx = S.tx.filter(t => t.file !== f.id); S.files = S.files.filter(x => x !== f); save(); draw(true); }
  }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'month') { month = e.target.value; draw(true); }
  if (e.target.id === 'pick') { const f = [...e.target.files]; e.target.value = ''; addFiles(f); }
  if (e.target.id === 'restore') {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.v !== 1 || !Array.isArray(j.tx) || !j.tx.every(t => /^\d{4}-\d\d-\d\d$/.test(t.date) && typeof t.raw === 'string' && t.amt > 0)) throw 0;
      if (S.tx.length && !demo && await sure('Replace what is here?', 'The backup will take the place of the payments on this phone.', 'Replace') !== 'yes') return;
      demo = false; S = { ...blank(), ...j, mail: S.mail }; for (const o of [S.rules, S.one]) for (const k in o) if (!CATS[o[k]]) delete o[k];
      if (S.mail) Object.assign(S.mail, { last: 0, ordersLast: 0, ordersAt: null, resume: null });   // read the mail again, for what came after the backup
      save(); month = null; location.hash = '#home'; draw(); toast('Backup loaded'); sync();
    } catch { toast('That file is not an Expenses Sorted backup.'); }
  }
});
document.addEventListener('input', e => { if (e.target.id === 'find') { find = e.target.value; $('#found').innerHTML = found(); } });
addEventListener('hashchange', () => location.hash.startsWith('#link-') ? arrive() : draw());
// Another tab saved something: show it here too, so an older copy never overwrites it.
addEventListener('storage', e => { if (e.key === KEY && !demo && !syncing) { try { S = { ...blank(), ...JSON.parse(e.newValue || '{}') }; } catch { return; } if (!dlg.open && document.activeElement?.tagName !== 'INPUT') draw(true); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) return; touched = Date.now(); if (Date.now() - (S.mail?.last || 0) > 12e4) sync(); });

// While the app is on screen, look for new mail every two minutes. After half an hour untouched it rests until the next tap or scroll.
for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, () => { touched = Date.now(); }, { passive: true });
setInterval(() => {
  if (document.hidden || syncing) return;
  settle();
  if (Date.now() - Math.max(S.mail?.last || 0, tried) >= 12e4 && Date.now() - touched < 18e5) sync(false, true);
}, 1e4);

draw();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
inbox().catch(() => {});
if (location.hash.startsWith('#link-')) arrive(); else sync();
