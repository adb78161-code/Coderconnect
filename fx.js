/* CoderConnect Style Studio (fx.js): movement, lighting, textures, sounds, visual moods and separate windows.
   Pure HTML/CSS/JS. Everything is saved on the device only (localStorage "cc_fx"). Nothing here touches Supabase. */
(function () {
  'use strict';
  const R = document.documentElement, EMBED = !!(typeof EMB !== 'undefined' && EMB);
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const zf = () => parseFloat(R.style.zoom) || 1;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------------------------------------------------------- settings
  const DEF = {
    motion: { enter: reduce ? 'fade' : 'auto', speed: reduce ? 'off' : 'normal', page: reduce ? 'none' : 'auto', press: !reduce, stagger: !reduce },
    light: { mode: 'off', touch: reduce ? 'off' : 'ripple', glow: false, cards: false },
    tex: { id: 'none', target: 'cards', strength: 0, size: 100 },
    sound: { on: true, vol: 40, pack: 'soft', all: true, off: {} },
    vis: { mood: false, accent: 'auto', ambient: 'none', focus: 'off', aura: 'none', auraColor: '#8b5cf6', shimmer: false, fab: false }
  };
  let S;
  try { S = JSON.parse(localStorage.getItem('cc_fx3') || 'null'); } catch { S = null; }
  const merge = (d, s) => { const o = {}; for (const k in d) o[k] = (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) ? merge(d[k], (s && s[k]) || {}) : (s && k in s ? s[k] : d[k]); return o; };
  S = merge(DEF, S || {});
  S.light.touch = 'off'; S.light.glow = false; S.light.cards = false; S.vis.shimmer = false; S.vis.fab = false;   // no tap rings or glow: the app stays plain
  const save = () => { try { localStorage.setItem('cc_fx3', JSON.stringify(S)); } catch { } };

  // ---------------------------------------------------------------- textures (drawn as SVG, no image files)
  const svg = (w, h, inner, defs = '') => `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${defs ? '<defs>' + defs + '</defs>' : ''}${inner}</svg>`;
  const D = '#000', L = '#fff';
  const noise = (f, oct, extra = '', w = 200, h = 200, mat) => svg(w, h, `<filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='${oct}' stitchTiles='stitch'/>${mat || "<feColorMatrix values='0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 1.4 -.2'/>"}</filter><rect width='100%' height='100%' filter='url(#n)'/>${extra}`);
  const rosette = (x, y, r) => `<g><ellipse cx='${x}' cy='${y}' rx='${r}' ry='${r * .8}' fill='${L}' fill-opacity='.10'/><path d='M${x - r} ${y} a${r} ${r * .8} 0 1 1 ${r * 1.7} ${r * .5}' fill='none' stroke='${D}' stroke-opacity='.7' stroke-width='${r * .45}' stroke-linecap='round'/><path d='M${x + r * .2} ${y + r * .9} a${r} ${r * .8} 0 0 1 -${r * 1.2} -${r * .4}' fill='none' stroke='${D}' stroke-opacity='.6' stroke-width='${r * .35}' stroke-linecap='round'/></g>`;
  const scallop = (w, h, rows, stroke, fillOp) => { let s = ''; for (let r = 0; r < rows; r++) for (let c = -1; c < 3; c++) { const x = c * w + (r % 2 ? w / 2 : 0), y = r * h / 2; s += `<path d='M${x} ${y + h / 2} a${w / 2} ${h / 2} 0 0 1 ${w} 0' fill='${L}' fill-opacity='${fillOp}' stroke='${stroke}' stroke-opacity='.55' stroke-width='1.6'/>`; } return s; };
  const TEX = {
    // ---- animals
    leopard: ['Leopard', 'Animals', () => svg(140, 140, rosette(30, 28, 15) + rosette(98, 22, 12) + rosette(70, 78, 16) + rosette(22, 108, 13) + rosette(118, 112, 14) + `<circle cx='60' cy='30' r='4' fill='${D}' fill-opacity='.6'/><circle cx='126' cy='66' r='4' fill='${D}' fill-opacity='.6'/><circle cx='42' cy='66' r='3' fill='${D}' fill-opacity='.6'/>`), 140],
    cheetah: ['Cheetah spots', 'Animals', () => svg(120, 120, [[12, 14, 6], [44, 8, 4], [80, 20, 7], [108, 10, 4], [26, 46, 5], [64, 52, 7], [100, 58, 5], [14, 88, 7], [48, 96, 5], [84, 100, 7], [110, 108, 4], [34, 70, 3], [94, 36, 3]].map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${D}' fill-opacity='.55'/>`).join('')), 120],
    zebra: ['Zebra stripes', 'Animals', () => svg(160, 120, [10, 38, 66, 94].map((y, i) => `<path d='M-10 ${y} q25 ${i % 2 ? 18 : -18} 50 0 t50 0 t50 0 t50 0' fill='none' stroke='${D}' stroke-opacity='.6' stroke-width='${11 + i % 2 * 3}' stroke-linecap='round'/>`).join('') + `<rect width='160' height='120' fill='${L}' fill-opacity='.05'/>`), 160],
    tiger: ['Tiger stripes', 'Animals', () => svg(160, 120, [[10, 0, 30, 120, 6], [52, 0, 78, 120, 9], [96, 0, 120, 120, 7], [138, 0, 160, 120, 8]].map(([a, b, c, d, w], i) => `<path d='M${a} ${b} Q${a + 16 + i * 3} 40 ${c} ${d / 2} T${c - 6} ${d}' fill='none' stroke='${D}' stroke-opacity='.6' stroke-width='${w}' stroke-linecap='round'/>`).join('') + `<path d='M30 20 q14 8 4 22 M110 70 q-14 8 -4 24' stroke='${D}' stroke-opacity='.5' stroke-width='4' fill='none' stroke-linecap='round'/>`), 160],
    snake: ['Snake skin', 'Animals', () => svg(60, 60, `<path d='M30 2 L58 30 L30 58 L2 30Z' fill='${L}' fill-opacity='.07' stroke='${D}' stroke-opacity='.6' stroke-width='2'/><path d='M30 14 L46 30 L30 46 L14 30Z' fill='none' stroke='${L}' stroke-opacity='.3' stroke-width='1.4'/><circle cx='30' cy='30' r='2.6' fill='${D}' fill-opacity='.5'/>`), 60],
    fish: ['Fish scales', 'Animals', () => svg(44, 44, scallop(44, 44, 2, D, .09) + `<path d='M6 38q16-12 32 0' stroke='${L}' stroke-opacity='.25' fill='none'/>`), 44],
    dragon: ['Dragon scales', 'Animals', () => svg(64, 64, scallop(64, 64, 2, D, .12) + `<circle cx='32' cy='46' r='3' fill='${L}' fill-opacity='.35'/><circle cx='0' cy='14' r='3' fill='${L}' fill-opacity='.35'/><circle cx='64' cy='14' r='3' fill='${L}' fill-opacity='.35'/>`), 64],
    giraffe: ['Giraffe patches', 'Animals', () => svg(150, 150, ["M10 14 L52 8 L62 40 L30 56 L8 40Z", "M72 10 L122 20 L130 54 L94 62 L68 36Z", "M14 74 L50 66 L66 100 L40 124 L12 104Z", "M80 82 L128 76 L140 116 L102 136 L76 112Z"].map(p => `<path d='${p}' fill='${D}' fill-opacity='.38' stroke='${D}' stroke-opacity='.6' stroke-width='2' stroke-linejoin='round'/>`).join('') + `<rect width='150' height='150' fill='${L}' fill-opacity='.06'/>`), 150],
    // ---- birds
    feather: ['Feathers', 'Birds', () => svg(60, 90, `<path d='M30 4 C8 26 8 62 30 86 C52 62 52 26 30 4Z' fill='${L}' fill-opacity='.08' stroke='${D}' stroke-opacity='.55' stroke-width='1.6'/><path d='M30 4 V86' stroke='${D}' stroke-opacity='.6' stroke-width='1.6'/>${[18, 30, 42, 54, 66].map(y => `<path d='M30 ${y} L14 ${y - 8} M30 ${y} L46 ${y - 8}' stroke='${D}' stroke-opacity='.4' stroke-width='1.2'/>`).join('')}`), 60],
    peacock: ['Peacock eyes', 'Birds', () => svg(80, 60, [[20, 15], [60, 15], [0, 45], [40, 45], [80, 45]].map(([x, y]) => `<ellipse cx='${x}' cy='${y}' rx='15' ry='20' fill='${L}' fill-opacity='.07' stroke='${D}' stroke-opacity='.5' stroke-width='1.4'/><ellipse cx='${x}' cy='${y}' rx='9' ry='13' fill='none' stroke='${L}' stroke-opacity='.45' stroke-width='2'/><ellipse cx='${x}' cy='${y}' rx='4.5' ry='7' fill='${D}' fill-opacity='.5'/>`).join('')), 80],
    owl: ['Owl plumage', 'Birds', () => svg(48, 36, [0, 18].map((y, i) => `<path d='M${i ? -24 : 0} ${y + 16} l24 -16 l24 16 l24 -16' fill='none' stroke='${D}' stroke-opacity='.5' stroke-width='3'/><path d='M${i ? -24 : 0} ${y + 24} l24 -16 l24 16 l24 -16' fill='none' stroke='${L}' stroke-opacity='.25' stroke-width='2'/>`).join('')), 48],
    // ---- buildings
    brick: ['Brick wall', 'Buildings', () => svg(80, 48, `<rect width='80' height='48' fill='${L}' fill-opacity='.04'/>${[0, 1, 2, 3].map(r => [0, 1].map(c => `<rect x='${c * 40 + (r % 2 ? -20 : 0) + 1}' y='${r * 12 + 1}' width='38' height='10' fill='${L}' fill-opacity='.07' stroke='${D}' stroke-opacity='.5' stroke-width='1.4'/>`).join('') + (r % 2 ? `<rect x='59' y='${r * 12 + 1}' width='38' height='10' fill='${L}' fill-opacity='.07' stroke='${D}' stroke-opacity='.5' stroke-width='1.4'/>` : '')).join('')}`), 80],
    skyline: ['City skyline', 'Buildings', () => svg(200, 140, [[4, 50, 34], [44, 20, 40], [90, 64, 30], [126, 34, 38], [170, 70, 26]].map(([x, y, w]) => `<rect x='${x}' y='${y}' width='${w}' height='${140 - y}' fill='${D}' fill-opacity='.35' stroke='${L}' stroke-opacity='.3'/>` + Array.from({ length: Math.floor((140 - y) / 12) }, (_, r) => Array.from({ length: Math.floor(w / 10) }, (_, c) => ((r * 7 + c * 3 + x) % 5 < 2) ? `<rect x='${x + 4 + c * 10}' y='${y + 5 + r * 12}' width='5' height='6' fill='${L}' fill-opacity='.55'/>` : '').join('')).join('')).join('')), 200],
    concrete: ['Concrete', 'Buildings', () => noise(.8, 3, '', 160, 160), 160],
    glass: ['Glass tower', 'Buildings', () => svg(70, 90, `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${L}' stop-opacity='.28'/><stop offset='.5' stop-color='${L}' stop-opacity='0'/><stop offset='1' stop-color='${L}' stop-opacity='.16'/></linearGradient></defs><rect x='1' y='1' width='68' height='88' fill='url(#g)' stroke='${L}' stroke-opacity='.4' stroke-width='1.6'/><path d='M1 45 H69 M35 1 V89' stroke='${L}' stroke-opacity='.3'/>`), 70],
    tiles: ['Mosaic tiles', 'Buildings', () => svg(60, 60, `<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${L}' stop-opacity='.2'/><stop offset='1' stop-color='${D}' stop-opacity='.18'/></linearGradient></defs>${[0, 1].map(r => [0, 1].map(c => `<rect x='${c * 30 + 2}' y='${r * 30 + 2}' width='26' height='26' rx='3' fill='url(#g)' stroke='${D}' stroke-opacity='.4'/>`).join('')).join('')}`), 60],
    arches: ['Arch jali', 'Buildings', () => svg(60, 80, `<path d='M6 78 V34 a24 24 0 0 1 48 0 V78' fill='${L}' fill-opacity='.05' stroke='${D}' stroke-opacity='.55' stroke-width='2'/><path d='M16 78 V36 a14 14 0 0 1 28 0 V78' fill='none' stroke='${L}' stroke-opacity='.4' stroke-width='1.6'/><circle cx='30' cy='30' r='4' fill='${D}' fill-opacity='.4'/>`), 60],
    roof: ['Pagoda roof', 'Buildings', () => svg(40, 40, scallop(40, 40, 2, D, .1).replace(/a20 20/g, 'a20 14')), 40],
    // ---- polished surfaces
    metal: ['Brushed metal', 'Polished', () => noise('0.004 0.9', 2, `<rect width='100%' height='100%' fill='${L}' fill-opacity='.04'/>`, 220, 220), 220],
    marble: ['Marble', 'Polished', () => noise('0.006 0.012', 4, '', 260, 260, "<feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  3 0 0 0 -1.15'/>"), 260],
    leather: ['Leather grain', 'Polished', () => noise(.06, 3, '', 160, 160, "<feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.2 0 0 0 -.8'/>"), 160],
    carbon: ['Carbon fibre', 'Polished', () => svg(24, 24, `<rect width='12' height='12' fill='${D}' fill-opacity='.45'/><rect x='12' y='12' width='12' height='12' fill='${D}' fill-opacity='.45'/><rect x='12' width='12' height='12' fill='${L}' fill-opacity='.10'/><rect y='12' width='12' height='12' fill='${L}' fill-opacity='.10'/><path d='M0 6 H12 M12 18 H24' stroke='${L}' stroke-opacity='.2'/>`), 24],
    hex: ['Honeycomb', 'Polished', () => svg(56, 98, `<path d='M28 2 L54 17 V47 L28 62 L2 47 V17Z M28 64 L54 79 V109 M28 64 L2 79 V109' fill='${L}' fill-opacity='.05' stroke='${D}' stroke-opacity='.55' stroke-width='2'/><path d='M28 2 L54 17 V47 L28 62 L2 47 V17Z' fill='none' stroke='${L}' stroke-opacity='.25' stroke-width='1' transform='translate(0 0)'/>`), 56]
  };
  const AUTOTEX = { discover: 'skyline', friends: 'peacock', communities: 'tiles', play: 'carbon', profile: 'feather', user: 'feather', edit: 'feather' };
  const texCache = {};
  const texUrl = id => { if (!TEX[id]) return 'none'; return texCache[id] || (texCache[id] = "url('data:image/svg+xml," + encodeURIComponent(TEX[id][2]()).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/'/g, '%27') + "')"); };

  // ---------------------------------------------------------------- sound (synthesised, no audio files)
  let AC = null, master = null;
  const ac = () => { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.connect(AC.destination); } catch { AC = false; } } if (AC && AC.state === 'suspended') AC.resume().catch(() => { }); return AC; };
  const REC = {
    tap: [[520, 0, .05, .5]], nav: [[440, 0, .06, .5], [660, .05, .08, .5]], toggle: [[600, 0, .04, .5], [820, .04, .06, .5]],
    drag: [[300, 0, .14, .45, 560]], drop: [[520, 0, .1, .5, 200], [200, .09, .14, .55]],
    save: [[523, 0, .09, .5], [659, .08, .09, .5], [784, .16, .18, .5]], open: [[392, 0, .08, .5, 520], [587, .07, .15, .5]], close: [[587, 0, .08, .5, 440], [392, .07, .13, .5]],
    run: [[330, 0, .07, .5], [440, .07, .07, .5], [554, .14, .07, .5], [880, .22, .2, .55, 1100]], success: [[659, 0, .1, .5], [880, .1, .22, .55]], error: [[220, 0, .14, .6, 160], [165, .14, .24, .6]],
    connect: [[440, 0, .08, .5], [660, .09, .08, .5], [550, .18, .18, .5, 880]], message: [[880, 0, .07, .5], [1175, .08, .13, .5]], notify: [[784, 0, .1, .5], [988, .12, .1, .5], [1319, .24, .22, .5]],
    like: [[700, 0, .07, .5, 1000], [1000, .07, .16, .5]], post: [[330, 0, .08, .5], [495, .08, .08, .5], [660, .16, .18, .55]], delete: [[400, 0, .13, .5, 150]]
  };
  const SNAMES = { tap: 'Tap', nav: 'Move between pages', toggle: 'Switch on/off', drag: 'Drag', drop: 'Drop', save: 'Save', open: 'Open', close: 'Close', run: 'Run code', success: 'Success', error: 'Error', connect: 'Connect (friend, collab)', message: 'Message', notify: 'Notification', like: 'Like', post: 'Post / publish', delete: 'Delete' };
  const PACKS = {
    soft: { n: 'Soft', w: 'sine', p: 1, d: 1.2, v: 1 }, arcade: { n: 'Arcade', w: 'square', p: 1, d: .8, v: .38 }, scifi: { n: 'Sci-fi', w: 'sawtooth', p: 1.1, d: 1.1, v: .3, f: 2400, g: 1.7 },
    wood: { n: 'Wood', w: 'triangle', p: .75, d: .5, v: 1.1 }, bubble: { n: 'Bubble', w: 'sine', p: 1.2, d: .9, v: .9, g: 1.45 }, piano: { n: 'Piano', w: 'triangle', p: 1, d: 2.2, v: .8, h: 1 }
  };
  const last = {};
  function sound(name, force) {
    if (EMBED || (!force && (!S.sound.on || S.sound.off[name]))) return;
    const now = performance.now(); if (!force && last[name] && now - last[name] < 70) return; last[name] = now;
    const a = ac(); if (!a || !REC[name]) return; const P = PACKS[S.sound.pack] || PACKS.soft; master.gain.value = Math.min(1, S.sound.vol / 100) * .6;
    REC[name].forEach(([f, st, du, vo, sl]) => {
      const t0 = a.currentTime + st, dur = du * P.d, o = a.createOscillator(), g = a.createGain(); let node = o;
      o.type = P.w; o.frequency.setValueAtTime(f * P.p, t0);
      const to = sl ? sl * P.p : (P.g ? f * P.p * P.g : 0); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(.001, vo * P.v), t0 + .008); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur + .04);
      if (P.f) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = P.f; o.connect(fl); node = fl; }
      node.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + .08);
      if (P.h) { const o2 = a.createOscillator(), g2 = a.createGain(); o2.type = 'sine'; o2.frequency.setValueAtTime(f * 2, t0); g2.gain.setValueAtTime(.0001, t0); g2.gain.exponentialRampToValueAtTime(vo * .25, t0 + .008); g2.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o2.connect(g2); g2.connect(master); o2.start(t0); o2.stop(t0 + dur + .05); }
    });
  }
  window.fxSound = sound;
  window.fxActSound = act => actSound(act);
  const actSound = act => {
    if (!act) return 'tap';
    if (/^(pgrun|prun|run|chrun|chcheck|helpcheck|tjson)/.test(act)) return 'run';
    if (/^unblock/.test(act)) return 'toggle';
    if (/(^|[a-z])(save|psave|pgsave|nsave|setsave)/.test(act) || /^save/.test(act)) return 'save';
    if (/publish|^post|newpost|dopost|^shpost|share/.test(act)) return 'post';
    if (/like|heart/.test(act)) return 'like';
    if (/del|remove|clear|unfriend|reset|nclear|block/.test(act)) return 'delete';
    if (/close|cancel|back|logout|dismiss|later|kick|leave/.test(act)) return 'close';
    if (/^add$|invite|collab|join|accept|friend|follow|connect|codewith|colstart|req|pfadd/.test(act)) return 'connect';
    if (/send|msg|chat|dm/.test(act)) return 'message';
    if (/^nav$|^go|user|open|view|profile|post$|menu|nopen|studio|window/.test(act)) return act === 'nav' ? 'nav' : 'open';
    if (/theme|toggle|seg|set|fit|tab|lbset|pgtab/.test(act)) return 'toggle';
    return 'tap';
  };

  // ---------------------------------------------------------------- CSS
  const css = `
@property --fxhue{syntax:'<number>';inherits:true;initial-value:265}
html{transition:--fxhue .9s ease}
html[data-mood]{--fxacc:hsl(var(--fxhue) 90% 64%)}
html:not([data-mood]){--fxhue:265}
html{--fxacc:hsl(var(--fxhue) 90% 64%);--fxd:420ms;--fxe:cubic-bezier(.2,.8,.2,1)}
html[data-mood][data-view=discover]{--fxhue:265}html[data-mood][data-view=friends]{--fxhue:190}html[data-mood][data-view=communities]{--fxhue:28}html[data-mood][data-view=play]{--fxhue:145}html[data-mood][data-view=profile],html[data-mood][data-view=user],html[data-mood][data-view=edit]{--fxhue:330}html[data-mood][data-view=chat]{--fxhue:210}
/* ---- movement */
@keyframes fx-pop{0%{opacity:0;transform:scale(.72)}60%{opacity:1;transform:scale(1.045)}100%{opacity:1;transform:none}}
@keyframes fx-slowfast{0%{opacity:0;transform:translateY(34px)}100%{opacity:1;transform:none}}
@keyframes fx-fastslow{0%{opacity:0;transform:translateX(-46px)}100%{opacity:1;transform:none}}
@keyframes fx-bounce{0%{opacity:0;transform:translateY(-60px)}55%{opacity:1;transform:translateY(10px)}75%{transform:translateY(-5px)}100%{transform:none}}
@keyframes fx-flip{0%{opacity:0;transform:perspective(600px) rotateX(-70deg)}100%{opacity:1;transform:none}}
@keyframes fx-zoom{0%{opacity:0;transform:scale(1.4)}100%{opacity:1;transform:none}}
@keyframes fx-fade{0%{opacity:0}100%{opacity:1}}
@keyframes fx-elastic{0%{opacity:0;transform:scale(.4)}40%{opacity:1;transform:scale(1.12)}60%{transform:scale(.94)}80%{transform:scale(1.03)}100%{transform:none}}
@keyframes fx-swing{0%{opacity:0;transform:perspective(500px) rotateY(60deg) translateX(30px)}100%{opacity:1;transform:none}}
@keyframes fx-pg-slide{0%{opacity:0;transform:translateX(26px)}100%{opacity:1;transform:none}}
@keyframes fx-pg-rise{0%{opacity:0;transform:translateY(30px) scale(.98)}100%{opacity:1;transform:none}}
@keyframes fx-pg-zoom{0%{opacity:0;transform:scale(.94)}100%{opacity:1;transform:none}}
@keyframes fx-pg-fade{0%{opacity:0}100%{opacity:1}}
html[data-speed=slowmo]{--fxd:1500ms}html[data-speed=slow]{--fxd:900ms}html[data-speed=normal]{--fxd:420ms}html[data-speed=fast]{--fxd:220ms}html[data-speed=off]{--fxd:1ms}
html[data-enter=auto]{--fxa:fx-pop}
html[data-enter=auto] #app .fpost{--fxa:fx-fastslow;--fxe:cubic-bezier(0,.7,.25,1)}
html[data-enter=auto] #app .nitem{--fxa:fx-slowfast;--fxe:cubic-bezier(.75,0,1,.6)}
html[data-enter=auto] #app .ccard{--fxa:fx-flip}
html[data-enter=auto] #app .pfc{--fxa:fx-zoom}
html[data-enter=pop]{--fxa:fx-pop}html[data-enter=slowfast]{--fxa:fx-slowfast;--fxe:cubic-bezier(.75,0,1,.6)}html[data-enter=fastslow]{--fxa:fx-fastslow;--fxe:cubic-bezier(0,.7,.25,1)}
html[data-enter=bounce]{--fxa:fx-bounce}html[data-enter=flip]{--fxa:fx-flip}html[data-enter=zoom]{--fxa:fx-zoom}html[data-enter=fade]{--fxa:fx-fade}html[data-enter=elastic]{--fxa:fx-elastic}html[data-enter=swing]{--fxa:fx-swing}
html[data-enter]:not([data-enter=none]) :is(#app .cardx,#app .fpost,#app .ccard,#app .nitem,#app .pfc){animation:var(--fxa,fx-pop) var(--fxd) var(--fxe) both;animation-delay:var(--fxdl,0ms)}
html[data-page=auto] #app.view{animation:fx-pg-slide var(--fxd) var(--fxe) both}html[data-page=auto][data-view=play] #app.view{animation:fx-pg-rise var(--fxd) var(--fxe) both}html[data-page=auto]:is([data-view=profile],[data-view=user]) #app.view{animation:fx-pg-zoom var(--fxd) var(--fxe) both}html[data-page=slide] #app.view{animation:fx-pg-slide var(--fxd) var(--fxe) both}html[data-page=rise] #app.view{animation:fx-pg-rise var(--fxd) var(--fxe) both}html[data-page=zoom] #app.view{animation:fx-pg-zoom var(--fxd) var(--fxe) both}html[data-page=fade] #app.view{animation:fx-pg-fade var(--fxd) var(--fxe) both}
html[data-press] :is(.btn,.pill,.fact,.seg button,#nav button,.menuitem){transition:transform .18s cubic-bezier(.3,1.6,.5,1),box-shadow .2s,background-color .2s}
html[data-press] :is(.btn,.pill,.fact,.seg button,#nav button,.menuitem):active{transform:scale(.92)}
html[data-press] #nav button.on svg{animation:fx-elastic .5s both}
/* ---- lighting */
#fxlight{position:fixed;inset:0;pointer-events:none;z-index:1900;opacity:0;transition:opacity .35s}
#fxlight.on{opacity:1}
html[data-light=spot] #fxlight{background:radial-gradient(circle 190px at var(--lx,50%) var(--ly,50%),rgba(255,255,255,.17),transparent 70%);mix-blend-mode:screen}
html[data-light=neon] #fxlight{background:radial-gradient(circle 230px at var(--lx,50%) var(--ly,50%),color-mix(in srgb,var(--fxacc) 38%,transparent),transparent 70%);mix-blend-mode:screen}
html[data-light=torch] #fxlight{background:radial-gradient(circle 150px at var(--lx,50%) var(--ly,50%),transparent 0,transparent 55%,rgba(0,0,10,.82) 100%);opacity:0}
html[data-light=torch] #fxlight.on{opacity:1}
html[data-light=aurora] #fxlight{opacity:1;background:radial-gradient(40vmax 30vmax at 20% 10%,color-mix(in srgb,var(--fxacc) 26%,transparent),transparent 70%),radial-gradient(36vmax 28vmax at 85% 80%,hsl(calc(var(--fxhue) + 70) 90% 60%/.2),transparent 70%);mix-blend-mode:screen;animation:fx-aur 14s ease-in-out infinite alternate}
@keyframes fx-aur{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(3%,-3%,0) scale(1.12)}}
html[data-light=pulse] #fxlight{opacity:1;background:radial-gradient(60vmax 60vmax at 50% 110%,color-mix(in srgb,var(--fxacc) 30%,transparent),transparent 70%);mix-blend-mode:screen;animation:fx-pulse 3.2s ease-in-out infinite}
@keyframes fx-pulse{0%,100%{opacity:.25}50%{opacity:1}}
html[data-light=off] #fxlight{display:none}
html[data-cardlight] :is(.cardx,.fpost,.ccard,.nitem){position:relative}
html[data-cardlight] :is(.cardx,.fpost,.ccard)::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(220px circle at var(--mx,50%) var(--my,50%),color-mix(in srgb,var(--fxacc) 22%,transparent),transparent 65%);z-index:1}
html[data-cardlight] :is(.cardx,.fpost,.ccard):is(:hover,.fxlit)::before{opacity:1}
html[data-cardlight] :is(.cardx,.fpost,.ccard):is(:hover,.fxlit){box-shadow:0 0 0 1px color-mix(in srgb,var(--fxacc) 55%,transparent),0 0 22px color-mix(in srgb,var(--fxacc) 20%,transparent)}
html[data-glow] :is(.btn-primary,.pill.on,.seg .on,.btn-outline-primary:hover){box-shadow:0 0 16px color-mix(in srgb,var(--fxacc) 60%,transparent)}
html[data-glow] .brand,html[data-glow] header h1{text-shadow:0 0 14px color-mix(in srgb,var(--fxacc) 70%,transparent)}
html[data-glow] #nav button.on{color:var(--fxacc);filter:drop-shadow(0 0 6px var(--fxacc))}
.fxrip{position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;pointer-events:none;z-index:1950;border:2px solid var(--fxacc);background:color-mix(in srgb,var(--fxacc) 28%,transparent);animation:fx-rip .6s ease-out forwards}
@keyframes fx-rip{0%{transform:scale(.3);opacity:.9}100%{transform:scale(5);opacity:0}}
.fxspk{position:fixed;width:7px;height:7px;margin:-3px 0 0 -3px;border-radius:50%;pointer-events:none;z-index:1950;background:var(--fxacc);box-shadow:0 0 8px var(--fxacc);animation:fx-spk .7s ease-out forwards}
@keyframes fx-spk{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}
.fxring{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;pointer-events:none;z-index:1950;border:3px double var(--fxacc);animation:fx-rip .8s cubic-bezier(.2,.8,.2,1) forwards}
/* ---- texture */
#fxtex{position:fixed;inset:0;pointer-events:none;z-index:0;display:none;background-image:var(--tex);background-size:var(--texsz,140px);opacity:var(--texop,.3)}
html[data-texbg] #fxtex{display:block}
html[data-texcards] :is(.cardx,.fpost,.ccard,.pfc){position:relative}
html[data-texcards] :is(.cardx,.fpost,.ccard,.pfc)::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background-image:var(--tex);background-size:var(--texsz,140px);opacity:var(--texop,.3);z-index:0}
html[data-texbars] :is(header,#nav)::after{content:'';position:absolute;inset:0;pointer-events:none;background-image:var(--tex);background-size:var(--texsz,140px);opacity:var(--texop,.3)}
html[data-texbars] :is(header,#nav){position:relative}html[data-texbars] header{position:sticky}html[data-texbars] #nav{position:fixed}
/* ---- ambient canvas, focus */
#fxamb{opacity:.6;position:fixed;left:0;top:0;width:calc(100*var(--vw,1vw));height:calc(100*var(--dvh,1dvh));pointer-events:none;z-index:0;display:none}
html[data-amb] #fxamb{display:block}
html[data-focus=card] #app:has(.fxfocus) :is(.cardx,.fpost,.ccard,.pfc):not(.fxfocus){opacity:.3;filter:blur(1.5px) saturate(.7);transition:opacity .35s,filter .35s}
html[data-focus=card] #app .fxfocus{transform:scale(1.015);box-shadow:0 0 0 2px var(--fxacc),0 12px 40px #0008;z-index:3;transition:transform .35s,box-shadow .35s}
#fxruler{position:fixed;left:0;right:0;pointer-events:none;z-index:1800;display:none}
html[data-focus=read] #fxruler{display:block}
#fxruler i{position:fixed;left:0;right:0;background:rgba(0,0,8,.62);backdrop-filter:blur(1.5px)}
html[data-focus=zen] :is(header,#nav,.symbar){opacity:.08;pointer-events:none;transition:opacity .4s}
html[data-focus=zen] :is(header,#nav):hover{opacity:1}
html[data-zenlite] :is(header,#nav){opacity:.18;transition:opacity .4s}html[data-zenlite] :is(header,#nav):hover,html[data-zenlite] :is(header,#nav):focus-within{opacity:1}
/* ---- personal visuals */
html[data-aura=ring] .pfhead .av,html[data-aura=ring] .pfhead img{box-shadow:0 0 0 3px var(--auc),0 0 26px var(--auc)}
html[data-aura=pulse] .pfhead .av,html[data-aura=pulse] .pfhead img{animation:fx-auraP 2.2s ease-in-out infinite}
@keyframes fx-auraP{0%,100%{box-shadow:0 0 0 2px var(--auc),0 0 10px var(--auc)}50%{box-shadow:0 0 0 5px var(--auc),0 0 38px var(--auc)}}
html[data-aura=rainbow] .pfhead .av,html[data-aura=rainbow] .pfhead img{box-shadow:0 0 0 3px #fff,0 0 0 6px hsl(var(--fxhue) 100% 60%),0 0 30px hsl(calc(var(--fxhue) + 90) 100% 60%);animation:fx-hue 5s linear infinite}
@keyframes fx-hue{to{filter:hue-rotate(360deg)}}
html[data-aura=flame] .pfhead .av,html[data-aura=flame] .pfhead img{box-shadow:0 -6px 22px #ff7a00,0 -12px 36px #ff3d00aa,0 0 0 3px #ffb300;animation:fx-flame 1.1s ease-in-out infinite alternate}
@keyframes fx-flame{0%{box-shadow:0 -4px 16px #ff7a00,0 -8px 28px #ff3d0088,0 0 0 3px #ffb300}100%{box-shadow:0 -9px 28px #ff9a00,0 -16px 44px #ff3d00bb,0 0 0 3px #ffd54f}}
html[data-shimmer] .pf h1,html[data-shimmer] header .brand{background:linear-gradient(90deg,var(--fxacc),#fff 30%,hsl(calc(var(--fxhue) + 80) 95% 65%) 60%,var(--fxacc));background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;-webkit-text-fill-color:transparent;animation:fx-sh 6s linear infinite}
@keyframes fx-sh{to{background-position:-250% 0}}
html[data-mood] body::before{content:'';position:fixed;inset:0;pointer-events:none;z-index:0;background:radial-gradient(70vmax 45vmax at 12% -8%,hsl(var(--fxhue) 90% 55%/.20),transparent 70%),radial-gradient(60vmax 40vmax at 100% 105%,hsl(calc(var(--fxhue) + 60) 90% 55%/.14),transparent 70%)}
/* ---- embedded window mode */
html.embed :is(header,#nav,#fxfab_unused,#fxwdock){display:none!important}
html.embed main{padding-top:8px!important;padding-bottom:16px!important}
@media (prefers-reduced-motion:reduce){html[data-honor] *{animation-duration:1ms!important}}
`;
  const st = document.createElement('style'); st.id = 'fxcss'; st.textContent = css; document.head.append(st);

  // ---------------------------------------------------------------- layers
  const mk = (tag, id, parent = document.body) => { const e = document.createElement(tag); if (id) e.id = id; parent.append(e); return e; };
  const light = mk('div', 'fxlight'), texl = mk('div', 'fxtex'), amb = mk('canvas', 'fxamb'), ruler = mk('div', 'fxruler');
  ruler.innerHTML = '<i id="fxr1"></i><i id="fxr2"></i>';
  let viewNow = 'discover';
  const AMBAUTO = { discover: 'stars', friends: 'fireflies', communities: 'bubbles', play: 'code', profile: 'fireflies', user: 'fireflies', edit: 'fireflies', chat: 'stars', post: 'stars' };
  const ambNow = () => S.vis.ambient === 'auto' ? (AMBAUTO[viewNow] || 'stars') : S.vis.ambient;
  const fine = matchMedia('(pointer: fine)').matches;
  const focusNow = () => S.vis.focus === 'auto' ? (fine ? 'card' : 'off') : S.vis.focus;

  // ---------------------------------------------------------------- apply settings
  function measureChrome() {
    const h = $('header'), n = $('#nav');
    R.style.setProperty('--hdh', (h ? h.offsetHeight : 56) + 'px'); R.style.setProperty('--navh', (n && n.offsetHeight ? n.offsetHeight : 64) + 'px');
  }
  function apply() {
    const m = S.motion, l = S.light, t = S.tex, v = S.vis;
    R.dataset.enter = m.enter === 'none' ? 'none' : m.enter; R.dataset.speed = m.speed; R.dataset.page = m.page;
    R.toggleAttribute('data-press', !!m.press);
    R.dataset.light = l.mode; R.toggleAttribute('data-glow', !!l.glow); R.toggleAttribute('data-cardlight', !!l.cards && l.mode !== 'off' || !!l.cards);
    R.toggleAttribute('data-mood', !!v.mood); R.toggleAttribute('data-shimmer', !!v.shimmer); R.toggleAttribute('data-fab', !!v.fab && !EMBED);
    if (v.accent && v.accent !== 'auto') R.style.setProperty('--fxacc', v.accent); else R.style.removeProperty('--fxacc');
    R.dataset.aura = v.aura; R.style.setProperty('--auc', v.auraColor); R.dataset.focus = focusNow();
    let id = t.id; if (id === 'auto') id = AUTOTEX[viewNow] || 'none';
    const on = id !== 'none' && TEX[id];
    R.style.setProperty('--tex', on ? texUrl(id) : 'none'); R.style.setProperty('--texop', (t.strength / 100 * (R.dataset.ui === 'peacock' ? .3 : 1)).toFixed(2));
    R.style.setProperty('--texsz', on ? Math.round(TEX[id][3] * t.size / 100) + 'px' : '140px');
    R.toggleAttribute('data-texbg', !!on && /^(bg|both|all)$/.test(t.target)); R.toggleAttribute('data-texcards', !!on && /^(cards|both|all)$/.test(t.target)); R.toggleAttribute('data-texbars', !!on && /^(bars|all)$/.test(t.target));
    R.toggleAttribute('data-amb', ambNow() !== 'none' && !EMBED); ambStart();
    if (focusNow() !== 'read') ruler.style.display = ''; measureChrome();
  }

  // ---------------------------------------------------------------- pointer: light, ripples, card glow, focus
  let lightT = 0, lastFocus = null;
  const pos = e => { const z = zf(); return [e.clientX / z, e.clientY / z]; };
  function moveLight(e) {
    const [x, y] = pos(e); R.style.setProperty('--lx', x + 'px'); R.style.setProperty('--ly', y + 'px');
    if (S.light.mode === 'spot' || S.light.mode === 'neon' || S.light.mode === 'torch') { light.classList.add('on'); clearTimeout(lightT); if (e.pointerType !== 'mouse') lightT = setTimeout(() => light.classList.remove('on'), 900); }
    const c = e.target.closest?.('.cardx,.fpost,.ccard'); if (c && S.light.cards) { const r = c.getBoundingClientRect(), z = zf(); c.style.setProperty('--mx', (e.clientX - r.left) / z + 'px'); c.style.setProperty('--my', (e.clientY - r.top) / z + 'px'); }
    if (focusNow() === 'read') { const r1 = $('#fxr1'), r2 = $('#fxr2'), h = 54; r1.style.top = '0'; r1.style.height = Math.max(0, y - h) + 'px'; r2.style.top = (y + h) + 'px'; r2.style.bottom = '0'; }
  }
  addEventListener('pointermove', moveLight, { passive: true });
  addEventListener('pointerleave', () => light.classList.remove('on'));
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') lightT = setTimeout(() => light.classList.remove('on'), 350); }, { passive: true });
  function burst(x, y) { if (reduce) return; for (let i = 0; i < 9; i++) { const d = document.createElement('div'); d.className = 'fxspk'; const a = Math.PI * 2 * i / 9 + Math.random() * .5, r = 26 + Math.random() * 30; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.setProperty('--dx', Math.cos(a) * r + 'px'); d.style.setProperty('--dy', Math.sin(a) * r + 'px'); document.body.append(d); setTimeout(() => d.remove(), 800); } }
  addEventListener('pointerdown', e => {
    moveLight(e);
    const [x, y] = pos(e), mode = S.light.touch;
    if (mode !== 'off') {
      if (mode === 'ripple' || mode === 'ring') { const d = document.createElement('div'); d.className = mode === 'ring' ? 'fxring' : 'fxrip'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); setTimeout(() => d.remove(), 900); }
      if (mode === 'sparkle') for (let i = 0; i < 9; i++) { const d = document.createElement('div'); d.className = 'fxspk'; const a = Math.PI * 2 * i / 9 + Math.random() * .5, r = 26 + Math.random() * 30; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.setProperty('--dx', Math.cos(a) * r + 'px'); d.style.setProperty('--dy', Math.sin(a) * r + 'px'); document.body.append(d); setTimeout(() => d.remove(), 800); }
    }
    const pa = e.target.closest?.('[data-act]')?.dataset.act; if (pa && /like|follow|accept|^add$|publish|^post|save|invite/.test(pa) && mode !== 'sparkle') burst(x, y);
    const c = e.target.closest?.('.cardx,.fpost,.ccard'); if (c) { c.classList.add('fxlit'); setTimeout(() => c.classList.remove('fxlit'), 700); }
    if (focusNow() === 'card') { const f = e.target.closest?.('#app .cardx,#app .fpost,#app .ccard,#app .pfc'); if (f !== lastFocus) { lastFocus?.classList.remove('fxfocus'); lastFocus = f || null; f?.classList.add('fxfocus'); } }
    // sounds for any tap on a control
    if (S.sound.all) { const b = e.target.closest?.('[data-act],button,a[href],.nitem,.form-check-input,summary'); if (b && !b.closest('#fxstudio .fxplay')) sound(actSound(b.dataset?.act || (b.closest('#nav') ? 'nav' : ''))); }
  }, { capture: true, passive: true });
  addEventListener('pointerover', e => { if (focusNow() === 'card' && e.pointerType === 'mouse') { const f = e.target.closest?.('#app .cardx,#app .fpost,#app .ccard,#app .pfc'); if (f && f !== lastFocus) { lastFocus?.classList.remove('fxfocus'); lastFocus = f; f.classList.add('fxfocus'); } } }, { passive: true });
  // coding: while you type in the editor, the bars fade so the code gets the focus
  document.addEventListener('focusin', e => { if (e.target.matches?.('textarea.code,[data-pgcode]') && S.vis.focus !== 'off') R.setAttribute('data-zenlite', ''); });
  document.addEventListener('focusout', e => { if (e.target.matches?.('textarea.code,[data-pgcode]')) R.removeAttribute('data-zenlite'); });
  // drag and drop sounds (files, text, and our windows)
  document.addEventListener('dragstart', () => sound('drag'), true); document.addEventListener('drop', () => sound('drop'), true);
  document.addEventListener('change', e => { if (e.target.type === 'file' && e.target.files?.length) sound('drop'); }, true);
  document.addEventListener('shown.bs.modal', () => sound('open'), true); document.addEventListener('hidden.bs.modal', () => sound('close'), true);
  // toasts: success / error sounds
  const tb = $('#toast-body'); if (tb) new MutationObserver(() => { const t = tb.textContent || ''; if (!t) return; sound(/could not|couldn't|failed|slow down|blocked|wrong|error|not allowed|cannot|can't|not yet/i.test(t) ? 'error' : /saved|published|done|updated|copied|added|sent|joined|blocked|pinned|deleted|unblocked|posted|shared/i.test(t) ? 'success' : 'tap'); }).observe(tb, { childList: true, characterData: true, subtree: true });

  // ---------------------------------------------------------------- page hooks: mood, stagger, texture per section, bell sound
  const goOrig = window.go;
  if (typeof goOrig === 'function') window.go = function (v, a) { const pa = ambNow(); viewNow = v; R.dataset.view = v; if (S.tex.id === 'auto') apply(); else if (pa !== ambNow()) apply(); const r = goOrig.apply(this, arguments); setTimeout(measureChrome, 60); return r; };
  const app = $('#app');
  if (app) new MutationObserver(() => {
    if (!S.motion.stagger) return; let i = 0;
    $$('#app .cardx,#app .fpost,#app .ccard,#app .nitem').forEach(el => { if (!el.dataset.fxs) { el.dataset.fxs = 1; el.style.setProperty('--fxdl', Math.min(i, 12) * 45 + 'ms'); i++; } });
  }).observe(app, { childList: true, subtree: true });
  if (typeof window.setBell === 'function') { const sb = window.setBell; let prev = 0; window.setBell = function (n) { if (n > prev) sound('notify'); prev = n; return sb.apply(this, arguments); }; }
  if (typeof window.setUnread === 'function') { const su = window.setUnread; let prev = 0; window.setUnread = function (n) { if (n > prev) sound('message'); prev = n; return su.apply(this, arguments); }; }

  // ---------------------------------------------------------------- ambient canvas (stars, fireflies, code rain, bubbles, snow)
  let ctx = null, parts = [], raf = 0, lastT = 0, slow = 0, ambMode = 'none', W = 0, H = 0;
  const cssColor = () => { const p = document.createElement('i'); p.style.color = 'var(--fxacc)'; p.style.display = 'none'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
  function ambSize() { const z = zf(), d = Math.min(devicePixelRatio || 1, 2); W = Math.floor(innerWidth / z); H = Math.floor(innerHeight / z); amb.width = W * d; amb.height = H * d; ctx = amb.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); }
  function ambInit() {
    const n = Math.min(140, Math.floor(W * H / 9000)); parts = [];
    for (let i = 0; i < n; i++) parts.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + .6, s: Math.random() * .6 + .2, a: Math.random() * 6.28, c: Math.floor(Math.random() * 40) });
    if (ambMode === 'code') { parts = Array.from({ length: Math.floor(W / 18) }, (_, i) => ({ x: i * 18 + 4, y: Math.random() * H, s: Math.random() * 2.2 + 1.1 })); }
  }
  function ambTick(t) {
    raf = requestAnimationFrame(ambTick); if (t - lastT < 40) return; const dt = t - lastT; lastT = t;
    if (dt > 90) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 40) { S.vis.ambient = 'none'; save(); apply(); window.toast?.('Background effect paused to keep the app smooth'); return; }
    ctx.clearRect(0, 0, W, H); const col = cssColor(), paper = R.dataset.ui === 'peacock' || R.dataset.ui === 'light', ink = paper ? '#10201F' : '#fff';
    if (ambMode === 'stars') { parts.forEach(p => { p.a += .03 * p.s; ctx.globalAlpha = (.35 + .65 * Math.abs(Math.sin(p.a))) * (paper ? .6 : 1); ctx.fillStyle = paper ? col : ink; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); p.y += p.s * .15; if (p.y > H) p.y = 0; }); }
    else if (ambMode === 'fireflies') { parts.forEach(p => { p.a += .02; p.x += Math.cos(p.a) * p.s * 1.4; p.y += Math.sin(p.a * .8) * p.s * 1.4; if (p.x < 0) p.x = W; if (p.x > W) p.x = 0; if (p.y < 0) p.y = H; if (p.y > H) p.y = 0; ctx.globalAlpha = .25 + .6 * Math.abs(Math.sin(p.a * 1.7)); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.6, 0, 6.28); ctx.fill(); }); ctx.shadowBlur = 0; }
    else if (ambMode === 'bubbles') { parts.forEach(p => { p.y -= p.s * 1.1; p.x += Math.sin(p.a += .02) * .4; if (p.y < -12) { p.y = H + 12; p.x = Math.random() * W; } ctx.globalAlpha = .45; ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, 6.28); ctx.stroke(); ctx.globalAlpha = .18; ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(p.x - p.r, p.y - p.r, p.r, 0, 6.28); ctx.fill(); }); }
    else if (ambMode === 'snow') { parts.forEach(p => { p.y += p.s * 1.2; p.x += Math.sin(p.a += .015) * .5; if (p.y > H) { p.y = -4; p.x = Math.random() * W; } ctx.globalAlpha = paper ? .5 : .75; ctx.fillStyle = paper ? col : ink; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); }); }
    else if (ambMode === 'code') { ctx.font = '14px monospace'; const ch = '01{}<>/;=#.[]()'; parts.forEach(p => { ctx.globalAlpha = .55; ctx.fillStyle = col; ctx.fillText(ch[Math.floor(Math.random() * ch.length)], p.x, p.y); ctx.globalAlpha = .15; ctx.fillText(ch[Math.floor(Math.random() * ch.length)], p.x, p.y - 16); p.y += p.s * 6; if (p.y > H + 20) p.y = -10; }); }
    ctx.globalAlpha = 1;
  }
  function ambStart() {
    cancelAnimationFrame(raf); raf = 0; const m = ambNow();
    if (m === 'none' || EMBED || document.hidden) { ambMode = 'none'; ctx && ctx.clearRect(0, 0, W, H); return; }
    ambMode = m; ambSize(); ambInit(); slow = 0; raf = requestAnimationFrame(ambTick);
  }
  addEventListener('resize', () => { if (ambMode !== 'none') { ambSize(); ambInit(); } measureChrome(); });
  document.addEventListener('visibilitychange', () => document.hidden ? (cancelAnimationFrame(raf), raf = 0) : ambStart());

  // ---------------------------------------------------------------- sound switch (only control left: the ⋯ menu)
  window.fxSoundOn = () => !!S.sound.on;
  window.fxToggleSound = () => { S.sound.on = !S.sound.on; save(); if (S.sound.on) sound('success', true); return S.sound.on; };

  // ---------------------------------------------------------------- start
  viewNow = (typeof view !== 'undefined' && view) || 'discover'; R.dataset.view = viewNow;
  apply(); setTimeout(measureChrome, 400);
  new MutationObserver(() => apply()).observe(R, { attributes: true, attributeFilter: ['data-ui'] });
  new MutationObserver(measureChrome).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
