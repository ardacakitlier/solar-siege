'use strict';
// The pixel title on the main menu.
(function (UG) {
  // 5x7 pixel glyphs for the title (rows 0-1 reserved for the dot on İ)
  const GLYPHS = {
    U: ['1...1', '1...1', '1...1', '1...1', '1...1', '1...1', '.111.'],
    Z: ['11111', '....1', '...1.', '..1..', '.1...', '1....', '11111'],
    A: ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
    Y: ['1...1', '1...1', '.1.1.', '..1..', '..1..', '..1..', '..1..'],
    G: ['.111.', '1...1', '1....', '1.111', '1...1', '1...1', '.111.'],
    E: ['11111', '1....', '1....', '1111.', '1....', '1....', '11111'],
    N: ['1...1', '11..1', '1.1.1', '1..11', '1...1', '1...1', '1...1'],
    C: ['.111.', '1...1', '1....', '1....', '1....', '1...1', '.111.'],
    'İ': ['.111.', '..1..', '..1..', '..1..', '..1..', '..1..', '.111.'],
    ' ': ['...', '...', '...', '...', '...', '...', '...']
  };

  UG.drawTitle = function (cv) {
    const text = 'UZAY GENCİ';
    let w = 0;
    for (const ch of text) w += GLYPHS[ch][0].length + 1;
    const H = 7 + 2 + 2;
    cv.width = w + 1; cv.height = H + 1;
    const x = cv.getContext('2d');
    const grad = ['#fff59d', '#ffe082', '#ffd54f', '#ffca28', '#ffb300', '#ffa000', '#ff8f00', '#ff6f00', '#f4511e'];
    const plot = (px, py, col) => { x.fillStyle = col; x.fillRect(px, py, 1, 1); };
    for (const pass of [0, 1]) {
      let ox = 0;
      for (const ch of text) {
        const g = GLYPHS[ch];
        const draw = (gx, gy) => {
          if (pass === 0) plot(ox + gx + 1, gy + 1, '#3a1300');
          else plot(ox + gx, gy, grad[Math.min(grad.length - 1, gy)]);
        };
        for (let r = 0; r < 7; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '1') draw(c, r + 2);
        if (ch === 'İ') draw(2, 0);
        ox += g[0].length + 1;
      }
    }
    const scale = Math.max(4, Math.min(9, Math.floor(window.innerWidth / (w * 1.6))));
    cv.style.width = (cv.width * scale) + 'px';
    cv.style.height = (cv.height * scale) + 'px';
  };
})(window.UG);
