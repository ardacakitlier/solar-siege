'use strict';
// Game content: goods, buildings, the seven powers, their states and the crises.
// Every text is a [Turkish, English] pair.
(function (UG) {
  // ---------- goods ----------
  // base: normal market price, depth: how much trade it takes to move that price
  UG.GOODS = {
    energy: { raw: true, base: 4, depth: 900, color: '#ffd54f', name: ['Enerji', 'Energy'] },
    metal: { raw: true, base: 8, depth: 600, color: '#b0bec5', name: ['Metal', 'Metal'] },
    rare: { raw: true, base: 20, depth: 240, color: '#ce93d8', name: ['Nadir element', 'Rare elements'] },
    parts: { base: 24, depth: 320, color: '#ffab91', name: ['Parça', 'Parts'] },
    chips: { base: 50, depth: 170, color: '#80cbc4', name: ['Çip', 'Chips'] },
    fuel: { base: 18, depth: 300, color: '#ef9a9a', name: ['Roket yakıtı', 'Rocket fuel'] }
  };
  UG.GOOD_KEYS = Object.keys(UG.GOODS);
  UG.RAW = ['energy', 'metal', 'rare'];

  // ---------- buildings ----------
  // make / use are per level per month. dep: which deposit of the state it digs.
  UG.BUILDS = {
    mineE: { dep: 'energy', make: { energy: 14 }, use: {}, cost: 300, parts: 8, months: 2, name: ['Enerji sahası', 'Energy field'], desc: ['Yer altından enerji çıkarır. Yatak zamanla azalır.', 'Pumps energy from the ground. The deposit runs low over time.'] },
    mineM: { dep: 'metal', make: { metal: 6 }, use: { energy: 1 }, cost: 300, parts: 8, months: 2, name: ['Metal madeni', 'Metal mine'], desc: ['Metal çıkarır. Yatak zamanla azalır.', 'Digs metal. The deposit runs low over time.'] },
    mineR: { dep: 'rare', make: { rare: 4 }, use: { energy: 1 }, cost: 420, parts: 10, months: 3, name: ['Nadir element madeni', 'Rare element mine'], desc: ['Nadir element çıkarır. Yatak zamanla azalır.', 'Digs rare elements. The deposit runs low over time.'] },
    solar: { sun: true, make: { energy: 9 }, use: {}, cost: 380, parts: 10, months: 2, name: ['Temiz santral', 'Clean power plant'], desc: ['Güneş, rüzgâr ve su enerjisi. Hiç tükenmez.', 'Solar, wind and hydro power. Never runs out.'] },
    partsF: { factory: true, make: { parts: 5 }, use: { metal: 6, energy: 4 }, cost: 450, parts: 8, months: 3, name: ['Parça fabrikası', 'Parts factory'], desc: ['Metal ve enerjiyi parçaya dönüştürür.', 'Turns metal and energy into parts.'] },
    chipF: { factory: true, make: { chips: 4 }, use: { rare: 3, energy: 5 }, cost: 700, parts: 14, months: 4, name: ['Çip fabrikası', 'Chip factory'], desc: ['Nadir element ve enerjiyi çipe dönüştürür.', 'Turns rare elements and energy into chips.'] },
    fuelF: { factory: true, make: { fuel: 5 }, use: { energy: 10 }, cost: 420, parts: 10, months: 3, name: ['Yakıt rafinerisi', 'Fuel refinery'], desc: ['Enerjiyi roket yakıtına dönüştürür.', 'Turns energy into rocket fuel.'] },
    city: { make: {}, use: { energy: 2 }, cost: 400, parts: 10, months: 3, credits: 45, happy: 2, name: ['Şehir merkezi', 'City center'], desc: ['Vergi getirir ve halkı mutlu eder.', 'Brings taxes and keeps people happy.'] }
  };
  UG.BUILD_KEYS = Object.keys(UG.BUILDS);
  UG.MAX_LEVEL = 4;

  // ---------- the seven powers ----------
  // mods multiply (1 = normal). `later` marks a trait that starts to matter with the space update.
  UG.POWERS = [null,
    { id: 1, color: '#4f8cff', name: ['Atlas Birliği', 'Atlas Union'], region: ['Kuzey Amerika', 'North America'], hard: 1, credits: 2200, wealth: 1.5,
      about: ['Dünyanın para ve teknoloji merkezi. Güçlü başlar ama her şeyi pahalıya yapar.', 'The world\'s center of money and technology. A strong start, but everything costs more.'],
      pros: [['Çip fabrikaları +%20 üretir', 'Chip factories make +20%'], ['Vergi geliri +%15', 'Tax income +15%'], ['Borsa komisyonu yarı yarıya', 'Market fee cut in half'], ['En dolu kasayla başlar', 'Starts with a full treasury'], ['Roket araştırması +%20', 'Rocket research +20%', 1]],
      cons: [['İnşaat %20 daha pahalı', 'Building costs 20% more'], ['Halk %25 fazla enerji harcar', 'People use 25% more energy'], ['Bina bakımı %15 pahalı', 'Upkeep costs 15% more']],
      special: ['Küresel Borsa', 'Global Exchange', 'Dünyada yapılan bütün ticaretten her ay küçük bir pay alır.', 'Earns a small share of all world trade every month.'],
      mods: { chips: 1.2, tax: 1.15, fee: 0.5, build: 1.2, need: 1.25, upkeep: 1.15 }, exchange: 0.012 },
    { id: 2, color: '#37c871', name: ['Kondor Federasyonu', 'Condor Federation'], region: ['Güney Amerika', 'South America'], hard: 3, credits: 900, wealth: 1.05,
      about: ['Lityum, su ve ekvator onun elinde. Kimseyle kavgası yok ama sanayisi zayıf ve borcu var.', 'It holds lithium, water and the equator. No enemies, but weak industry and a debt to pay.'],
      pros: [['Temiz santraller +%30 üretir', 'Clean plants make +30%'], ['Nadir element madenleri +%15', 'Rare element mines +15%'], ['Madenler ve sahalar %20 ucuz', 'Mines and fields cost 20% less'], ['Herkesle iyi geçinerek başlar', 'Starts on good terms with everyone'], ['Ekvatordan fırlatma %35 ucuz', 'Equator launches cost 35% less', 1]],
      cons: [['Fabrikalar %15 az üretir', 'Factories make 15% less'], ['İlk 24 ay borç öder', 'Pays back a debt for the first 24 months'], ['Az bilim insanı', 'Few scientists', 1]],
      special: ['Doğanın Dengesi', 'Balance of Nature', 'Yatakları %30 daha yavaş tükenir.', 'Its deposits run low 30% slower.'],
      mods: { solar: 1.3, mineR: 1.15, mineCost: 0.8, factory: 0.85, deplete: 0.7 }, debt: 35 },
    { id: 3, color: '#b18cff', name: ['Aurora Birliği', 'Aurora Union'], region: ['Avrupa', 'Europe'], hard: 2, credits: 1600, wealth: 1.35,
      about: ['Fabrikaları ve diplomatları çok iyi, toprağın altı ise neredeyse boş.', 'Excellent factories and diplomats, but almost nothing left underground.'],
      pros: [['Bütün fabrikalar +%10', 'All factories +10%'], ['İlişkiler %50 hızlı düzelir', 'Relations improve 50% faster'], ['Halk daha mutlu (+5)', 'Happier people (+5)'], ['2 fazladan anlaşma hakkı', '2 extra trade deals'], ['Bilim +%20', 'Science +20%', 1]],
      cons: [['Yatakları %30 küçük', 'Deposits are 30% smaller'], ['Bina bakımı %20 pahalı', 'Upkeep costs 20% more'], ['Enerji sahaları %20 az üretir', 'Energy fields make 20% less']],
      special: ['Ortak Pazar', 'Common Market', 'Anlaşmalarda karşı taraf onun tekliflerine %8 fazla değer verir.', 'Others value its trade offers 8% higher.'],
      mods: { factory: 1.1, relGain: 1.5, happy: 5, deposit: 0.7, upkeep: 1.2, mineE: 0.8, offer: 1.08 }, deals: 2 },
    { id: 4, color: '#ff9a3d', name: ['Ufuk Konfederasyonu', 'Horizon Confederation'], region: ['Afrika', 'Africa'], hard: 3, credits: 800, wealth: 0.6,
      about: ['En büyük madenler ve en genç nüfus onda. Geriden başlar ama sabreden kazanır.', 'The biggest mines and the youngest people. It starts behind, but patience pays off.'],
      pros: [['Metal ve nadir madenler +%25', 'Metal and rare mines +25%'], ['Yatakları %40 büyük', 'Deposits are 40% bigger'], ['İnşaat %15 ucuz', 'Building costs 15% less'], ['Halk %15 az enerji harcar', 'People use 15% less energy'], ['Ekvatordan fırlatma %20 ucuz', 'Equator launches cost 20% less', 1]],
      cons: [['Fabrikalar %20 az üretir', 'Factories make 20% less'], ['Vergi geliri %15 az', 'Tax income 15% lower'], ['Az binayla başlar', 'Starts with few buildings'], ['Enerji ağı zayıf: kesintiler halkı daha çok kızdırır', 'Weak grid: shortages anger people more']],
      special: ['Genç Nüfus', 'Young Population', 'Vergi geliri her yıl %6 artar.', 'Tax income grows 6% every year.'],
      mods: { mineM: 1.25, mineR: 1.25, deposit: 1.4, build: 0.85, need: 0.85, factory: 0.8, tax: 0.85, shortAnger: 1.4 }, youth: 0.06 },
    { id: 5, color: '#ffd23f', name: ['Vaha Konseyi', 'Oasis Council'], region: ['Orta Doğu', 'Middle East'], hard: 2, credits: 2000, wealth: 1.1,
      about: ['Enerjinin ve paranın kalbi. Ama enerji bitince geriye ne kalacağını şimdiden düşünmeli.', 'The heart of energy and money. It should already be planning for the day the wells run dry.'],
      pros: [['Enerji sahaları +%35', 'Energy fields +35%'], ['Yakıt rafinerileri +%25', 'Fuel refineries +25%'], ['Temiz santraller +%25', 'Clean plants +25%'], ['Dolu kasayla başlar', 'Starts with a full treasury']],
      cons: [['Metal ve nadir madenler %25 az', 'Metal and rare mines 25% lower'], ['Parça fabrikaları %15 az', 'Parts factories 15% lower'], ['Halk %15 fazla enerji harcar', 'People use 15% more energy'], ['Gergin komşular', 'Tense neighbors']],
      special: ['Enerji Kartı', 'Energy Card', 'Borsada sattığı enerjiyi %15 pahalıya satar.', 'Sells energy on the market for 15% more.'],
      mods: { mineE: 1.35, fuel: 1.25, solar: 1.25, mineM: 0.75, mineR: 0.75, parts: 0.85, need: 1.15 }, energyCard: 1.15 },
    { id: 6, color: '#ff5a5f', name: ['Kutup Yıldızı Bloku', 'Polaris Bloc'], region: ['Kuzey Asya', 'North Asia'], hard: 2, credits: 1300, wealth: 1.15,
      about: ['Uçsuz bucaksız toprak, gaz ve metal. Dostu az, inşaatı yavaş.', 'Endless land, gas and metal. Few friends and slow construction.'],
      pros: [['Enerji sahaları +%20', 'Energy fields +20%'], ['Metal madenleri +%20', 'Metal mines +20%'], ['Yatakları %30 büyük', 'Deposits are 30% bigger'], ['Halk sabırlı: kriz süresi +2 ay', 'Patient people: 2 more months in a crisis'], ['Roket motorları +%20', 'Rocket engines +20%', 1]],
      cons: [['İnşaat %30 uzun sürer', 'Building takes 30% longer'], ['Çoğu güçle soğuk başlar', 'Starts cold with most powers'], ['Çip fabrikaları %20 az', 'Chip factories 20% lower'], ['Temiz santraller %30 az', 'Clean plants 30% lower']],
      special: ['Derin Rezerv', 'Deep Reserves', 'Yatakları en fazla %35\'e kadar azalır (diğerlerinde %20).', 'Its deposits never fall below 35% (20% for others).'],
      mods: { mineE: 1.2, mineM: 1.2, deposit: 1.3, time: 1.3, chips: 0.8, solar: 0.7 }, floor: 0.35, patience: 2 },
    { id: 7, color: '#ff6fb5', name: ['Mercan İttifakı', 'Coral Alliance'], region: ['Asya-Pasifik', 'Asia-Pacific'], hard: 1, credits: 1500, wealth: 0.8,
      about: ['Dünyanın fabrikası. Durmadan ham madde ister, bulamazsa durur.', 'The factory of the world. It always needs raw materials, and stalls without them.'],
      pros: [['Parça fabrikaları +%25', 'Parts factories +25%'], ['Çip fabrikaları +%15', 'Chip factories +15%'], ['İnşaat %25 hızlı', 'Building is 25% faster'], ['En kalabalık nüfus, çok vergi', 'The largest population, plenty of tax']],
      cons: [['Yatakları %25 küçük', 'Deposits are 25% smaller'], ['Halk %20 fazla enerji harcar', 'People use 20% more energy'], ['Kalabalık şehirler: halk daha mutsuz (-4)', 'Crowded cities: less happy people (-4)']],
      special: ['Dünyanın Fabrikası', 'Factory of the World', 'Fabrikaları %12 daha az ham madde harcar.', 'Its factories use 12% less raw material.'],
      mods: { parts: 1.25, chips: 1.15, time: 0.75, deposit: 0.75, need: 1.2, happy: -4, input: 0.88 } }
  ];

  // starting relations, -100..100
  const R = [[1, 2, 25], [1, 3, 55], [1, 4, 5], [1, 5, 10], [1, 6, -45], [1, 7, -20], [2, 3, 25], [2, 4, 35], [2, 5, 15], [2, 6, 10], [2, 7, 30],
    [3, 4, 10], [3, 5, 5], [3, 6, -35], [3, 7, 10], [4, 5, 20], [4, 6, 10], [4, 7, 30], [5, 6, 10], [5, 7, 25], [6, 7, 30]];
  UG.START_REL = R;

  // ---------- states ----------
  // [power, TR, EN, lat, lon, people (millions), slots, energy, metal, rare, sun, starting buildings {type: level}]
  // richness 0 = none, 3 = very rich. The first state of each power is its capital.
  UG.STATES = [null,
    [1, 'Atlantik Kıyısı', 'Atlantic Coast', 38.5, -78.5, 95, 5, 0, 1, 0, 1, { city: 2, chipF: 1 }],
    [1, 'Büyük Göller', 'Great Lakes', 41, -89, 60, 5, 0, 3, 0, 1, { mineM: 2, partsF: 2 }],
    [1, 'Körfez Kıyısı', 'Gulf Coast', 31.5, -98, 70, 4, 3, 0, 0, 2, { mineE: 2, fuelF: 1 }],
    [1, 'Pasifik Kıyısı', 'Pacific Coast', 39, -119, 65, 5, 1, 0, 1, 3, { chipF: 1, solar: 1 }],
    [1, 'Kuzey Ovaları', 'Northern Plains', 56, -110, 35, 4, 2, 2, 2, 1, { mineR: 1 }],
    [1, 'Güney Platosu', 'Southern Plateau', 22.5, -102, 110, 4, 1, 1, 1, 3, { partsF: 1 }],
    [2, 'Güneydoğu Kıyısı', 'Southeast Coast', -21, -46, 110, 5, 1, 2, 0, 2, { city: 1, partsF: 1 }],
    [2, 'Amazon', 'Amazon', -5, -61, 30, 3, 1, 1, 1, 3, { solar: 2 }],
    [2, 'And Dağları', 'Andes', -13, -73, 55, 4, 0, 3, 1, 2, { mineM: 2 }],
    [2, 'Lityum Üçgeni', 'Lithium Triangle', -24, -66, 20, 4, 0, 1, 3, 3, { mineR: 1 }],
    [2, 'Pampa', 'Pampas', -36, -64, 50, 4, 1, 0, 1, 2, { solar: 1 }],
    [2, 'Karayip Kıyısı', 'Caribbean Coast', 7, -67, 85, 4, 3, 1, 0, 2, { mineE: 1 }],
    [3, 'Ren Havzası', 'Rhine Basin', 49.5, 8.5, 130, 5, 1, 1, 0, 1, { city: 2, partsF: 2 }],
    [3, 'Britanya Adaları', 'British Isles', 52.8, -1.6, 72, 4, 1, 0, 0, 1, { chipF: 1 }],
    [3, 'İberya', 'Iberia', 40, -4, 60, 4, 0, 1, 1, 3, { solar: 1 }],
    [3, 'Akdeniz Kıyısı', 'Mediterranean Coast', 44.6, 10.5, 75, 4, 0, 1, 0, 2, { partsF: 1 }],
    [3, 'İskandinavya', 'Scandinavia', 63, 15, 28, 4, 2, 3, 2, 2, { mineM: 2, mineE: 1 }],
    [3, 'Doğu Ovaları', 'Eastern Plains', 49, 25, 110, 5, 1, 2, 1, 1, { mineM: 1, city: 1 }],
    [4, 'Rift Vadisi', 'Rift Valley', -1, 36, 280, 5, 1, 1, 1, 3, { city: 1 }],
    [4, 'Batı Kıyısı', 'West Coast', 9, 3, 420, 5, 2, 1, 1, 2, { mineE: 1, city: 1 }],
    [4, 'Sahra', 'Sahara', 24, 4, 60, 4, 3, 1, 1, 3, { mineE: 1 }],
    [4, 'Nil Vadisi', 'Nile Valley', 25, 31, 160, 4, 1, 1, 0, 3, { solar: 1 }],
    [4, 'Kongo Havzası', 'Congo Basin', -4, 23, 190, 5, 0, 3, 3, 2, { mineM: 1, mineR: 1 }],
    [4, 'Kalahari', 'Kalahari', -26, 25, 90, 4, 0, 3, 2, 3, { mineM: 1, partsF: 1 }],
    [5, 'Arabistan Çölü', 'Arabian Desert', 24, 46, 60, 5, 3, 0, 0, 3, { mineE: 3, city: 1 }],
    [5, 'Mezopotamya', 'Mesopotamia', 33, 43.5, 65, 4, 3, 1, 0, 2, { mineE: 1, fuelF: 1 }],
    [5, 'Anadolu', 'Anatolia', 39, 33, 88, 5, 0, 2, 1, 2, { mineM: 1, partsF: 1 }],
    [5, 'Doğu Akdeniz', 'Eastern Mediterranean', 33, 37, 45, 4, 0, 1, 0, 3, { chipF: 1 }],
    [5, 'Zagros Platosu', 'Zagros Plateau', 32, 55, 92, 4, 3, 2, 1, 3, { mineE: 1 }],
    [5, 'Umman Kıyısı', 'Arabian Sea Coast', 17.5, 52, 45, 3, 1, 1, 1, 3, { solar: 1 }],
    [6, 'Volga Havzası', 'Volga Basin', 55, 42, 92, 5, 1, 1, 0, 1, { city: 1, partsF: 1 }],
    [6, 'Ural', 'Ural', 58, 60, 25, 4, 2, 3, 1, 1, { mineM: 2, partsF: 1 }],
    [6, 'Batı Sibirya', 'West Siberia', 62, 77, 18, 4, 3, 1, 0, 0, { mineE: 2 }],
    [6, 'Doğu Sibirya', 'East Siberia', 63, 112, 9, 4, 2, 2, 2, 1, { mineR: 1 }],
    [6, 'Uzak Doğu', 'Far East', 62, 150, 8, 3, 1, 2, 2, 0, { mineM: 1 }],
    [6, 'Orta Bozkır', 'Central Steppe', 46, 68, 80, 4, 2, 2, 2, 2, { mineE: 1 }],
    [7, 'Doğu Ovası', 'Great Eastern Plain', 35, 113, 700, 5, 1, 1, 2, 1, { city: 1, partsF: 2, mineR: 1 }],
    [7, 'İnci Deltası', 'Pearl Delta', 24, 112, 420, 5, 0, 1, 1, 2, { chipF: 1, partsF: 1 }],
    [7, 'Doğu Adaları', 'Eastern Islands', 36, 138, 125, 4, 0, 0, 0, 1, { chipF: 2 }],
    [7, 'Hint Yarımadası', 'Indian Subcontinent', 22, 79, 1700, 5, 1, 2, 0, 3, { city: 1, mineE: 1 }],
    [7, 'Güneydoğu Asya', 'Southeast Asia', 15, 102, 680, 4, 2, 1, 1, 2, { mineE: 1 }],
    [7, 'Avustralya', 'Australia', -25, 134, 32, 4, 1, 3, 3, 3, { mineM: 2 }]
  ].map((a, i) => a && { id: i, power: a[0], name: [a[1], a[2]], lat: a[3], lon: a[4], pop: a[5], slots: a[6], rich: { energy: a[7], metal: a[8], rare: a[9] }, sun: a[10], start: a[11] });
  UG.CAPITAL = [0, 1, 7, 13, 19, 25, 31, 37];

  // ---------- crises: the player picks, rivals choose by themselves ----------
  // fx: credits, happy (lasting a year, fading), relP (with power P), good amounts, stall (months, state S), deposit (share, state S, good G), boost
  UG.EVENTS = {
    strike: { state: 'mine', title: ['Madende grev', 'Miners on strike'], text: ['{S} madencileri daha iyi ücret istiyor ve işi bıraktı.', 'Miners in {S} want better pay and have stopped working.'],
      opts: [{ t: ['Zam yap', 'Raise wages'], fx: { credits: -220, happy: 4 } }, { t: ['Reddet', 'Refuse'], fx: { stall: 3, happy: -4 } }] },
    quake: { state: 'any', title: ['Deprem', 'Earthquake'], text: ['{S} bölgesinde büyük bir deprem oldu.', 'A strong earthquake hit {S}.'],
      opts: [{ t: ['Bütün gücünle yardım et', 'Send everything you have'], fx: { credits: -260, parts: -12, happy: 5 } }, { t: ['Temel yardım gönder', 'Send basic aid'], fx: { credits: -80, stall: 3, happy: -5 } }] },
    heat: { title: ['Rekor sıcaklar', 'Record heat'], text: ['Klimalar durmuyor, enerji ağı zorlanıyor.', 'Air conditioning never stops and the grid is struggling.'],
      opts: [{ t: ['Depodan enerji ver', 'Use energy reserves'], fx: { energy: -60, happy: 2 } }, { t: ['Kesinti uygula', 'Cut power'], fx: { happy: -9 } }] },
    find: { state: 'dep', title: ['Yeni yatak bulundu', 'New deposit found'], text: ['{S} bölgesinde yeni bir {G} damarı bulundu.', 'A new vein of {G} was found in {S}.'],
      opts: [{ t: ['Hemen aç', 'Open it now'], fx: { credits: -300, deposit: 0.25 } }, { t: ['Haklarını sat', 'Sell the rights'], fx: { credits: 260 } }] },
    invest: { title: ['Yabancı yatırımcı', 'Foreign investor'], text: ['{P} şirketleri ülkene yatırım yapmak istiyor, karşılığında daha yakın ilişki bekliyor.', 'Companies from {P} want to invest in your country and expect closer ties.'], power: true,
      opts: [{ t: ['Kabul et', 'Accept'], fx: { credits: 320, relP: 8, happy: -3 } }, { t: ['Kendi işimizi kendimiz yaparız', 'We do it ourselves'], fx: { relP: -6, happy: 3 } }] },
    plea: { title: ['{P} yardım istiyor', '{P} asks for help'], text: ['{P} zor bir ay geçiriyor ve senden destek bekliyor.', '{P} is having a hard month and hopes for your support.'], power: true,
      opts: [{ t: ['Para gönder', 'Send money'], fx: { credits: -200, relP: 16 } }, { t: ['Enerji gönder', 'Send energy'], fx: { energy: -40, relP: 11 } }, { t: ['Geri çevir', 'Turn them down'], fx: { relP: -7 } }] },
    smuggle: { title: ['Kaçakçılar', 'Smugglers'], text: ['Nadir element depolarından mal çalınıyor.', 'Rare elements are vanishing from your warehouses.'],
      opts: [{ t: ['Operasyon yap', 'Raid them'], fx: { credits: -140, happy: 2 } }, { t: ['Görmezden gel', 'Look away'], fx: { rare: -18 } }] },
    fair: { title: ['Uluslararası sanayi fuarı', 'World industry fair'], text: ['Fuara ev sahipliği yapmak pahalı ama fabrikalarını bir süre hızlandırır.', 'Hosting the fair is expensive, but it speeds up your factories for a while.'],
      opts: [{ t: ['Ev sahibi ol', 'Host it'], fx: { credits: -280, boost: 8, relAll: 3 } }, { t: ['Katılma', 'Stay home'], fx: {} }] },
    protest: { title: ['Sokaklar karıştı', 'Protests in the streets'], text: ['Halk geçim derdinden şikâyetçi.', 'People are angry about the cost of living.'], mood: true,
      opts: [{ t: ['Destek paketi aç', 'Announce a relief package'], fx: { credits: -320, happy: 11 } }, { t: ['Sert önlem al', 'Crack down'], fx: { happy: -6, relAll: -3 } }] },
    border: { title: ['Sınırda gerginlik', 'Tension at the border'], text: ['{P} ile sınırda tartışma çıktı.', 'A dispute broke out at the border with {P}.'], power: true,
      opts: [{ t: ['Geri adım at', 'Step back'], fx: { happy: -4, relP: 6 } }, { t: ['Sert konuş', 'Talk tough'], fx: { happy: 4, relP: -14 } }] }
  };
})(window.UG);
