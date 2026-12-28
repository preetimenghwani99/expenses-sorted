// Turns statement text into payments, and payments into categories.
// No browser code in here, so tools/test.js can check it on its own.

export const CATS = {
  food:      { name: 'Food & restaurants', icon: '🍜', color: '#FF9A4D' },
  groceries: { name: 'Groceries',         icon: '🥦', color: '#6FD66B' },
  cabs:      { name: 'Cabs, autos & metro', icon: '🚕', color: '#FFD23F' },
  rent:      { name: 'Rent',              icon: '🏠', color: '#7C8CFF' },
  home:      { name: 'House help & repairs', icon: '🧹', color: '#C8D46A' },
  family:    { name: 'Family',            icon: '👪', color: '#22C3A6' },
  shopping:  { name: 'Shopping',          icon: '🛍️', color: '#FF8AC4' },
  bills:     { name: 'Phone, internet & power', icon: '💡', color: '#5CD6E8' },
  fun:       { name: 'Apps, movies & outings', icon: '🎬', color: '#C9A0FF' },
  health:    { name: 'Medicine & doctor', icon: '💊', color: '#EB4F4F' },
  beauty:    { name: 'Beauty & salon',    icon: '💄', color: '#F5A3E0' },
  travel:    { name: 'Flights, trains & hotels', icon: '✈️', color: '#62C6FA' },
  fuel:      { name: 'Petrol & parking',  icon: '⛽', color: '#DDB78F' },
  education: { name: 'School & courses',  icon: '📚', color: '#B4E84A' },
  stationery: { name: 'Stationery & printing', icon: '✏️', color: '#F7E463' },
  loans:     { name: 'Loan payments (EMI)', icon: '🏦', color: '#F2ABAB' },
  insurance: { name: 'Insurance & tax',   icon: '☂️', color: '#9ADFC8' },
  fees:      { name: 'Bank charges',      icon: '🧾', color: '#FF7A6B' },
  people:    { name: 'Paid to people', icon: '🙋', color: '#FFC9A3' },
  other:     { name: 'Not sorted yet',    icon: '❔', color: '#CFCAD9' },
  // Money that moved but was not spent. Kept out of every total.
  cardbill:  { name: 'Card bill payments', icon: '💳', color: '#CFCAD9', skip: true },
  invest:    { name: 'Savings & investments', icon: '🌱', color: '#CFCAD9', skip: true },
  self:      { name: 'Own account transfers', icon: '🔁', color: '#CFCAD9', skip: true },
};

