// 假的 WebGL 2：不画任何东西，只把每条指令记下来。three.js 和游戏的着色器都照常走一遍。
// 送给显卡的指令、数据和着色器源码完全一样，画面就一样
const CONST = { BACK: 1029, INT: 5124, RENDERER: 7937 };
const PARAM = {
  7938: 'WebGL 2.0', 35724: 'WebGL GLSL ES 3.00', 7937: 'fake', 7936: 'fake', 34930: 16, 35660: 16, 35661: 32, 3379: 16384, 34076: 16384,
  34921: 16, 36347: 1024, 36348: 30, 36349: 1024, 36183: 4, 34852: 8, 36063: 8, 35375: 72, 35376: 65536, 35071: 2048, 32883: 2048
};
const EXT = {
  EXT_color_buffer_float: {}, EXT_color_buffer_half_float: {}, OES_texture_float_linear: {},
  EXT_texture_filter_anisotropic: { TEXTURE_MAX_ANISOTROPY_EXT: 34046, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 34047 },
  WEBGL_debug_renderer_info: { UNMASKED_RENDERER_WEBGL: 37446, UNMASKED_VENDOR_WEBGL: 37445 }
};
const TYPE = {
  float: 5126, vec2: 35664, vec3: 35665, vec4: 35666, int: 5124, ivec2: 35667, ivec3: 35668, ivec4: 35669, bool: 35670, mat2: 35674, mat3: 35675,
  mat4: 35676, sampler2D: 35678, sampler3D: 35679, samplerCube: 35680, sampler2DShadow: 35682, sampler2DArray: 36289, uint: 5125
};

/* 只处理条件编译和常量，够找出每个着色器声明了哪些 uniform 和 attribute */
function preprocess(src) {
  const D = {}, out = [], st = [];
  const val = e => {
    e = e.replace(/\/\/.*$/, '').replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, k) => k in D ? 1 : 0);
    for (let i = 0; i < 4; i++) e = e.replace(/\b[A-Za-z_]\w*\b/g, k => k in D ? D[k] || 0 : 0);
    if (!/^[\d\s.()<>=!&|+*/-]*$/.test(e)) throw new Error('看不懂的条件：' + e);
    return !!Function('return (' + e + ')')();
  };
  const on = () => st.every(s => s.on);
  for (const l of src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')) {
    const m = /^\s*#\s*(\w+)\s*(.*)$/.exec(l); if (!m) { if (on()) out.push(l.replace(/\/\/.*$/, '')); continue; }
    const [, k, a] = m;
    if (k === 'if' || k === 'ifdef' || k === 'ifndef') {
      const live = on(), v = live && (k === 'if' ? val(a) : (a.trim().split(/\s/)[0] in D) === (k === 'ifdef')); st.push({ on: v, done: v || !live });
    } else if (k === 'elif' || k === 'else') {
      const s = st[st.length - 1]; if (s.done) s.on = false; else { s.on = true; if (k === 'elif') s.on = val(a); s.done = s.on; }
    } else if (k === 'endif') st.pop();
    else if (on() && k === 'define') { const q = /^(\w+)(\([^)]*\))?\s*(.*)$/.exec(a); D[q[1]] = q[2] ? '' : q[3].trim(); }
    else if (on() && k === 'undef') delete D[a.trim()];
  }
  return { code: out.join('\n'), D };
}
function declared(src) {
  const { code, D } = preprocess(src), S = {}, U = [], A = [];
  for (const m of code.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)) {
    S[m[1]] = [...m[2].matchAll(/(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+(\w+)\s*(?:\[\s*(\w+)\s*\])?\s*;/g)].map(q => [q[1], q[2], q[3]]);
  }
  const num = n => n === undefined ? 0 : /^\d+$/.test(n) ? +n : +D[n];
  const push = (t, n, c) => {
    if (S[t]) { for (let i = 0; i < (c || 1); i++) for (const [t2, n2, c2] of S[t]) push(t2, n + (c ? '[' + i + ']' : '') + '.' + n2, num(c2)); return; }
    U.push({ name: c ? n + '[0]' : n, size: c || 1, type: TYPE[t] });
  };
  for (const m of code.matchAll(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g)) for (const v of m[2].split(',')) {
    const q = /(\w+)\s*(?:\[\s*(\w+)\s*\])?/.exec(v); push(m[1], q[1], num(q[2]));
  }
  for (const m of code.matchAll(/(?:^|[;\n])\s*(?:attribute|in)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g)) for (const v of m[2].split(',')) A.push({ name: v.trim(), size: 1, type: TYPE[m[1]] });
  return { U, A };
}

class WebGL2 {}
module.exports = (rec, gpu, w, h) => {
  let id = 0; const own = {
    canvas: null, drawingBufferWidth: w, drawingBufferHeight: h, getContextAttributes: () => ({ alpha: false, depth: false, stencil: false, antialias: false }),
    getExtension: n => EXT[n] || null, getSupportedExtensions: () => Object.keys(EXT), isContextLost: () => false, getError: () => 0,
    getParameter: p => p === 37446 || p === 7937 ? gpu : p === 34047 ? 16 : p === 3088 || p === 2978 ? new Int32Array([0, 0, w, h]) : p in PARAM ? PARAM[p] : 0,
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), checkFramebufferStatus: () => 36053,
    getShaderInfoLog: () => '', getProgramInfoLog: () => '', getShaderParameter: () => true,
    shaderSource: (s, src) => { s.src = src; }, attachShader: (p, s) => { p.src.push(s.src); },
    linkProgram: p => {
      const U = new Map(), [v, f] = p.src.map(declared); for (const u of [...v.U, ...f.U]) U.set(u.name, u); p.U = [...U.values()]; p.A = v.A; let n = 0;
      p.loc = {}; for (const a of p.A) { p.loc[a.name] = n; n += a.type === TYPE.mat4 ? 4 : a.type === TYPE.mat3 ? 3 : 1; } p.uni = {};
    },
    getProgramParameter: (p, k) => k === 35718 ? p.U.length : k === 35721 ? p.A.length : true, getActiveUniform: (p, i) => p.U[i], getActiveAttrib: (p, i) => p.A[i],
    getAttribLocation: (p, n) => n in p.loc ? p.loc[n] : -1, getUniformLocation: (p, n) => p.uni[n] || (p.uni[n] = { _id: p._id + '.' + n }),
    getUniformBlockIndex: () => 0, readPixels: () => {}, fenceSync: () => ({ _id: 'sync' }), clientWaitSync: () => 37146
  };
  const make = {}; const quiet = /^(get|is|check)/;
  return new Proxy(own, {
    getPrototypeOf: () => WebGL2.prototype,
    get(t, k) {
      if (typeof k === 'symbol') return undefined; if (k in CONST) return CONST[k]; if (/^[A-Z][A-Z0-9_]+$/.test(k)) throw new Error('假 WebGL 里缺常量 ' + k);
      if (k in t && typeof t[k] !== 'function') return t[k]; if (make[k]) return make[k]; const f = t[k];
      return make[k] = (...a) => {
        let r; if (/^create/.test(k)) r = { _id: k.slice(6, 8) + ++id, src: [] }; else if (f) r = f(...a); if (!quiet.test(k)) rec.add(k, a); return r;
      };
    },
    set(t, k, v) { t[k] = v; return true; }
  });
};
module.exports.WebGL2 = WebGL2;
