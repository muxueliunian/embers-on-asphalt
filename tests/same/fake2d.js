// 假的 2D 画布和音频：同样只记录调用。画布内容用“画过什么”的指纹代替，贴图内容变了，后面的指纹就跟着变
const { text, short } = require('./hash');
let id = 0;
exports.context = (rec, el, w) => {
  let sum = ''; const st = { font: '10px x' }, grad = () => { const g = { _id: 'gr' + ++id, addColorStop: (...a) => mark('stop', [g, ...a]) }; return g; };
  const mark = (k, a) => { const s = k + ' ' + a.map(text).join(' '); sum = short(sum + s); if (el.watch) rec.add('2d.' + k, a); };
  const own = {
    canvas: el, measureText: s => ({ width: String(s).length * (parseFloat(/([\d.]+)px/.exec(st.font)[1]) || 10) * .5 }),
    createLinearGradient: (...a) => { const g = grad(); mark('linear', [g, ...a]); return g; }, createRadialGradient: (...a) => { const g = grad(); mark('radial', [g, ...a]); return g; },
    createPattern: () => grad(), createImageData: (a, b) => ({ width: a, height: b, data: new w.Uint8ClampedArray(a * b * 4) }),
    getImageData: (x, y, a, b) => {
      const d = new w.Uint8ClampedArray(a * b * 4), s = short(sum + a + ',' + b); let v = parseInt(s.slice(0, 8), 16) | 1;
      for (let i = 0, n = Math.min(d.length, 32768); i < n; i++) { v = Math.imul(v, 48271) + 11 | 0; d[i] = v >>> 16; } return { width: a, height: b, data: d };
    }
  };
  Object.defineProperty(el, '_id', { get: () => 'cv' + el.width + 'x' + el.height + ':' + sum, configurable: true });
  return new Proxy(own, { get: (t, k) => k in t ? t[k] : k in st ? st[k] : (...a) => { mark(String(k), a); }, set: (t, k, v) => { st[k] = v; mark('=' + String(k), [v]); return true; } });
};
exports.audio = (rec, w) => {
  const obj = (kind, more) => {
    const o = { _id: kind + ++id }, P = {};
    return new Proxy(Object.assign(o, more), {
      get: (t, k) => {
        if (k in t || typeof k === 'symbol') return t[k];
        if (/^(gain|frequency|Q|playbackRate|pan|detune|threshold|ratio|attack|release|knee|delayTime|parameters|port)$/.test(k)) return P[k] || (P[k] = obj(o._id + '.' + k));
        return (...a) => { rec.add(o._id + '.' + k, a); };
      },
      set: (t, k, v) => { t[k] = v; rec.add(o._id + '=' + String(k), [v]); return true; }
    });
  };
  const ctx = { sampleRate: 32000, state: 'running', destination: obj('dest'), resume: () => Promise.resolve(), suspend: () => Promise.resolve(), get currentTime() { return w.performance.now() / 1000; } };
  for (const k of ['Gain', 'BiquadFilter', 'Oscillator', 'BufferSource', 'StereoPanner', 'DynamicsCompressor', 'WaveShaper', 'Delay', 'Convolver', 'Analyser', 'ChannelMerger', 'ChannelSplitter']) ctx['create' + k] = () => { const o = obj(k); rec.add('create' + k, [o]); return o; };
  ctx.createBuffer = (c, n, r) => { const D = Array.from({ length: c }, () => new w.Float32Array(n)); return { duration: n / r, length: n, numberOfChannels: c, sampleRate: r, getChannelData: i => D[i], get _id() { return 'buf:' + D.map(text); } }; };
  ctx.audioWorklet = { addModule: () => Promise.resolve() }; w.AudioContext = function () { return ctx; }; w.AudioWorkletNode = function (c, n, o) { rec.add('worklet ' + n, [o]); return obj('Worklet'); };
  w.Blob = class { constructor(p) { rec.add('blob', [p.join('')]); } }; w.URL = { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} };
};