// [pattern, name to show, category]. First match wins, so narrow ones go first.
const BRANDS = [
  // Registered company names that hide a well-known app or shop. Add new ones here.
  [/ctrlx tech/, 'Ownly', 'food'], [/bundl tech/, 'Swiggy', 'food'], [/maestroedge/, 'Snabbit', 'home'], [/fuchsia health/, 'Plazza', 'health'], [/vivish tech/, 'Mygate', 'bills'],
  [/kiranakart/, 'Zepto', 'groceries'], [/dreamplug/, 'CRED', 'cardbill'], [/^centro\b(?!.*(cafe|hotel|restaurant))/, 'Centro', 'shopping'],
  [/insta ?mart/, 'Swiggy Instamart', 'groceries'], [/dineout/, 'Dineout', 'food'], [/swiggy/, 'Swiggy', 'food'],
  [/zomato/, 'Zomato', 'food'], [/eat\s?club/, 'EatClub', 'food'], [/domino'?s|jubilant food/, "Domino's", 'food'],
  [/mc\s?donald|hardcastle/, "McDonald's", 'food'], [/\bkfc\b/, 'KFC', 'food'], [/burger king/, 'Burger King', 'food'],
  [/pizza hut/, 'Pizza Hut', 'food'], [/starbucks/, 'Starbucks', 'food'], [/chaayos/, 'Chaayos', 'food'],
  [/blue tokai/, 'Blue Tokai', 'food'], [/third wave/, 'Third Wave Coffee', 'food'], [/haldiram/, "Haldiram's", 'food'],
  [/elior/, 'Elior', 'food'], [/\budupi|vending|grab and go/, null, 'food'],
  [/faasos|rebel foods|behrouz/, 'Rebel Foods', 'food'], [/\bsubway\b/, 'Subway', 'food'],
  [/blinkit|blink commerce|grofers/, 'Blinkit', 'groceries'], [/smart (bazaar|bazar|point)/, 'Smart Bazaar', 'groceries'], [/first ?club/, 'FirstClub', 'groceries'], [/zepto(?!lab)/, 'Zepto', 'groceries'], [/big\s?basket|bbnow|innovative retail/, 'BigBasket', 'groceries'],
  [/\bd\s?mart\b|avenue supermart/, 'DMart', 'groceries'], [/jio\s?mart/, 'JioMart', 'groceries'], [/reliance (fresh|smart)/, 'Reliance Fresh', 'groceries'],
  [/country delight/, 'Country Delight', 'groceries'], [/milk\s?basket/, 'Milkbasket', 'groceries'], [/\blicious/, 'Licious', 'groceries'],
  [/nature'?s basket/, "Nature's Basket", 'groceries'], [/spencer'?s/, "Spencer's", 'groceries'],
  [/quick ?ride/, 'Quick Ride', 'cabs'], [/\buber/, 'Uber', 'cabs'], [/\bola\b|ani tech|olacabs/, 'Ola', 'cabs'], [/rapido|roppen/, 'Rapido', 'cabs'], [/namma yatri/, 'Namma Yatri', 'cabs'],
  [/blu\s?smart/, 'BluSmart', 'cabs'], [/\bmeru\b/, 'Meru', 'cabs'], [/metro rail|\b(dmrc|bmrcl|mmrda|hmrl|cmrl)\b|delhi metro|namma metro/, 'Metro', 'cabs'],
  [/make\s?my\s?trip|\bmmt\b/, 'MakeMyTrip', 'travel'], [/ease\s?my\s?trip|\bemt\b/, 'EaseMyTrip', 'travel'], [/hosteller|zostel|^tfs\b|\bairport\b/, null, 'travel'], [/goibibo/, 'Goibibo', 'travel'], [/yatra online/, 'Yatra', 'travel'], [/clear\s?trip/, 'Cleartrip', 'travel'],
  [/ixigo/, 'ixigo', 'travel'], [/irctc|indian railway/, 'IRCTC', 'travel'], [/indigo|interglobe/, 'IndiGo', 'travel'], [/air india/, 'Air India', 'travel'],
  [/akasa/, 'Akasa Air', 'travel'], [/red\s?bus/, 'redBus', 'travel'], [/\boyo\b/, 'OYO', 'travel'], [/airbnb/, 'Airbnb', 'travel'], [/booking\.com/, 'Booking.com', 'travel'], [/agoda/, 'Agoda', 'travel'],
  [/amazon prime|prime video/, 'Amazon Prime', 'fun'], [/netflix/, 'Netflix', 'fun'], [/hotstar/, 'JioHotstar', 'fun'], [/spotify/, 'Spotify', 'fun'],
  [/you\s?tube|google\s?\*?\s?youtube/, 'YouTube', 'fun'], [/apple\.com|apple (media )?services|itunes/, 'Apple', 'fun'], [/google (play|one)|playstore/, 'Google Play', 'fun'],
  [/sony\s?liv/, 'SonyLIV', 'fun'], [/\bzee5\b/, 'ZEE5', 'fun'], [/audible/, 'Audible', 'fun'], [/openai|chatgpt/, 'ChatGPT', 'fun'], [/claude\.ai|anthropic/, 'Claude', 'fun'],
  [/\bcanva\b/, 'Canva', 'fun'], [/book\s?my\s?show|bigtree/, 'BookMyShow', 'fun'], [/\bpvr\b|\binox\b/, 'PVR INOX', 'fun'], [/cinepolis/, 'Cinepolis', 'fun'],
  [/amazon|\bamzn\b/, 'Amazon', 'shopping'], [/flipkart/, 'Flipkart', 'shopping'], [/myntra/, 'Myntra', 'shopping'], [/\bajio\b/, 'AJIO', 'shopping'],
  [/meesho|fashnear/, 'Meesho', 'shopping'], [/tata\s?cliq/, 'Tata CLiQ', 'shopping'], [/\bh\s?&\s?m\b|hennes/, 'H&M', 'shopping'], [/\bzara\b|inditex/, 'Zara', 'shopping'],
  [/uniqlo/, 'Uniqlo', 'shopping'], [/westside|trent l/, 'Westside', 'shopping'], [/zudio/, 'Zudio', 'shopping'], [/decathlon/, 'Decathlon', 'shopping'], [/\bikea\b/, 'IKEA', 'shopping'],
  [/croma\b/, 'Croma', 'shopping'], [/reliance digital/, 'Reliance Digital', 'shopping'], [/lifestyle int/, 'Lifestyle', 'shopping'], [/shoppers stop/, 'Shoppers Stop', 'shopping'], [/lenskart/, 'Lenskart', 'shopping'], [/pepperfry/, 'Pepperfry', 'shopping'],
  [/nykaa|fsn e/, 'Nykaa', 'beauty'], [/apollo/, 'Apollo', 'health'], [/pharm\s?easy/, 'PharmEasy', 'health'], [/tata 1\s?mg|\b1mg\b/, 'Tata 1mg', 'health'], [/netmeds/, 'Netmeds', 'health'],
  [/med\s?plus/, 'MedPlus', 'health'], [/practo/, 'Practo', 'health'], [/cult\s?\.?fit|curefit/, 'Cult.fit', 'health'], [/urban\s?(company|clap)/, 'Urban Company', 'beauty'],
  [/airtel/, 'Airtel', 'bills'], [/\bjio(?!mart)/, 'Jio', 'bills'], [/vodafone|\bvi (prepaid|postpaid)/, 'Vi', 'bills'], [/\bbsnl\b/, 'BSNL', 'bills'], [/act fibernet|atria conv/, 'ACT Fibernet', 'bills'],
  [/tata\s?play|tata\s?sky/, 'Tata Play', 'bills'], [/electricity|\b(bescom|msedcl|mahadiscom|bses|tpddl|tneb|tangedco|uppcl|pspcl|wbsedcl|cesc)\b|adani elec|tata power/, null, 'bills'],
  [/\b(igl|mgl)\b|indraprastha gas|mahanagar gas|\bindane\b|bharat ?gas|hp gas|water board|broadband|recharge|postpaid|prepaid/, null, 'bills'],
  [/indian ?oil|\biocl?\b/, 'IndianOil', 'fuel'], [/bharat petro|\bbpcl\b/, 'Bharat Petroleum', 'fuel'], [/hindustan petro|\bhpcl\b/, 'Hindustan Petroleum', 'fuel'], [/fast\s?tag/, 'FASTag', 'fuel'],
  [/petrol|fuel|wheeler|filling station|service station|\bshell\b|parking|automobile|motors\b/, null, 'fuel'],
  [/snabbit/, 'Snabbit', 'home'], [/^pronto\b/, 'Pronto', 'home'], [/no\s?broker/, 'NoBroker', 'rent'], [/\brent\b|landlord|\bstanza living\b|zolo|\bhostel\b|paying guest/, null, 'rent'], [/society maint|maintenance|mygate|apartment|plumb|carpenter|laundry|dry ?clean/, null, 'home'],
  [/zerodha/, 'Zerodha', 'invest'], [/groww|nextbillion/, 'Groww', 'invest'], [/upstox/, 'Upstox', 'invest'], [/\bind\s?money\b/, 'INDmoney', 'invest'], [/kuvera/, 'Kuvera', 'invest'],
  [/mutual fund|\bsip\b|\bnps\b|\bppf\b|indian clearing|\biccl\b|smallcase/, null, 'invest'],
  [/^cred$|\bcred (club|pay)?\b|credit card|card (bill|payment)|\bbillpay\b.*card/, null, 'cardbill'],
  [/\bbbps\b|euronet|bill ?desk/, null, 'bills'],
  [/interest|late (payment )?fee|finance charge|annual fee|membership fee|joining fee|\b[cis]?gst\b|over ?limit|markup|surcharge|cash advance fee|processing fee/, null, 'fees'],
  [/\bemi\b|\bloan\b|bajaj fin|home credit|kreditbee|snapmint|lazypay|\bsimpl\b/, null, 'loans'],
  [/insurance|\blic\b|policy\s?bazaar|\backo\b|go digit|income tax|\bcbdt\b|star health/, null, 'insurance'],
  [/udemy/, 'Udemy', 'education'], [/coursera/, 'Coursera', 'education'], [/school|college|university|institute|academy|tuition|coaching/, null, 'education'],
  [/stationer|xerox|photocop|\bprint(s|ers|ing)?\b|book ?(store|shop|depot)/, null, 'stationery'],
  [/restaurant|\bcafe\b|caf[eé]|coffee|bakery|bakers|sweets|dhaba|biryani|\btea\b|chai\b|juice|foods?\b|kitchen|pizza|burger|ice ?cream|\bbar\b|caterers|canteen|tiffin|momo|eatery|\bdosa\b|gelato|namkeen|pop ?corn/, null, 'food'],
  [/kirana|provision|supermarket|super ?mart|grocer|vegetable|fruits?\b|\bdairy\b|\bmilk\b|\bdudh\b|\bdahi\b|general stores?|fresh\b|\bmart\b/, null, 'groceries'],
  [/salon|parlou?r|\bspa\b/, null, 'beauty'],
  [/medical|pharma|\bhealth|chemist|hospital|clinic|diagnostic|dental|\bdr\.? |\bgym\b|fitness|\blab\b/, null, 'health'],
  [/\btaxi\b|\bcabs?\b|\bauto\b|rickshaw/, null, 'cabs'], [/\bhotels?\b|resort|airlines?|airways|travels?\b|tours?\b|holidays/, null, 'travel'],
  [/fashion|garments?|textile|sarees?|jewell|footwear|electronics|mobiles?\b|furnitur|lifestyle|boutique|retail|\bdecor\b|\bart of\b|handicraft|handloom|emporium|stores?\b/, null, 'shopping'],
  [/\bpark\b|museum|\bzoo\b|theatre|cinema/, null, 'fun'],
];

const CITIES = 'bangalore|bengaluru|mumbai|new delhi|delhi|gurgaon|gurugram|noida|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|lucknow|indore|nagpur|chandigarh|thane|navi mumbai|surat|kochi|bhopal|raipur';
const titled = s => s.toLowerCase().replace(/(^|[\s.&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

export function tidyName(raw) {
  let s = raw.replace(/\s+/g, ' ').trim()
    .replace(/^(upi|pos|ecom|vps|ibkl|ref)[-_/ *]+/i, '').replace(/^\d{6,}[-_/ ]*/, '')
    .replace(/^(paytm|raz|razorpay|pyu|payu|payu money|ind|cca|ccavenue|bill ?desk|cf|cashfree|phonepe)\s*[*_-]\s*/i, '')
    .replace(/@\w+/g, '').replace(/[-_/ ]*\d{6,}\b/g, '');
  const tail = new RegExp(`[\\s,]+(${CITIES}|in|ind|(?<!\\bof )india|www\\.\\S+)\\.?$`, 'i');
  s = s.replace(new RegExp(`(\\w{3,})\\s+(?:${CITIES})\\s+(?=\\w*\\d)\\w{3,8}$`, 'i'), '$1');   // "Shop CITY X1AB"
  while (tail.test(s)) s = s.replace(tail, '');
  s = s.replace(/[\s,*_-]+$/, '').trim();
  s = s.replace(/\s+bbps$/i, '');
  s = s.replace(/[\s,]+(private limited|pvt\.? ?ltd\.?|private|limited|ltd\.?|llp)$/i, '').trim() || s;   // nobody calls a shop "Private Limited"
  if (/@/.test(raw) && !/[a-z]{2}/i.test(s)) return 'UPI ID ' + raw.trim();   // only a number before the @: the whole ID says more
  return s ? (s === s.toUpperCase() || s === s.toLowerCase() ? titled(s) : s) : raw.trim();
}

/** What was bought, when the bank's wording gives it away. */
export function bought(raw) {
  const s = raw.toLowerCase();
  return /dineout/.test(s) ? 'Restaurant bill' : /flight|airlines?|airways|indigo|akasa|air india/.test(s) ? 'Flight' : /railway|irctc|\btrain/.test(s) ? 'Train ticket' : /hotel|hosteller|zostel|\boyo\b|airbnb/.test(s) ? 'Stay' : /red\s?bus/.test(s) ? 'Bus ticket' : '';
}
// What kind of business it is, in a few plain words. The first match wins, so the exact names come before the general words.
const TYPES = [
  [/insta ?mart|blinkit|zepto|bigbasket|jiomart|firstclub/, 'Grocery delivery'], [/dineout/, 'Restaurant booking'], [/swiggy|zomato|ownly|eatclub/, 'Food delivery'], [/elior|canteen|caterers/, 'Canteen'], [/vending/, 'Vending machine'],
  [/starbucks|coffee|\bcafe\b|chaayos|blue tokai|\btea\b|chai\b/, 'Cafe'], [/pizza|domino/, 'Pizza place'], [/gelato|ice ?cream/, 'Ice cream shop'], [/bakery|bakers|sweets|namkeen|haldiram|pop ?corn/, 'Snacks and sweets'], [/restaurant|kitchen|dhaba|biryani|udupi|\bdosa\b|kfc|mcdonald|burger|subway/, 'Restaurant'],
  [/\bmilk\b|dairy|\bdudh\b|\bdahi\b|country delight/, 'Milk and dairy'], [/vegetable|fruit/, 'Fruit and vegetables'], [/smart bazaar|d ?mart|super ?market|reliance fresh|spencer/, 'Supermarket'], [/kirana|provision|general store|grocer/, 'Grocery shop'],
  [/quick ride/, 'Carpool app'], [/metro\b(?! brands)/, 'Metro train'], [/uber|\bola\b|rapido|namma yatri|blusmart|meru|taxi|\bcabs?\b|rickshaw|\bauto\b/, 'Cab or auto'],
  [/airlines?|airways|akasa|indigo|air india/, 'Airline'], [/^tfs\b|\bairport\b/, 'Airport lounge or shop'], [/hosteller|zostel|hotels?\b|resort|\boyo\b|airbnb/, 'Hotel or hostel'], [/irctc/, 'Railways'], [/easemytrip|makemytrip|goibibo|cleartrip|ixigo|yatra|booking\.com|agoda|travels?\b|tours?\b/, 'Travel booking'],
  [/snabbit|pronto/, 'House help app'], [/mygate/, 'Housing society app'], [/plumb|carpenter/, 'Home repairs'], [/laundry|dry ?clean/, 'Laundry'],
  [/nykaa/, 'Beauty shop'], [/salon|parlou?r|\bspa\b|urban company/, 'Salon'], [/plazza|1mg|pharm|apollo|medplus|netmeds|medical|chemist/, 'Medicine shop'], [/hospital|clinic|\bdr\b|practo|dental/, 'Doctor or clinic'], [/diagnostic|\blab\b/, 'Medical tests'], [/\bgym\b|fitness|cult\.fit/, 'Gym'],
  [/parking|wheeler/, 'Parking'], [/fuel|petrol|indianoil|\bshell\b|filling station/, 'Petrol pump'], [/fastag/, 'Road toll'], [/electric|bescom|tata power/, 'Electricity'], [/airtel|\bjio\b|\bvi\b|bsnl|recharge|broadband|fibernet/, 'Phone or internet'], [/euronet|bbps|bill ?desk/, 'Bill payment service'],
  [/netflix|hotstar|prime|sonyliv|zee5|spotify|youtube|audible/, 'Movies and music app'], [/claude|chatgpt|canva/, 'AI or design app'], [/^apple|google play/, 'App store'], [/bookmyshow|pvr|cinepolis|cinema|theatre/, 'Cinema'], [/\bpark\b|museum|\bzoo\b/, 'Park or sight'],
  [/amazon|flipkart|meesho/, 'Online shopping'], [/centro/, 'Shoe and fashion store'], [/myntra|ajio|zara|h&m|zudio|westside|uniqlo|fashion|garment|saree|boutique|textile/, 'Clothes shop'], [/footwear/, 'Shoe shop'], [/decor|ikea|pepperfry|furnitur/, 'Home decor shop'], [/croma|electronics|mobiles?\b|reliance digital/, 'Electronics shop'], [/jewell/, 'Jeweller'], [/lenskart/, 'Glasses shop'],
  [/stationer|book ?(store|shop|depot)/, 'Stationery shop'], [/xerox|photocop|\bprint/, 'Printing shop'], [/school|college|university|institute|academy|tuition|coaching/, 'School or classes'], [/snapmint|lazypay|\bsimpl\b|\bloan\b|bajaj fin/, 'Pay-later or loan company'], [/insurance|policy|\backo\b/, 'Insurance'],
];
/** Only for names already recognised as a shop, so nobody's surname turns into one. */
export const typeOf = (name, raw) => { const s = (name + ' ' + raw).toLowerCase(); return TYPES.find(([re]) => re.test(s))?.[1] || ''; };
/** What a payee's name says about it: { name, cat, sure }. */
export function identify(raw, src, kind) {
  if (/^ecom@/i.test(raw)) return { name: 'Online shop (bank did not name it)', cat: 'other', sure: false };
  const low = raw.toLowerCase().replace(/[_*/]+/g, ' ');
  for (const [re, name, cat] of BRANDS) if (re.test(low)) return { name: name || tidyName(raw), cat, sure: true };
  // UPI payees with no shop-like word are usually people, or shops run under the owner's own name.
  return { name: tidyName(raw), cat: src === 'card' || kind === 'biz' || /\b(private|pvt|limited|ltd|llp|enterprises|solutions|technologies|industries|services)\b/.test(low) ? 'other' : 'people', sure: false };
}
export const keyOf = name => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '') || 'unknown';

// ---------- dates and amounts ----------
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MRE = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const iso = (y, m, d) => {
  y = +y; if (y < 100) y += 2000;
  const t = new Date(Date.UTC(y, m - 1, +d));
  return y > 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : null;
};
const mon = s => MON.indexOf(s.slice(0, 3).toLowerCase()) + 1;
const num = s => parseFloat(s.replace(/[^\d.]/g, ''));

/** Reads a date at the start of a line. Returns [isoDate, restOfLine] or null. */
export function leadingDate(line, latest) {
  let m;
  if (m = line.match(/^(\d{4})-(\d\d)-(\d\d)(?!\d)/)) return wrap(iso(m[1], +m[2], m[3]), m);
  if (m = line.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/)) return wrap(iso(m[3], +m[2], m[1]), m);
  if (m = line.match(new RegExp(`^(\\d{1,2})[ -]?(${MRE})[ ,'-]+(\\d{4}|\\d{2})(?![\\d.,])`, 'i'))) return wrap(iso(m[3], mon(m[2]), m[1]), m);
  if (m = line.match(new RegExp(`^(${MRE}) (\\d{1,2}),? (\\d{4})(?![\\d.,])`, 'i'))) return wrap(iso(m[3], mon(m[1]), m[2]), m);
  // No year printed: take the most recent one that is not after the statement.
  const y = +(latest || '').slice(0, 4);
  if (y && (m = line.match(new RegExp(`^(\\d{1,2})[ -](${MRE})(?= )`, 'i')))) return wrap(noYear(y, mon(m[2]), m[1], latest), m);
  if (y && (m = line.match(new RegExp(`^(${MRE}) (\\d{1,2})(?= )`, 'i')))) return wrap(noYear(y, mon(m[1]), m[2], latest), m);
  return null;
  function wrap(d, m) { return d && [d, line.slice(m[0].length)]; }
}
const noYear = (y, m, d, latest) => { const a = iso(y, m, d); return a && a > latest ? iso(y - 1, m, d) : a; };

function latestDate(text) {
  const all = [];
  for (const m of text.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d\d)\b/g)) all.push(iso(m[3], +m[2], m[1]));
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})[ -](${MRE})[ ,-]+(20\\d\\d)\\b`, 'gi'))) all.push(iso(m[3], mon(m[2]), m[1]));
  for (const m of text.matchAll(new RegExp(`\\b(${MRE}) (\\d{1,2}),? (20\\d\\d)\\b`, 'gi'))) all.push(iso(m[3], mon(m[1]), m[2]));
  return all.filter(Boolean).sort().pop() || '';
}

// ---------- the readers ----------
/** lines: text lines of a PDF, top to bottom. Returns { kind, label, tx, unread, check } or throws a readable Error. */
export function readStatement(lines) {
  const text = lines.join('\n');
  if (!text.trim()) throw new Error('This PDF is a picture, so there is no text to read. Please download the original statement from the app or your bank.');
  if (/paid\s*to|received\s*from/i.test(text) && /UPI\s*Transaction\s*ID|google pay|phonepe|\bUTR\b/i.test(text)) return readUpi(text);
  const twoAmounts = lines.filter(l => leadingDate(l.trim()) && (l.match(/\d\.\d{2}\b/g) || []).length > 1).length;
  if (/withdrawal|closing balance/i.test(text) && /deposit|balance/i.test(text) && !/credit card/i.test(text) && twoAmounts > 2)
    throw new Error('This looks like a bank account statement. This app reads Google Pay, PhonePe and credit card statements.');
  return readCard(lines, text);
}

function readUpi(text) {
  const label = /phonepe/i.test(text) ? 'PhonePe' : 'Google Pay';
  const start = new RegExp(`(?:^|\\n)\\s*(?=(?:\\d{1,2} ?${MRE}, ?\\d{4}|${MRE} \\d{1,2}, ?\\d{4})(?! ?[-–]))`, 'i');
  const [head, ...chunks] = text.split(start);
  const tx = [], unread = [];
  for (const c of chunks) {
    const [date, rest] = leadingDate(c.replace(/^(\d+ \w+), ?/, '$1 ')) || [];
    const who = rest?.match(/(Paid\s*to|Received\s*from|Self\s*transfer(?:\s*to)?)\s*([\s\S]*)/i);
    if (!who) { if (/₹\s*\d/.test(c)) unread.push(c.replace(/\s+/g, ' ').slice(0, 120)); continue; }
    const amt = c.match(/(?:₹|\bRs\.?|\bINR)\s*([\d,]+(?:\.\d+)?)/);
    const name = who[2].split(/\n|₹|\bRs\.?\s?\d|\bINR\b|UPI\s*Transaction|\b(?:DEBIT|CREDIT)\b/)[0].trim();
    if (!amt || !name) { unread.push(c.replace(/\s+/g, ' ').slice(0, 120)); continue; }
    const time = (c.match(/\b(\d{1,2}:\d{2}\s?[ap]m)\b/i) || [])[1] || '';
    const id = (c.match(/Transaction\s*ID:?\s*(\w+)/i) || [])[1] || '';
    const type = who[1].toLowerCase();
    const acct = (who[2].match(/\nPaid (?:by|to) ([^\n₹]+)/i) || who[2].match(/Paid by ([^\n₹]+)/i) || [])[1]?.trim() || '';
    tx.push({ date, time, raw: name, amt: num(amt[1]), dir: type.startsWith('self') ? 'self' : type.startsWith('rec') ? 'in' : 'out', src: 'upi', acct, ref: id });
  }
  // Google Pay prints its own "Sent" and "Received" totals at the top: use them to prove nothing was missed.
  let check = null;
  const totals = [...head.matchAll(/₹\s*([\d,]+(?:\.\d+)?)/g)].map(m => num(m[1]));
  if (/sent/i.test(head) && totals.length) {
    const sum = f => tx.filter(f).reduce((a, t) => a + t.amt, 0);
    const out = sum(t => t.dir === 'out'), withSelf = out + sum(t => t.dir === 'self');
    check = { printed: totals[0], read: out, ok: [out, withSelf].some(v => Math.abs(v - totals[0]) < 1) };
  }
  return { kind: 'upi', label, tx, unread, check };
}

const NOT_A_PAYMENT = /opening balance|closing balance|previous balance|statement (date|period)|due date|total (amount|due|purchase|outstanding)|minimum (amount|due)|credit limit|available (credit|cash)|reward points? (summary|earned|balance)|^\s*(to|-|–)\s/i;
const AMOUNT_END = /(?:(^|\s)([+-])\s*)?(?:₹|Rs\.?|INR|[C`₨r](?=\s*\d))?\s*(\d[\d,]*\.\d{2})\s*(Cr|Dr|C|D|M)?\.?[^\d\w]*(?:\s[a-z●•])?$/i;

