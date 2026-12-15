'use strict';
// Turkish and English text. Each entry is [tr, en]. UG.t(key, params) fills {placeholders};
// params like 'p:3', 's:12', 'g:metal', 'b:city' turn into names in the current language.
(function (UG) {
  const D = {
    tagline: ['7 güç · 1 gezegen · sonra uzay', '7 powers · 1 planet · then space'],
    newGame: ['Yeni Oyun', 'New Game'], cont: ['Devam Et', 'Continue'], open: ['Kayıt Dosyası Aç', 'Open Save File'], language: ['Dil', 'Language'],
    version: ['Sürüm {v} · Dünya, 1. adım', 'Version {v} · Earth, step 1'], back: ['Geri', 'Back'], startAs: ['{P} ile başla', 'Start as {P}'],
    pick: ['GÜCÜNÜ SEÇ', 'CHOOSE YOUR POWER'], pickNote: ['Oyun boyunca bu ülkeyi yönetirsin. Artılarına ve eksilerine iyi bak.', 'You run this country for the whole game. Look closely at its strengths and weaknesses.'],
    hard1: ['Kolay', 'Easy'], hard2: ['Orta', 'Medium'], hard3: ['Zor', 'Hard'], pros: ['ARTILARI', 'STRENGTHS'], cons: ['EKSİLERİ', 'WEAKNESSES'], special: ['ÖZEL YETENEK', 'SPECIAL ABILITY'],
    laterTag: ['uzayda', 'in space'], laterNote: ['"uzayda" yazanlar, uzay bölümü gelince işe yarayacak.', 'Traits marked "in space" start to matter with the space update.'],
    startWith: ['BAŞLANGIÇ', 'START'], treasury: ['Kasa', 'Treasury'], under: ['Yer altı', 'Underground'], relations: ['İLİŞKİLERİ', 'RELATIONS'],
    r0: ['Yok', 'None'], r1: ['Az', 'Low'], r2: ['Orta', 'Medium'], r3: ['Zengin', 'Rich'],
    credits: ['Kredi', 'Credits'], perMonth: ['/ay', '/mo'], month: ['ay', 'mo'], mood: ['Halk', 'People'], power: ['Güç', 'Power'],
    tCountry: ['Ülkem', 'My Country'], tMarket: ['Borsa', 'Market'], tDeals: ['Anlaşmalar', 'Deals'], tNews: ['Haberler', 'News'], menu: ['Menü', 'Menu'], paused: ['DURAKLATILDI', 'PAUSED'],
    ranking: ['DÜNYA SIRALAMASI', 'WORLD RANKING'], you: ['sen', 'you'],
    tipCredits: ['Kasandaki para ve her ay ne kadar değiştiği (bina ve elle yaptığın ticaret hariç).', 'Money in the treasury and its monthly change (without construction and manual trades).'],
    tipGood: ['{g}: deponda ne var, ayda ne kadar artıp azalıyor. Borsayı açmak için tıkla.', '{g}: what you hold and how it changes each month. Click to open the market.'],
    tipMood: ['Halkın mutluluğu. 22\'nin altına düşerse hükümet krizi başlar.', 'How happy your people are. Below 22 a government crisis begins.'],
    tipScore: ['Güç puanı: üretimin ve kasanın büyüklüğü. Üstüne tıkla: anlaşma yap.', 'Power score: the size of your output and treasury. Click one to make a deal.'],
    // state panel
    people: ['{n} milyon kişi', '{n} million people'], deposits: ['YATAKLAR', 'DEPOSITS'], depTip: ['Yatak azaldıkça maden daha az üretir. En az %20 kalır.', 'A mine makes less as its deposit runs low. It never falls below 20%.'],
    buildings: ['BİNALAR', 'BUILDINGS'], slots: ['{a}/{b} yer dolu', '{a}/{b} slots used'], level: ['Sv {n}', 'Lv {n}'], building: ['yapılıyor', 'building'], upgrading: ['büyüyor', 'upgrading'], stalled: ['durdu', 'stopped'],
    slow: ['%{n} çalışıyor', 'running at {n}%'], upgrade: ['Büyüt', 'Upgrade'], demolish: ['Yık', 'Demolish'], sure: ['Emin misin?', 'Sure?'], buildNew: ['YENİ BİNA', 'NEW BUILDING'],
    profit: ['Bugünkü fiyatla ayda yaklaşık', 'At today\'s prices, about'], costLine: ['{c} kredi · {p} parça · {m} ay', '{c} credits · {p} parts · {m} mo'], buysParts: ['Eksik {n} parça borsadan alınır.', '{n} missing parts are bought on the market.'],
    makeDeal: ['Bu ülkeyle anlaşma yap', 'Make a deal with this power'], noSlot: ['Boş yer yok. Binaları büyütebilir ya da birini yıkabilirsin.', 'No free slot. Upgrade a building or demolish one.'],
    polar: ['Ortak bölge', 'Shared land'], polarNote: ['Kutuplar kimsenin değil. İstasyonlar 2. adımda gelecek.', 'The poles belong to no one. Stations arrive in step 2.'], ocean: ['Okyanus', 'Ocean'], clickMe: ['Tıkla: ayrıntılar', 'Click for details'],
    // country
    budget: ['AYLIK BÜTÇE', 'MONTHLY BUDGET'], i_tax: ['Vergi', 'Taxes'], i_city: ['Şehir merkezleri', 'City centers'], i_public: ['Kamu giderleri', 'Public spending'], i_upkeep: ['Bina bakımı', 'Building upkeep'], i_debt: ['Borç ödemesi', 'Debt payment'], i_interest: ['Borç faizi', 'Interest on debt'],
    i_exchange: ['Küresel Borsa payı', 'Global Exchange share'], i_deals: ['Anlaşmalar', 'Deals'], i_trade: ['Borsa (geçen ay)', 'Market (last month)'], total: ['Toplam', 'Total'],
    publicTip: ['Maaşlar, okullar, ordu. Halk her ay biraz daha fazlasını bekler: yerinde sayarsan geri düşersin.', 'Salaries, schools, the army. People expect a little more every month: standing still means falling behind.'],
    taxT: ['VERGİ', 'TAXES'], tax0: ['Düşük', 'Low'], tax1: ['Normal', 'Normal'], tax2: ['Yüksek', 'High'], tax0d: ['Gelir -%30, halk mutlu', 'Income -30%, happy people'], tax1d: ['Dengeli', 'Balanced'], tax2d: ['Gelir +%35, halk kızgın', 'Income +35%, angry people'],
    moodT: ['HALKIN MUTLULUĞU', 'PUBLIC MOOD'], m_base: ['Temel', 'Base'], m_tax: ['Vergi', 'Taxes'], m_city: ['Şehir merkezleri', 'City centers'], m_short: ['Enerji kesintisi', 'Power cuts'], m_debt: ['Borç', 'Debt'], m_events: ['Son olaylar', 'Recent events'], heading: ['Gittiği yer', 'Heading to'],
    states: ['EYALETLER', 'STATES'], freeSlots: ['{n} boş yer', '{n} free'], rule: ['Halkın mutluluğu 22\'nin altına iner ya da borcun {d} krediyi geçerse hükümet krizi başlar. {n} ay içinde toparlayamazsan oyun biter.', 'If the mood drops below 22 or your debt passes {d} credits, a government crisis begins. Fail to recover in {n} months and the game is over.'],
    // market
    good: ['Mal', 'Good'], price: ['Fiyat', 'Price'], stock: ['Depo', 'Stock'], flow: ['Aylık', 'Monthly'], sell: ['SAT', 'SELL'], buy: ['AL', 'BUY'], all: ['Hepsi', 'All'], auto: ['OTOMATİK', 'AUTOMATIC'], autoBuy: ['Eksiği al', 'Buy missing'], autoSell: ['Fazlayı sat', 'Sell extra'], keep: ['Depoda tut', 'Keep in stock'],
    marketNote: ['Büyük satış fiyatı düşürür, büyük alım yükseltir. Komisyonun: {f}. Otomatik ticaret, depoda tuttuğun miktara göre kendisi alıp satar.', 'Big sales push prices down, big orders push them up. Your fee: {f}. Automatic trade buys and sells around the amount you keep.'],
    tipSell: ['{q} sat: yaklaşık +{v} kredi', 'Sell {q}: about +{v} credits'], tipBuy: ['{q} al: yaklaşık -{v} kredi', 'Buy {q}: about -{v} credits'],
    // deals
    offers: ['SANA GELEN TEKLİFLER', 'OFFERS TO YOU'], noOffers: ['Şu an teklif yok.', 'No offers right now.'], gives: ['verir', 'gives'], wants: ['ister', 'wants'], accept: ['Kabul et', 'Accept'], refuse: ['Reddet', 'Refuse'],
    active: ['SÜREN ANLAŞMALARIN ({a}/{b})', 'YOUR RUNNING DEALS ({a}/{b})'], noDeals: ['Henüz anlaşman yok. Aşağıdan teklif yapabilirsin.', 'No deals yet. Make an offer below.'], youGive: ['Verdiğin', 'You give'], youGet: ['Aldığın', 'You get'], left: ['{n} ay kaldı', '{n} months left'], cancel: ['Boz', 'Break'], cancelTip: ['Anlaşmayı bozarsan ilişkiniz 16 puan düşer.', 'Breaking the deal costs 16 relation points.'],
    newDeal: ['YENİ TEKLİF', 'NEW OFFER'], extra: ['Fazlası', 'Has extra'], lacks: ['Eksiği', 'Needs'], nothing: ['yok', 'nothing'], duration: ['Süre', 'Length'], fair: ['En iyi teklifi bul', 'Find my best offer'], sendOffer: ['Teklifi gönder', 'Send offer'],
    v_yes: ['Kabul ederler.', 'They will accept.'], v_value: ['Az buluyorlar: teklifin değeri %{n}.', 'They want more: your offer is worth {n}%.'], v_cold: ['İlişkiniz çok kötü, seninle ticaret yapmıyorlar.', 'Relations are too bad, they refuse to trade with you.'], v_theyFull: ['Anlaşma hakları dolu.', 'They have no room for another deal.'], v_same: ['Aynı malı verip alamazsın.', 'You cannot trade a good for itself.'], v_cannot: ['Bu kadarını veremezler.', 'They cannot deliver that much.'],
    dealNote: ['Anlaşmalar her ay sonunda işler, komisyon yoktur ve fiyat değişmez. Fiyatlar yükselirken ham madde anlaşması çok kazandırır.', 'Deals run at the end of every month, with no fee and a fixed price. When prices climb, a raw material deal pays off.'],
    // news and messages
    newsT: ['DÜNYA HABERLERİ', 'WORLD NEWS'], breaking: ['SON DAKİKA', 'BREAKING'], noNews: ['Henüz haber yok.', 'No news yet.'],
    built: ['{S}: {B} hazır (seviye {n}).', '{S}: {B} is ready (level {n}).'], newOffer: ['{P} sana bir anlaşma teklif etti.', '{P} offers you a deal.'], dealDone: ['{P} ile anlaşman bitti. İlişkiniz güçlendi.', 'Your deal with {P} is complete. Relations improved.'],
    dealLateMe: ['{P} ile anlaşmanda bu ay payını veremedin. Bir daha olursa bozulur.', 'You could not deliver to {P} this month. Once more and the deal breaks.'], dealLateThem: ['{P} bu ay anlaşmadaki payını veremedi.', '{P} could not deliver its share this month.'],
    lack: ['{G} bitti, binaların yavaşladı. Borsadan al ya da "Eksiği al" düğmesini aç.', '{G} ran out and your buildings slowed down. Buy some, or turn on "Buy missing" in the market.'],
    crisisLeft: ['Hükümet krizi! Toparlanmak için {n} ayın var.', 'Government crisis! You have {n} months to recover.'], crisisOver: ['Hükümet krizi atlatıldı.', 'The government crisis is over.'], crisisBar: ['HÜKÜMET KRİZİ', 'GOVERNMENT CRISIS'],
    signed: ['{P} ile anlaşma imzalandı.', 'Deal signed with {P}.'], saved: ['Oyun kaydedildi.', 'Game saved.'], loadBad: ['Kayıt dosyası okunamadı.', 'Could not read the save file.'], loadOld: ['Bu kayıt eski sürümden, yeni oyunda açılamaz.', 'This save is from the old version and cannot be opened here.'],
    e_noCredits: ['Yeterli kredin yok.', 'Not enough credits.'], e_noStock: ['Deponda yok.', 'You have none in stock.'], e_full: ['Yerin dolu.', 'No room left.'], e_busy: ['Orada zaten iş var.', 'Work is already under way there.'], e_gone: ['Teklif artık geçerli değil.', 'That offer is gone.'], e_amount: ['Miktar seç.', 'Choose an amount.'],
    n_start: ['Dış Uzay Antlaşması yenilendi: hiçbir ülke uzayda toprak sahibi olamayacak', 'Outer Space Treaty renewed: no country may own land in space'],
    n_up: ['{G} fiyatı bir ayda %{n} yükseldi', '{G} prices jump {n}% in a month'], n_down: ['{G} fiyatı bir ayda %{n} düştü', '{G} prices fall {n}% in a month'], n_upS: ['{G} piyasası hareketli: fiyat %{n} arttı', '{G} market stirs: prices up {n}%'], n_downS: ['{G} alıcı arıyor: fiyat %{n} geriledi', '{G} looks for buyers: prices down {n}%'], n_top: ['Dünyanın en güçlü ekonomisi hâlâ {P}', '{P} remains the world\'s strongest economy'],
    n_dep1: ['{S}: {G} yatağının neredeyse yarısı tükendi', '{S}: almost half of the {G} deposit is gone'], n_dep2: ['{S} bölgesinde {G} alarmı: yatakta %40 kaldı', '{G} alarm in {S}: only 40% left'], n_dep3: ['{S}: {G} yatağı dibe vurdu', '{S}: the {G} deposit has bottomed out'],
    n_deal: ['{A} ile {B} el sıkıştı: {X} karşılığında {Y}', '{A} and {B} shake hands: {X} for {Y}'], n_dealBreak: ['{A} anlaşmayı bozdu, {B} tepkili', '{A} breaks its deal, {B} is furious'],
    n_crisis: ['{P}: hükümet krizde', '{P}: government in crisis'], n_fall: ['{P}: hükümet düştü, yeni yönetim iş başında', '{P}: government falls, new leaders take over'], n_lead: ['{P} dünyanın en güçlü ekonomisi oldu', '{P} becomes the world\'s strongest economy'],
    n_build: ['{P} büyüyor: {S} bölgesinde dev {B} açıldı', '{P} expands: a giant {B} opens in {S}'], n_strike: ['{S} bölgesinde maden işçileri greve gitti', 'Miners in {S} go on strike'], n_quake: ['{S} bölgesi depremle sarsıldı', 'Earthquake shakes {S}'], n_find: ['{S} bölgesinde yeni {G} damarı bulundu', 'New {G} vein found in {S}'], n_protest: ['{P}: halk sokaklara çıktı', '{P}: crowds fill the streets'],
    n_sp1: ['Bilim insanları: Ay\'ın güney kutbunda bol su buzu var', 'Scientists: plenty of water ice at the Moon\'s south pole'], n_sp2: ['Asteroitlerdeki metal Dünya\'ya yüzyıllarca yetebilir', 'Asteroid metal could last Earth for centuries'], n_sp3: ['Uzmanlar uyardı: nadir elementler hızla azalıyor', 'Experts warn: rare elements are running out fast'], n_sp4: ['Helyum-3 tartışması: füzyonun yakıtı Ay\'da mı?', 'Helium-3 debate: is the fuel for fusion on the Moon?'], n_sp5: ['Dünya\'da yeni metal yatağı bulmak artık çok zor', 'Finding new metal on Earth is getting very hard'], n_sp6: ['Bütün güçler aynı soruyu soruyor: önce kim gidecek?', 'Every power asks the same question: who goes first?'],
    // menus
    resume: ['Devam', 'Resume'], save: ['Kaydet', 'Save'], exportF: ['Dosyaya Aktar', 'Export to File'], clouds: ['Bulutlar', 'Clouds'], on: ['Açık', 'On'], off: ['Kapalı', 'Off'], mainMenu: ['Ana Menü', 'Main Menu'], controls: ['KONTROLLER', 'CONTROLS'],
    controlsText: ['Eyalete tıkla: binalar ve yataklar\nSürükle: Dünya\'yı döndür · Tekerlek: yakınlaş\n1-4: Ülkem, Borsa, Anlaşmalar, Haberler\nBoşluk: duraklat · + / -: hız · C: başkente git\nEsc: kapat / menü', 'Click a state: buildings and deposits\nDrag: rotate Earth · Wheel: zoom\n1-4: My Country, Market, Deals, News\nSpace: pause · + / -: speed · C: go to capital\nEsc: close / menu'],
    over: ['HÜKÜMET DÜŞTÜ', 'THE GOVERNMENT FELL'], over_mood: ['Halk artık sana güvenmiyor. {P} yeni bir yönetime geçti.', 'The people no longer trust you. {P} has new leaders.'], over_debt: ['Borçlar ödenemedi. {P} iflas etti.', 'The debts could not be paid. {P} is bankrupt.'], lasted: ['Görev süren', 'Time in office'], bestRank: ['En iyi sıran', 'Best rank'], lastScore: ['Güç puanın', 'Power score'], newspaper: ['Gazeteyi aç', 'Open the paper'],
    fx_happy: ['Halk', 'People'], fx_relP: ['{P} ile ilişki', 'Relations with {P}'], fx_relAll: ['Herkesle ilişki', 'Relations with everyone'], fx_stall: ['{n} ay bir bina durur', 'A building stops for {n} months'], fx_deposit: ['Yatak +%{n}', 'Deposit +{n}%'], fx_boost: ['{n} ay fabrikalar +%15', 'Factories +15% for {n} months'], fx_none: ['Bir şey olmaz', 'Nothing happens']
  };
  const MONTHS = [['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
    ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']];

  let lang = UG.store.get('uzaygenci.lang');
  if (lang !== 'tr' && lang !== 'en') lang = (navigator.language || 'tr').toLowerCase().startsWith('tr') ? 'tr' : 'en';
  UG.lang = lang;
  const ix = () => (UG.lang === 'tr' ? 0 : 1);
  UG.L = pair => pair[ix()];
  UG.lower = s => s.toLocaleLowerCase(UG.lang);
  UG.ref = function (v) {
    if (v === 'credits') return UG.t('credits');
    const m = /^([psgb]):(\w+)$/.exec(v);
    if (!m) return v;
    return UG.L((m[1] === 'p' ? UG.POWERS[m[2]] : m[1] === 's' ? UG.STATES[m[2]] : m[1] === 'g' ? UG.GOODS[m[2]] : UG.BUILDS[m[2]]).name);
  };
  UG.fill = (s, p) => p ? s.replace(/\{(\w+)\}/g, (m, k, at) => {
    if (p[k] == null) return m;
    const v = UG.ref(String(p[k]));
    return at > 0 && /^([gb]:|credits)/.test(String(p[k])) ? UG.lower(v) : v;
  }) : s;
  UG.t = (key, p) => UG.fill(D[key] ? UG.L(D[key]) : key, p);
  UG.has = key => !!D[key];
  UG.dateOf = (day, short) => {
    const m = Math.floor(day / 30), name = MONTHS[ix()][m % 12], y = 2030 + Math.floor(m / 12);
    return short ? name + ' ' + y : (day % 30 + 1) + ' ' + name + ' ' + y;
  };
  UG.setLang = function (l) {
    UG.lang = l === 'en' ? 'en' : 'tr';
    UG.store.set('uzaygenci.lang', UG.lang);
    UG.applyLang();
  };
  UG.applyLang = function () {
    document.documentElement.lang = UG.lang;
    document.querySelectorAll('[data-t]').forEach(e => { e.textContent = UG.t(e.dataset.t); });
  };
  UG.TEXT = D;
})(window.UG);
