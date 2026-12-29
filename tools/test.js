// Checks the statement reader against made-up statement text. Run: node tools/test.js
import assert from 'node:assert/strict';
import { readStatement, readCsv, withIds, doubles, identify } from '../parse.js';
const short = r => r.tx.map(t => [t.date, t.raw, t.amt, t.dir].join(' | '));

const g = readStatement(['Transaction statement', 'Transaction statement period Sent Received', '01 November 2026 - 30 November 2026 ₹950.50 ₹500',
  '02 Nov, 2026 Paid to SWIGGY ₹450.50', '10:32 AM UPI Transaction ID: 5123', 'Paid by HDFC Bank 1234',
  '03 Nov, 2026 Received from Asha Rao ₹500', '10:32 PM UPI Transaction ID: 5124', 'Paid to HDFC Bank 1234',
  '04 Nov, 2026 Paid to BLINKIT ₹500', '09:00 AM UPI Transaction ID: 5125', 'Paid by HDFC Bank 1234']);
assert.deepEqual(short(g), ['2026-11-02 | SWIGGY | 450.5 | out', '2026-11-03 | Asha Rao | 500 | in', '2026-11-04 | BLINKIT | 500 | out']);
assert.equal(g.check.ok, true);

const c = readStatement(['HDFC Bank Credit Card', 'XXXX9911 Statement Date 20 Nov, 2026',
  '08/11/2026| 11:00 AMAZON PAY INDIA BANGALORE + 12 C 1,349.00', '09/11/2026| 11:00 AMAZON PAY INDIA + C 349.00',
  '10/11/2026| 11:00 CC PAYMENT BPPY + C 9,000.00', '05/11/2026| 19:00 UPI-BLINKIT C 500.00', '12 Nov 26 OPENAI SUBSCR 20.00 USD 1,750.20 D', 'Total Amount Due 20/11/2026 C 3,000.00']);
assert.deepEqual(short(c), ['2026-11-08 | AMAZON PAY INDIA BANGALORE | 1349 | out', '2026-11-09 | AMAZON PAY INDIA | 349 | in', '2026-11-10 | CC PAYMENT BPPY | 9000 | payment', '2026-11-05 | UPI-BLINKIT | 500 | out', '2026-11-12 | OPENAI SUBSCR | 1750.2 | out']);
// The Blinkit payment is in both statements, so the card copy is set aside.
assert.equal(doubles(withIds([...g.tx, ...c.tx])).size, 1);
// Adding a statement twice gives the same ids; two equal payments in one statement stay apart.
const twice = [c.tx[0], c.tx[0]];
assert.deepEqual(withIds(twice), withIds(twice)); assert.equal(new Set(withIds(twice).map(t => t.id)).size, 2);
assert.equal(readStatement(['Amex Credit Card January 5, 2027', 'December 28 INDIGO AIRLINES 6,200.00']).tx[0].date, '2026-12-28');
assert.equal(readCsv('Date,Description,Amount\n03/11/2026,"BIG, SHOP","1,204.00"').tx[0].amt, 1204);
for (const [raw, cat] of [['Swiggy Instamart', 'groceries'], ['SWIGGY', 'food'], ['UBER INDIA', 'cabs'], ['House rent', 'rent'], ['CRED Club', 'cardbill'], ['JIOMART', 'groceries'], ['Jio Prepaid', 'bills'], ['Rajesh Kumar', 'people'], ['Kuber Singh', 'people'], ['Delicious Bites', 'people'], ['UBER INDIA SYSTEMS', 'cabs'], ['Sri Stationery', 'stationery'], ['SAMPLE GELATO LLP', 'food'], ['NYKAA', 'beauty'], ['SNABBIT', 'home'], ['SAMPLE HOME DECOR', 'shopping'], ['CRED CCBP', 'cardbill'], ['EMT FLIGHT', 'travel'], ['SWIGGY INSTA MART GROC', 'groceries'], ['Mall 2 Wheeler Exit 1', 'fuel'], ['MMT Passenger Railway', 'travel'], ['A B C FUEL STATION', 'fuel'], ['ABC BBPS', 'bills'], ['XYZ SOLUTIONS PRIVATE LIMITED', 'other'], ['ANTHROPIC* CLAUDE SUB', 'fun']])
  assert.equal(identify(raw, 'upi').cat, cat, raw);
console.log('All checks passed');