function readCard(lines, text) {
  const latest = latestDate(text), tx = [], unread = [];
  const bank = (text.match(/\b(HDFC|ICICI|SBI|Axis|Kotak|IDFC|American Express|IndusInd|RBL|Yes Bank|AU Small|Standard Chartered|HSBC|Federal|OneCard|Bank of Baroda|BOBCARD)\b/i) || [])[1];
  const last4 = (text.match(/(?:[X*•x]{2,}[ -]?)+(\d{4})\b/) || [])[1] || '';
  const label = `${bank || 'Credit'} card${last4 ? ' ' + last4 : ''}`;
  lines.forEach((full, i) => {
    const line = full.trim().replace(/^\d{1,3}\s+(?=\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/, '');
    const d = leadingDate(line, latest);
    if (!d || NOT_A_PAYMENT.test(d[1])) return;
    const a = d[1].match(AMOUNT_END);
    if (!a) return;
    let desc = d[1].slice(0, a.index).replace(/^[\s|,]+/, '').replace(/^\d{1,2}:\d{2}(:\d{2})?(\s?[ap]m\b)?[\s|]*/i, '');
    const second = leadingDate(desc, latest); if (second) desc = second[1];   // posting date
    desc = desc.replace(/^[\s|]*\d{8,}\s+/, '')                                // serial number
      .replace(/\s+(?:(?:USD|EUR|GBP|AED|SGD|THB)\s*[\d,.]+|[\d,.]+\s*(?:USD|EUR|GBP|AED|SGD|THB))\s*$/i, '')
      .replace(/(\s[+-]?\s?\d{1,5})?\s*[+-]?\s*$/, '').trim();                 // reward points
    if (!/[a-z]{2}/i.test(desc)) { unread.push(line.slice(0, 120)); return; }
    const credit = /^c/i.test(a[4] || '') || !!a[2] || /^cr\.?$/i.test((lines[i + 1] || '').trim());
    const payment = credit && /payment|received|autopay|auto debit|\bneft\b|\bimps\b|bbps|bppy|bill ?desk|net ?banking|thank you/i.test(desc);
    tx.push({ date: d[0], time: '', raw: desc, amt: num(a[3]), dir: payment ? 'payment' : credit ? 'in' : 'out', src: 'card', acct: label, ref: '' });
  });
  return { kind: 'card', label, tx, unread, check: null };
}

export function parseCsv(text) {
  const rows = [[]]; let q = false, cell = '';
  const sep = (text.split('\n', 20).join('').match(/;/g) || []).length > (text.split('\n', 20).join('').match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows;
}

export function readCsv(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  const find = (r, re) => r.findIndex(c => re.test(c.trim()));
  const h = rows.findIndex(r => find(r, /date/i) >= 0 && find(r, /amount|debit|withdrawal/i) >= 0);
  if (h < 0) throw new Error('I could not find a date column and an amount column in this file.');
  const H = rows[h], cd = find(H, /date/i), cn = find(H, /desc|narration|detail|merchant|particular|payee|name/i);
  const co = find(H, /debit|withdrawal/i), ci = find(H, /credit(?! card)|deposit/i), ca = find(H, /amount/i), ct = find(H, /type|dr.?cr|cr.?dr/i);
  if (cn < 0) throw new Error('I could not find a description column in this file.');
  const tx = [], unread = [];
  for (const r of rows.slice(h + 1)) {
    if (r.length < 2) continue;
    const d = leadingDate((r[cd] || '').trim()), raw = (r[cn] || '').trim();
    let amt, dir = 'out';
    if (co >= 0 && co !== ct) { amt = num(r[co] || ''); if (!amt && ci >= 0) { amt = num(r[ci] || ''); dir = 'in'; } }
    else { const v = r[ca] || ''; amt = num(v); if (/cr/i.test(v) || /^\s*-/.test(v) || /^\s*c/i.test(r[ct] || '')) dir = 'in'; }
    if (!d || !raw || !amt) { if (r.join('').trim()) unread.push(r.join(' ').slice(0, 120)); continue; }
    if (dir === 'in' && /payment|received|autopay|neft|imps|bbps/i.test(raw)) dir = 'payment';
    tx.push({ date: d[0], time: '', raw, amt, dir, src: 'card', acct: 'CSV file', ref: '' });
  }
  return { kind: 'card', label: 'CSV file', tx, unread, check: null };
}

/** Ids that stay the same when an overlapping statement is added again, while two equal payments in one statement both stay. */
export function withIds(tx) {
  const seen = {};
  return tx.map(t => {
    const base = t.ref ? `${t.src}|${t.ref}|${t.dir}` : [t.src, t.acct, t.date, t.time, keyOf(t.raw), t.amt, t.dir].join('|');
    seen[base] = (seen[base] || 0) + 1;
    return { ...t, id: base + '|' + seen[base] };
  });
}

/** A UPI payment made from a RuPay credit card is in both statements. Returns the ids of the card copies. */
export function doubles(tx) {
  const upi = tx.filter(t => t.src === 'upi' && t.dir === 'out'), used = new Set(), out = new Set();
  const day = d => Date.parse(d) / 864e5;
  for (const c of tx) {
    if (c.src !== 'card' || c.dir !== 'out' || !/\bupi\b/i.test(c.raw.replace(/_/g, ' '))) continue;
    const m = upi.find(u => !used.has(u.id) && u.amt === c.amt && Math.abs(day(u.date) - day(c.date)) <= 1);
    if (m) { used.add(m.id); out.add(c.id); }
  }
  return out;
}

/** Joins pdf.js text pieces into lines, top to bottom, left to right. */
export function itemsToLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5];
    let r = rows.find(r => Math.abs(r.y - y) < 3.5);
    if (!r) rows.push(r = { y, cells: [] });
    r.cells.push({ x, end: x + it.width, s: it.str });
  }
  return rows.sort((a, b) => b.y - a.y).map(r => {
    let out = '', end = null;
    for (const c of r.cells.sort((a, b) => a.x - b.x)) { out += (end !== null && c.x - end > 1 ? ' ' : '') + c.s; end = c.end; }
    return out.replace(/\s+/g, ' ').trim();
  });
}

