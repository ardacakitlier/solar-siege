'use strict';
// All on-screen text, in Turkish and English.
(function (UG) {
  const T = {
    tr: {
      play_solo: 'TEK OYUNCU', your_name: 'Adın', default_name: 'Komutan', map: 'Harita',
      map_sol: 'Güneş Sistemi', map_sol_d: 'Güneş, 28 dünya ve asteroit kuşağı', map_ac: 'Alpha Centauri', soon: 'Yakında',
      difficulty: 'Zorluk', relaxed: 'Rahat', standard: 'Normal', brutal: 'Acımasız',
      relaxed_d: 'İmparatorluklar seni 5:00 boyunca rahat bırakır ve sana az saldırır.',
      standard_d: 'Adil bir savaş: imparatorluklar seni 3:00 boyunca rahat bırakır.',
      brutal_d: 'Hızlı büyüyen, seni erkenden avlayan rakipler. Koruma 2:00.',
      start: 'BAŞLA', how_to: 'Nasıl oynanır', loading: 'Gezegenler hazırlanıyor...',
      choose_t: 'DÜNYANI SEÇ', choose_d: 'Üssünü kurmak için boş bir toprağa tıkla.',
      deploy_t: 'YERLEŞİLİYOR: {n}', deploy_d: 'Yerini değiştirmek için başka bir yere tıkla.',
      war_t: 'SAVAŞ BAŞLADI', war_d: 'Yayıl, ele geçir ve 28 dünyanın %80\'ini al.',
      protected: 'KORUMA', match_time: 'MAÇ SÜRESİ', control: 'DÜNYA KONTROLÜ', goal: 'HEDEF %80', you: 'Sen',
      paused: 'DURAKLATILDI',
      troops: 'ASKER', attack: 'SALDIRI', credits: 'KREDİ', structures: 'YAPILAR', fleet: 'FİLO', weapons: 'SİLAHLAR', unlocks: 'ÖZEL', arsenal: 'ARSENAL',
      at_war: '{n} savaşta', of_worlds: 'Toprak: {p}', per_s: '/sn',
      locked: 'Bir sonraki adımda gelecek',
      s_colony: 'Koloni', s_station: 'Uzay İstasyonu', s_factory: 'Fabrika', s_defense: 'Savunma Noktası', s_mdefense: 'Füze Savunması', s_silo: 'Füze Silosu',
      s_starship: 'Yıldız Gemisi', s_destroyer: 'Destroyer', s_atomic: 'Atom Bombası', s_hydrogen: 'Hidrojen Bombası',
      k_raider: 'Yağmacı', k_empire: 'İmparatorluk', k_human: 'Komutan', unclaimed: 'Boş',
      t_plains: 'Ova', t_highland: 'Yayla', t_mountain: 'Dağlık',
      tag_you: 'SEN', tag_war: 'SAVAŞTA', tag_neutral: 'TARAFSIZ',
      tt_troops: 'Asker', tt_land: 'Toprak', tt_neigh: 'Komşular', nearby: '{n} yakın',
      crowded: 'kalabalık, zor başlangıç', normal_start: 'dengeli başlangıç', quiet: 'sakin, rahat başlangıç',
      place_here: 'Üssünü buraya kurmak için tıkla', taken: 'Bu toprak dolu',
      click_attack: 'Tıkla: {n} ile saldır', click_expand: 'Tıkla: {n} ile yayıl', click_ship: 'Tıkla: {n} askerle Dropship gönder',
      own_land: 'Burası senin toprağın', right_more: 'Sağ tık: diğer seçenekler',
      need_rim: 'Dropship için bir gezegenin kenarında toprağın olmalı',
      r_attack: 'Saldır', r_ship: 'Dropship', r_ally: 'İttifak', r_focus: 'Odakla', r_info: 'Bilgi',
      attacks: 'SALDIRILAR', out_in: '{o} giden · {i} gelen', expansion: 'Yayılma', ship_to: 'Dropship → {x}', retreat: 'Geri çek', focus: 'Göster',
      e_conquered: '{x} ele geçirildi, {c} kredi aldın.', e_attacked: '{x} ({n}) sana saldırıyor!', e_shipIncoming: '{x} sana Dropship gönderiyor.',
      e_shipLanded: '{x} toprağına Dropship indirdi!', e_myShipLanded: 'Dropship\'in indi.', e_fell: '{x}, {y} tarafından yok edildi.',
      e_max: 'Aynı anda en fazla {n} Dropship gönderebilirsin.', e_few: 'Yeterli asker yok.', e_rim: 'Dropship için bir gezegenin kenarında toprağın olmalı.',
      e_noborder: 'Oraya sınırın yok.', e_protect_over: 'Koruma bitti, artık herkes saldırabilir!',
      elim_t: 'YOK EDİLDİN', elim_d: '{x} seni {t} anında ele geçirdi.', win_t: 'ZAFER', win_d: 'Dünyaların %80\'ini {t} sürede aldın.',
      lost_t: 'OYUN BİTTİ', lost_d: '{x}, dünyaların %80\'ini aldı.', leader: 'Lider: {x} · {p}',
      play_again: 'TEKRAR OYNA', keep_watching: 'İzlemeye devam et', to_title: 'Ana menü', resume: 'Devam et', restart: 'Yeniden başla',
      board: 'SIRALAMA', info_worlds: 'Dünyalar', close: 'Kapat',
      help_t: 'NASIL OYNANIR',
      help: [
        'Boş bir toprağa tıklayıp üssünü kur. Kısa bir koruma süren var.',
        'Askerlerin kendiliğinden artar ama tavana yaklaştıkça yavaşlar. Boşta bekletme, kullan.',
        'Alttan saldırı yüzdesini seç, sonra komşu bir toprağa tıkla. Boş toprağa tıklarsan yayılırsın.',
        'Başka gezegene geçmek için gezegenin kenarında toprağın olmalı. Oraya tıkla, Dropship gider.',
        'Sağ tık: saldır, Dropship, odakla ve bilgi menüsü.',
        'Fare tekerleği yakınlaştırır, sürükleyince harita kayar. Boşluk: duraklat. H: üssüne dön.',
        'Dünyaların %80\'ini alan kazanır.'
      ]
    },
    en: {
      play_solo: 'PLAY SOLO', your_name: 'Your name', default_name: 'Commander', map: 'Map',
      map_sol: 'Solar System', map_sol_d: 'The sun, 28 worlds and the asteroid belt', map_ac: 'Alpha Centauri', soon: 'Soon',
      difficulty: 'Difficulty', relaxed: 'Relaxed', standard: 'Standard', brutal: 'Brutal',
      relaxed_d: 'Empires leave you alone for 5:00 and rarely attack you.',
      standard_d: 'A fair fight: empires leave you alone for 3:00.',
      brutal_d: 'Rivals that grow fast and hunt you early. Protection 2:00.',
      start: 'START', how_to: 'How to play', loading: 'Preparing the planets...',
      choose_t: 'CHOOSE YOUR WORLD', choose_d: 'Click any unclaimed territory to place your base.',
      deploy_t: 'DEPLOYING IN {n}', deploy_d: 'Click elsewhere to move your base.',
      war_t: 'THE WAR BEGINS', war_d: 'Expand, conquer and take 80% of 28 worlds.',
      protected: 'PROTECTED', match_time: 'MATCH TIME', control: 'WORLD CONTROL', goal: 'GOAL 80%', you: 'You',
      paused: 'PAUSED',
      troops: 'TROOPS', attack: 'ATTACK', credits: 'CREDITS', structures: 'STRUCTURES', fleet: 'FLEET', weapons: 'WEAPONS', unlocks: 'UNLOCKS', arsenal: 'ARSENAL',
      at_war: '{n} at war', of_worlds: '{p} of the worlds', per_s: '/s',
      locked: 'Coming in the next update',
      s_colony: 'Colony', s_station: 'Space Station', s_factory: 'Factory', s_defense: 'Defense Post', s_mdefense: 'Missile Defense', s_silo: 'Missile Silo',
      s_starship: 'Starship', s_destroyer: 'Destroyer', s_atomic: 'Atomic Bomb', s_hydrogen: 'Hydrogen Bomb',
      k_raider: 'Raiders', k_empire: 'Empire', k_human: 'Commander', unclaimed: 'Unclaimed',
      t_plains: 'Plains', t_highland: 'Highland', t_mountain: 'Mountains',
      tag_you: 'YOU', tag_war: 'AT WAR', tag_neutral: 'NEUTRAL',
      tt_troops: 'Troops', tt_land: 'Territory', tt_neigh: 'Neighbours', nearby: '{n} nearby',
      crowded: 'crowded, tough start', normal_start: 'balanced start', quiet: 'quiet, easy start',
      place_here: 'Click to place your base here', taken: 'This land is taken',
      click_attack: 'Click: attack with {n}', click_expand: 'Click: expand with {n}', click_ship: 'Click: send a dropship with {n}',
      own_land: 'That is your own territory', right_more: 'Right-click for more actions',
      need_rim: 'A dropship needs your land on a planet\'s edge',
      r_attack: 'Attack', r_ship: 'Dropship', r_ally: 'Ally', r_focus: 'Focus', r_info: 'Info',
      attacks: 'ATTACKS', out_in: '{o} out · {i} in', expansion: 'Expansion', ship_to: 'Dropship → {x}', retreat: 'Retreat', focus: 'Show',
      e_conquered: 'You conquered {x} and took {c} credits.', e_attacked: '{x} ({n}) is attacking you!', e_shipIncoming: 'Dropship incoming from {x}.',
      e_shipLanded: '{x} landed a dropship on your territory!', e_myShipLanded: 'Your dropship landed.', e_fell: '{x} was eliminated by {y}.',
      e_max: 'You can only have {n} dropships out at once.', e_few: 'Not enough troops.', e_rim: 'A dropship needs your land on a planet\'s edge.',
      e_noborder: 'You do not border that land.', e_protect_over: 'Protection is over. Anyone can attack now!',
      elim_t: 'ELIMINATED', elim_d: 'Conquered by {x} at {t}.', win_t: 'VICTORY', win_d: 'You took 80% of the worlds in {t}.',
      lost_t: 'GAME OVER', lost_d: '{x} took 80% of the worlds.', leader: 'Leader: {x} · {p}',
      play_again: 'PLAY AGAIN', keep_watching: 'Keep watching', to_title: 'Main menu', resume: 'Resume', restart: 'Restart',
      board: 'LEADERBOARD', info_worlds: 'Worlds', close: 'Close',
      help_t: 'HOW TO PLAY',
      help: [
        'Click any unclaimed territory to place your base. You get a short protection time.',
        'Your troops grow on their own, but slower near the cap. Do not let them sit idle.',
        'Pick an attack percentage at the bottom, then click a neighbour. Click unclaimed land to expand.',
        'To reach another planet you need land on your planet\'s edge. Click there and a dropship flies.',
        'Right-click: attack, dropship, focus and info.',
        'Mouse wheel zooms, dragging moves the map. Space: pause. H: back to your base.',
        'The first to hold 80% of the worlds wins.'
      ]
    }
  };
  const saved = UG.store.get('solarsiege.lang');
  UG.lang = saved === 'tr' || saved === 'en' ? saved : (String(navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en');
  UG.t = function (k, v) {
    let s = T[UG.lang][k];
    if (s == null) s = T.en[k];
    if (s == null) return k;
    if (v && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (m, n) => (v[n] != null ? v[n] : m));
    return s;
  };
  UG.setLang = function (l) {
    UG.lang = l;
    UG.store.set('solarsiege.lang', l);
    document.documentElement.lang = l;
  };
})(window.UG);