// ---------- bank alert emails ----------
const { readAlert, overlaps } = await import('../alerts.js');
const at = Date.parse('2026-12-12T14:00:00Z'), mail = (from, text, subject = 'Alert') => readAlert({ id: 'x', from, subject, text, at });
const line = r => r.tx ? [r.tx.date, r.tx.raw, r.tx.amt, r.tx.dir, r.tx.acct, r.tx.ref].join(' | ') : Object.keys(r)[0];
const cases = [
  ['alerts@hdfcbank.net', 'Dear Customer, Rs.450.00 has been debited from account 1234 to VPA swiggy@ybl SWIGGY LIMITED on 12-12-26. Your UPI transaction reference number is 634500000001. If you did not authorize this', '2026-12-12 | SWIGGY LIMITED | 450 | out | HDFC 1234 | 634500000001'],
  ['alerts@hdfcbank.bank.in', 'Rs. 389.00 is debited from your account ending 1234 towards VPA blinkit@axb (BLINKIT) on 12-12-26. UPI transaction reference no.: 634500000002', '2026-12-12 | BLINKIT | 389 | out | HDFC 1234 | 634500000002'],
  ['alerts@hdfcbank.net', 'Thank you for using your HDFC Bank Credit Card ending 9911 for Rs 635.00 at ZOMATO on 12-12-2026 19:32:11. After the above transaction, the available balance on your card is Rs 45,000.00', '2026-12-12 | ZOMATO | 635 | out | HDFC card 9911 | '],
  ['alerts@hdfcbank.net', 'Rs.499.00 is debited from your HDFC Bank Credit Card ending 9911 towards NETFLIX COM on 12 Dec, 2026 at 19:32:11.', '2026-12-12 | NETFLIX COM | 499 | out | HDFC card 9911 | '],
  ['credit_cards@icicibank.com', 'Dear Customer, Your ICICI Bank Credit Card XX2002 has been used for a transaction of INR 1,349.50 on Dec 12, 2026 at 07:32:11. Info: AMAZON PAY INDIA. The Available Credit Limit on your card is INR 90,000.00', '2026-12-12 | AMAZON PAY INDIA | 1349.5 | out | ICICI card 2002 | '],
  ['alerts@axisbank.com', 'Here is the summary of your transaction:\nTransaction Amount:\nINR 780\nMerchant Name:\nMYNTRA\nAxis Bank Credit Card No.\nXX7777\nDate & Time:\n12-12-2026, 19:32:11 IST\nAvailable Limit*:\nINR 12000', '2026-12-12 | MYNTRA | 780 | out | Axis card 7777 | '],
  ['alerts@axis.bank.in', 'INR 250.00 has been debited from your A/c no. XX4321 on 12-12-26, 10:11:12 IST. Transaction Info: UPI/P2M/634500000003/UBER INDIA', '2026-12-12 | UBER INDIA | 250 | out | Axis 4321 | 634500000003'],
  ['onlinesbicard@sbicard.com', 'Rs.380.00 spent on your SBI Credit Card ending 0007 at THIRD WAVE COFFEE on 12/12/26. Trxn. not done by you?', '2026-12-12 | THIRD WAVE COFFEE | 380 | out | SBI Card 0007 | '],
  ['bankalerts@kotak.com', 'Rs.120.00 sent from Kotak Bank AC X5678 to rapido@ybl on 12-12-26. UPI Ref 634500000004', '2026-12-12 | rapido@ybl | 120 | out | Kotak 5678 | 634500000004'],
  ['noreply@idfcfirstbank.com', 'INR 2,860.00 spent on your IDFC FIRST Bank Credit Card ending XX3333 at DMART on 12 DEC 2026 at 07:32 PM. Avbl Limit: INR 40,000', '2026-12-12 | DMART | 2860 | out | IDFC FIRST card 3333 | '],
  ['alerts@hdfcbank.net', 'Rs.500.00 is successfully credited to your account 1234 by VPA asha@ybl ASHA RAO on 12-12-26. Your UPI transaction reference number is 634500000005.', '2026-12-12 | ASHA RAO | 500 | in | HDFC 1234 | 634500000005'],
  ['credit_cards@icicibank.com', 'We have received payment of INR 9,000.00 towards your ICICI Bank Credit Card XX2002 on 12-DEC-26. Thank you for the payment.', /^2026-12-12 \| .* \| 9000 \| payment \| ICICI card 2002/],
  ['alerts@hdfcbank.bank.in', 'Dear Customer, Greetings from HDFC Bank! Rs.75.00 is debited from your account ending 1234 towards VPA **************abcd@hdfcbank (APPLE MEDIA SERVICES) on 12-12-26. UPI transaction reference no.: 634500000008.', '2026-12-12 | APPLE MEDIA SERVICES | 75 | out | HDFC 1234 | 634500000008'],
  ['alerts@hdfcbank.bank.in', 'Dear Customer, Greetings from HDFC Bank. We would like to inform you that Rs. 309.00 has been debited from your HDFC Bank Credit Card ending 9911 towards BLINKIT on 12 Dec, 2026 at 22:25:14 . To check your available balance, outstanding amount', '2026-12-12 | BLINKIT | 309 | out | HDFC card 9911 | '],
  ['alerts@hdfcbank.bank.in', 'Greetings from HDFC Bank! A transaction reversal of Rs. 500.00 has been initiated to your HDFC Bank Credit Card ending 9911 From Merchant: FLIPKART PAYMENTS Date Time: 12 Dec, 2026 at 15:46:51 Please allow', '2026-12-12 | FLIPKART PAYMENTS | 500 | in | HDFC card 9911 | '],
  ['alerts@hdfcbank.bank.in', 'Greetings from HDFC Bank! Your Anthropic bill, set up through E-mandate (Auto payment), has been successfully paid using your HDFC Bank Credit Card ending 9911. Transaction Details: Amount: INR 1499.00 Date: 12/12/2026 Mandate ID: Ykx To manage', '2026-12-12 | Anthropic | 1499 | out | HDFC card 9911 | '],
  ['alerts@hdfcbank.bank.in', 'There is an upcoming E-mandate (Auto payment) of INR 1499.00 for Anthropic. Amount will be debited from your HDFC Bank Credit Card ending 9911 on 14/12/2026.', 'ignore'],
  ['x@sbicard.com', 'Shop on Apollo with your SimplyCLICK SBI Card and earn for every ₹100 spent on all your essentials. To Unsubscribe, click here', 'ignore'],
  ['alerts@hdfcbank.net', '482913 is your OTP for transaction of Rs 450.00 at SWIGGY', 'ignore'],
  ['alerts@hdfcbank.net', 'Your transaction of Rs 450.00 at SWIGGY on card ending 9911 was declined.', 'ignore'],
  ['alerts@hdfcbank.net', 'Your card statement is ready. Total amount due Rs 9,000.00', 'ignore'],
  ['fake@hdfcbank.net.evil.com', 'Rs.1.00 debited at SHOP', 'ignore'], ['alerts@myhdfcbank.com', 'Rs.1.00 debited at SHOP', 'ignore'],
  ['alerts@hdfcbank.net', 'You are eligible for a pre-approved loan of Rs 5,00,000. Offer sent to select customers.', 'ignore'],
  ['credit_cards@icicibank.com', 'Your ICICI Bank Credit Card XX2002 has been used for a transaction of INR 9,500.00 on Dec 12, 2026 at 07:32:11. Info: CROMA. Convert this transaction to EMI if eligible. Never share your OTP. If the payment failed, call us.', '2026-12-12 | CROMA | 9500 | out | ICICI card 2002 | '], ['shop@example.com', 'Rs.450.00 has been debited at SHOP', 'ignore'],
];
let bad = 0;
for (const [from, text, want] of cases) { const got = line(mail(from, text)); if (want instanceof RegExp ? !want.test(got) : got !== want) { bad++; console.log('WANT', want, '\n GOT', got); } }
assert.equal(bad, 0);
const mk = (id, o) => ({ id, date: '2026-12-12', amt: 450, dir: 'out', src: 'upi', acct: 'HDFC 1234', ref: '', via: 'mail', ...o });
const { upiKind } = await import('../alerts.js');
assert.deepEqual(['VPA ****fq@ptys (C A)', 'VPA ***01@okhdfcbank (R)', 'VPA **22@ybl (S)'].map(upiKind), ['biz', 'person', '']);
assert.equal(identify('Ravi Kumar', 'upi', 'biz').cat, 'other');
const { typeOf } = await import('../parse.js');
for (const [raw, name, cat, type] of [['CTRLX TECHNOLOGIES PRIVATE LIMITED', 'Ownly', 'food', 'Food delivery'], ['MAESTROEDGE SOLUTIONS PRIVATE LIMITED', 'Snabbit', 'home', 'House help app'], ['FUCHSIA HEALTH PRIVATE LIMITED', 'Plazza', 'health', 'Medicine shop'], ['VIVISH TECHNOLOGIES PRIVATE LIMITED BBPS', 'Mygate', 'bills', 'Housing society app'], ['Centro BENGALURU X1AB', 'Centro', 'shopping', 'Shoe and fashion store'],
  ['SWIGGY INSTA MART GROC', 'Swiggy Instamart', 'groceries', 'Grocery delivery'], ['SAMPLE MEDICAL', 'Sample Medical', 'health', 'Medicine shop'], ['SAMPLE GELATO LLP', 'Sample Gelato', 'food', 'Ice cream shop'], ['A B C FUEL STATION', 'A B C Fuel Station', 'fuel', 'Petrol pump'], ['BIG BASKET', 'BigBasket', 'groceries', 'Grocery delivery']]) { const w = identify(raw, 'upi'); assert.deepEqual([w.name, w.cat, typeOf(w.name, raw)], [name, cat, type]); }