// ---------- ideas for spending less ----------
/** rows: this month's counted payments, each with name, cat, amt. prev: category totals of a comparable month, or null. */
export function ideas(rows, prev, inr, before) {
  const out = [], of = f => { const r = rows.filter(t => t.amt > 0 && f(t)); return { r, n: r.length, sum: r.reduce((a, t) => a + t.amt, 0) }; };
  const third = (g, cat, title, body) => { const k = Math.round(g.n / 3), save = Math.round(g.sum / g.n * k); out.push({ cat, save, title, body: body(k, save) }); };
  const del = of(t => /^(Swiggy|Zomato|EatClub|Rebel Foods)$/.test(t.app || t.name));
  if (del.n >= 4) third(del, 'food', `${del.n} food orders came to ${inr(del.sum)}`, (k, s) => `That is about ${inr(del.sum / del.n)} each. Skipping ${k} of them would have kept ${inr(s)} with you.`);
  const cab = of(t => t.cat === 'cabs' && t.name !== 'Metro');
  if (cab.n >= 5) third(cab, 'cabs', `${cab.n} rides came to ${inr(cab.sum)}`, (k, s) => `About ${inr(cab.sum / cab.n)} a ride. Taking the metro, a bus or a shared ride ${k} times would have saved up to ${inr(s)}, less the fare.`);
  const fees = of(t => t.cat === 'fees');
  if (fees.sum > 0) out.push({ cat: 'fees', save: Math.round(fees.sum), title: `${inr(fees.sum)} went on fees and interest`, body: 'You got nothing for this money. Paying the full card bill before the due date stops interest and late fees.' });
  const subs = of(t => /^(Amazon Prime|Netflix|JioHotstar|Spotify|YouTube|Apple|Google Play|SonyLIV|ZEE5|Audible|ChatGPT|Claude|Canva|Cult\.fit)$/.test(t.name));
  if (subs.n >= 2) out.push({ cat: 'fun', save: 0, title: `Subscriptions cost ${inr(subs.sum)}`, body: `${[...new Set(subs.r.map(t => t.name))].join(', ')}. If these repeat every month, that is ${inr(subs.sum * 12)} a year. Cancel any you have not opened this month.` });
  const quick = of(t => /^(Blinkit|Zepto|Swiggy Instamart)$/.test(t.app || t.name));
  if (quick.n >= 5) out.push({ cat: 'groceries', save: 0, title: `${quick.n} quick grocery orders, ${inr(quick.sum)}`, body: `About ${inr(quick.sum / quick.n)} each time. One weekly list means fewer delivery fees and fewer extras in the basket.` });
  const small = of(t => t.amt < 200);
  if (small.n >= 15) out.push({ cat: 'people', all: true, save: 0, title: `${small.n} small payments added up to ${inr(small.sum)}`, body: 'Each one was under ₹200, so they are easy to miss. Setting aside a fixed weekly amount for these keeps them in view.' });
  if (prev) {
    const now = {}; rows.forEach(t => now[t.cat] = (now[t.cat] || 0) + t.amt);
    Object.keys(now).filter(c => !['rent', 'family', 'home', 'loans', 'other', 'people', 'fees'].includes(c) && prev[c] > 0 && now[c] - prev[c] > 500 && now[c] > prev[c] * 1.25)
      .sort((a, b) => (now[b] - prev[b]) - (now[a] - prev[a])).slice(0, 3)
      .forEach(c => out.push({ cat: c, save: Math.round(now[c] - prev[c]), title: `${CATS[c].name} is up ${inr(now[c] - prev[c])}`, body: `${inr(now[c])} against ${inr(prev[c])} in ${before}. Going back to that level saves the difference.` , up: true }));
  }
  // The same money can sit behind two ideas, so keep only the larger saving per category.
  const best = {}; out.forEach(i => { if (i.save > (best[i.cat]?.save || 0)) best[i.cat] = i; });
  return { list: out.sort((a, b) => b.save - a.save), total: Object.values(best).reduce((a, i) => a + i.save, 0) };
}

/** People paid about the same larger amount in two or more months: maybe rent. */
export function rentGuesses(rows) {
  const by = {};
  rows.filter(t => t.cat === 'people' && t.amt >= 4000).forEach(t => (by[t.key] ||= []).push(t));
  return Object.values(by).filter(r => new Set(r.map(t => t.date.slice(0, 7))).size >= 2 && Math.max(...r.map(t => t.amt)) <= Math.min(...r.map(t => t.amt)) * 1.15)
    .map(r => ({ key: r[0].key, name: r[0].name, amt: r.at(-1).amt }));
}
