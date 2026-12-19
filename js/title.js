'use strict';
// The pixel title on the main menu.
(function (UG) {
  const GLYPHS = {
    S: ['.1111', '1....', '1....', '.111.', '....1', '....1', '1111.'],
    O: ['.111.', '1...1', '1...1', '1...1', '1...1', '1...1', '.111.'],
    L: ['1....', '1....', '1....', '1....', '1....', '1....', '11111'],
    A: ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
    R: ['1111.', '1...1', '1...1', '1111.', '1.1..', '1..1.', '1...1'],
    I: ['111', '.1.', '.1.', '.1.', '.1.', '.1.', '111'],
    E: ['11111', '1....', '1....', '1111.', '1....', '1....', '11111'],
    G: ['.111.', '1...1', '1....', '1.111', '1...1', '1...1', '.111.'],
    ' ': ['..', '..', '..', '..', '..', '..', '..']
  };

  UG.drawTitle = function (cv) {
    const text = 'SOLAR SIEGE';
    let w = 0;
    for (const ch of text) w += GLYPHS[ch][0].length + 1;
    cv.width = w + 1; cv.height = 8;
    const x = cv.getContext('2d');
    const grad = ['#fff6c8', '#ffe082', '#ffca28', '#ffa000', '#ff7a00', '#f4511e', '#d84315'];
    for (const pass of [0, 1]) {
      let ox = 0;
      for (const ch of text) {
        const g = GLYPHS[ch];
        for (let r = 0; r < 7; r++) {
          for (let c = 0; c < g[r].length; c++) {
            if (g[r][c] !== '1') continue;
            x.fillStyle = pass === 0 ? '#3a1000' : grad[r];
            x.fillRect(ox + c + (pass === 0 ? 1 : 0), r + (pass === 0 ? 1 : 0), 1, 1);
          }
        }
        ox += g[0].length + 1;
      }
    }
    const scale = Math.max(4, Math.min(11, Math.floor(window.innerWidth / (w * 1.7))));
    cv.style.width = (cv.width * scale) + 'px';
    cv.style.height = (cv.height * scale) + 'px';
  };
})(window.UG);