let ov = overlaps([mk('a', { ref: '1' }), mk('b', { ref: '1', dir: 'in', acct: 'ICICI 9' }), mk('c', { ref: '2' }), mk('d', { ref: '2', via: undefined, acct: 'HDFC Bank 1234' }), mk('e', {}), mk('f', { via: undefined, acct: 'HDFC card 1234', src: 'card' }), mk('g', { acct: 'Axis 5555' })]);
assert.deepEqual([[...ov.own], [...ov.dup]], [['a', 'b'], ['c', 'e']]);
ov = overlaps([mk('a', { mandate: true, amt: 1499 }), mk('b', { amt: 1499 }), mk('c', { mandate: true, amt: 99 })]);
assert.deepEqual([...ov.dup], ['a']);
console.log('Alert checks passed');

const { readOrder, matchOrders, itemsIn } = await import('../orders.js');
const om = (id, from, subject, text, when) => ({ id, from, subject, text, at: Date.parse(when + ':00+05:30') });
const mails = [
  om('f', 'Swiggy <noreply@swiggy.in>', 'Your Swiggy order was successfully delivered', '₹5 saved with Swiggy\nORDER JOURNEY\nTest Foods\nSome Road\nBILL DETAILS\nVeg Thali x1\n₹150\nLime Soda x2\n₹1,210\nRestaurant Packaging\n₹30\nDiscount Applied (A)\n- ₹20.00\nPaid Via Credit/Debit card\n₹365\nDisclaimer', '2026-06-10T20:55'),
  om('d', 'noreply@swiggy.in', 'Swiggy Dineout Payment received for order ID: 1', 'Your Swiggy Dineout payment of Rs. 840 at X\nPaid to: Test Grill & Bar, Old Town, Pune\nBill Details\nTotal Bill\n₹1050\nTotal Paid\n₹840\n₹', '2026-06-10T14:06'),
  om('b', 'noreply@swiggy.in', 'You just booked a fabulous deal at Test Grill & Bar, Old Town, Pune', 'x', '2026-06-10T13:41'),
  om('g', 'noreply@instamart.in', 'Your Instamart order was successfully delivered', 'Order Items\n2 x Brown Bread\n₹80.00\n1 x Green Tea\n₹45.00\nOrder Summary\nItem Bill\n₹125.00\nGrand Total\n₹155.00', '2026-06-10T10:50'),
  om('p', 'donotreply@smartbuyoffers.co', 'Your Flight Booking with SmartBuy is Successful - Order 1', 'Departure Flight\nMumbai to Chennai\n| Mon, 09 Jun 2026 20:50\n|\nConvenience Fee (Non-Refundable)\n₹ 300\nTotal\n₹ 6,540\nPaid', '2026-06-02T18:33'),
  om('t', 'Railservice@makemytrip.com', 'MakeMyTrip rail e-ticket for booking id 1', 'Booked From:\nPUNE JN (PUNE)\nStart Date* 24 May 2026\nPUNE JN (PUNE)\nDeparture* 09:15 24 May 2026\nTo:\nNagpur Jn (NGP)\nArrival* 21:05\n1.\nA B\n26\nMale\n2.\nC D\n26\nFemale\nTotal Fare (all inclusive)\n₹ 912.50', '2026-05-18T11:28'),
  om('x', 'noreply@swiggy.in', 'Alert : Payment Failed for your Order #1', 'x', '2026-06-10T14:06')];
const read = {}; for (const m of mails) { const o = readOrder(m); if (o) read[m.id] = o; }
assert.deepEqual(Object.values(read).map(o => [o.title, o.area, o.total, o.items.map(i => i.q + i.n + i.amt).join()]), [['Test Foods', '', 365, '1Veg Thali150,2Lime Soda1210'], ['Test Grill & Bar', 'Old Town, Pune', 840, ''], ['Test Grill & Bar', 'Old Town, Pune', 0, ''],
  ['Swiggy Instamart', '', 155, '2Brown Bread80,1Green Tea45'], ['Flight to Chennai', 'From Mumbai, 9 Jun 2026', 6540, ''], ['Train to Nagpur', 'From Pune, 24 May 2026, 2 people', 912.50, '']]);
const pt = (id, date, time, raw, amt) => ({ id, date, time, raw, amt, dir: 'out' });
const hit = matchOrders([pt('1', '2026-06-10', '20:10', 'SWIGGY FOOD', 365), pt('2', '2026-06-10', '14:05', 'DINEOUT CO IN', 840), pt('3', '2026-06-10', '13:40', 'DINEOUT CO IN', 50), pt('4', '2026-06-10', '10:20', 'SWIGGY E COM', 155), pt('5', '2026-06-02', '18:30', 'EMT FLIGHT', 6540), pt('6', '2026-05-18', '11:25', 'MMT Passenger Railway', 912.50), pt('7', '2026-06-11', '00:30', 'ZEPTO', 365), pt('8', '2026-06-05', '05:37', 'SWIGGY FOOD', 365)], read);
assert.deepEqual(Object.entries(hit).map(([k, o]) => k + o.kind).join(), '1food,2dineout,3dineout,4grocery,5flight,6train');
const one = (o, ...t) => Object.keys(matchOrders(t, { a: { items: [], area: '', at: Date.parse('2026-06-10T13:00:00+05:30'), ...o } })).join();
assert.equal(one({ kind: 'food', total: 300 }, pt('late', '2026-06-10', '17:30', 'SWIGGY FOOD', 300)), 'late');
assert.equal(one({ kind: 'flight', total: 5000 }, pt('points', '2026-06-10', '12:58', 'GOIBIBO FLIGHT', 4200)), 'points');
assert.equal(one({ kind: 'flight', total: 5000 }, pt('no', '2026-06-10', '10:58', 'GOIBIBO FLIGHT', 4200), pt('no2', '2026-06-10', '12:58', 'GOIBIBO FLIGHT', 900)), '');
assert.equal(one({ kind: 'food', total: 300 }, pt('no', '2026-06-10', '12:50', 'SWIGGY FOOD', 280)), '');
assert.equal(one({ kind: 'grocery', total: 300 }, pt('unnamed', '2026-06-10', '12:50', 'ecom@icici', 300)), 'unnamed');
assert.equal(identify('1234@okaxis', 'upi').name, 'UPI ID 1234@okaxis');
assert.deepEqual([identify('TFS SAMPLE AIRPORT SER', 'card').cat, identify('SAMPLE ART OF INDIA', 'card').cat, identify("Domino's Pizza", 'card').name], ['travel', 'shopping', "Domino's"]);
assert.equal(one({ kind: 'grocery', total: 200.06 }, pt('round', '2026-06-10', '12:50', 'SWIGGY INSTAMART', 199)), 'round');
assert.equal(one({ kind: 'grocery', total: 202 }, pt('no', '2026-06-10', '12:50', 'SWIGGY INSTAMART', 199)), '');
assert.deepEqual(itemsIn([{ date: '2026-06-10', order: { items: [{ n: 'Brown Bread', q: 1, amt: 40 }, { n: 'Rice', q: 1, amt: 70 }] } }, { date: '2026-06-12', order: { items: [{ n: 'brown bread', q: 2, amt: 80 }] } }, { date: '2026-06-13' }]),
  [{ n: 'Brown Bread', q: 3, amt: 120, dates: ['2026-06-12', '2026-06-10'] }, { n: 'Rice', q: 1, amt: 70, dates: ['2026-06-10'] }]);
console.log('Order checks passed');

// Refund emails: made-up shops' wording, amounts and dates.
const { readRefund, matchRefunds } = await import('../refunds.js');
const rm = (from, subject, text, when) => readRefund(om('r', from, subject, text, when));
const ny = (amt, mode, word, when) => rm('Nykaa refunds <refunds@nykaa.com>', 'Refund for your Nykaa Fashion Order No. NYK-1-2', 'Dear Customer,\nWe have ' + word + ' the refund today and\nit will reflect in your account within 5-7.\nOrder No: NYK-1-2\nAmount: ' + amt + '\nRefund Mode: ' + mode + '\nLet us hang out?', when);
const rz = (amt, when) => rm('Payments <no-reply@razorpay.com>', 'Refund successful for NYKAA', 'NYKAA\n₹' + amt + '\n Refund has been initiated\nRefund Id rfnd_X\nPayment Amount ₹ 3,000 . 00\nPayment Via\nme@okbank\nUpi\nRRN\nRefund reference number is', when);
const my = (text, when) => rm('Myntra Updates <updates@myntra.com>', 'Your Myntra return request processed.', text, when);
assert.deepEqual(ny('INR 1,250.5', 'UPI Account', 'initiated', '2026-06-10T10:00'), { shop: 'Nykaa', amt: 1250.5, how: 'upi', by: 'start', order: 'NYK-1-2', date: '2026-06-10' });
assert.deepEqual(rz('1,250.50', '2026-06-10T09:00'), { shop: 'Nykaa', amt: 1250.5, how: 'upi', by: 'gateway', order: '', date: '2026-06-10' });
assert.deepEqual(my('Return request completed\nRefund Processed\nReturn number: 1\nRefund amount : Rs. 725.00\nARN Number: 2', '2026-06-12T09:00'), { shop: 'Myntra', amt: 725, how: '', by: 'done', order: '1', date: '2026-06-12' });
assert.deepEqual(my("We've Initiated YourRefund\nRefund Amount\n₹ 725.00\nRefund initiated\nRefund To\nHDFC Credit Card ending in 1111\nPlease", '2026-06-10T09:00'), { shop: 'Myntra', amt: 725, how: 'card', by: 'start', order: '', date: '2026-06-10' });
assert.equal(rm('refunds@nykaa.com.evil.example', 'Refund for your Nykaa Order No. 1', 'Amount: 5', '2026-06-10T09:00'), null);
// The same order bought twice, once by card and once by UPI, with two parts of the same amount, and every part announced three times.
const told = [], tell = r => told.push(r);
for (const amt of ['500.25', '500.25', '800']) { tell(rz(amt, '2026-06-10T09:00')); for (const mode of ['UPI Account', 'Credit Card']) { tell(ny(amt, mode, 'initiated', '2026-06-10T10:00')); tell(ny(amt, mode, 'initiated', '2026-06-12T10:00')); tell(ny(amt, mode, 'processed', '2026-06-13T10:00')); } }
const inn = (id, src, amt, o) => ({ id, src, amt, dir: 'in', date: '2026-06-10', time: '', raw: 'NYKAA', acct: '', ...o }), cardIn = [inn('c1', 'card', 500.25), inn('c2', 'card', 500.25), inn('c3', 'card', 800)];
let rf = matchRefunds(cardIn, told);
assert.deepEqual([rf.due.map(r => r.how + r.amt).sort(), Object.keys(rf.came).sort(), rf.twice.size], [['upi500.25', 'upi500.25', 'upi800'], ['c1', 'c2', 'c3'], 0]);
const hand = rf.due.find(r => r.amt === 800), mine = inn(hand.id, 'cash', 800, { via: 'refund' });
assert.deepEqual(matchRefunds([...cardIn, mine], told).due.map(r => r.amt), [500.25, 500.25]);
// The bank reports it later: counted once. A person sending the same amount is not the shop.
rf = matchRefunds([...cardIn, mine, inn('u', 'upi', 800, { raw: 'pay.123@somebank', date: '2026-06-14' })], told);
assert.deepEqual([[...rf.twice], rf.came.u?.shop, rf.due.length], [[hand.id], 'Nykaa', 2]);
assert.equal(matchRefunds([...cardIn, inn('p', 'upi', 800, { raw: '99@okhdfcbank', kind: 'person' })], told).came.p, undefined);
assert.equal(matchRefunds([...cardIn, inn('old', 'upi', 800, { date: '2026-04-01' })], told).due.length, 3);
// Two orders with the same amount are two refunds.
const two = ['A-1', 'A-2'].map(order => ({ shop: 'Nykaa', amt: 90, how: 'upi', by: 'start', order, date: '2026-06-10' }));
assert.equal(matchRefunds([], [...two, { ...two[0], by: 'done', date: '2026-06-12' }]).due.length, 2);
console.log('Refund checks passed');
