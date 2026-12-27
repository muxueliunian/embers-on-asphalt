// 把一连串调用压成指纹。分段记录，对不上时能指出是哪一段；给了 DUMP=段名 就把那一段逐条写出来
const crypto = require('crypto'), fs = require('fs');
const isView = v => ArrayBuffer.isView(v) || Object.prototype.toString.call(v) === '[object ArrayBuffer]';
const bytes = v => ArrayBuffer.isView(v) ? Buffer.from(v.buffer, v.byteOffset, v.byteLength) : Buffer.from(v);
const short = v => crypto.createHash('sha1').update(v).digest('hex').slice(0, 12);

/* 参数转成文字：数组和缓冲用指纹代替，带 _id 的对象（贴图、节点等）用编号 */
const text = v => {
  if (v === null || v === undefined || typeof v !== 'object') return typeof v === 'string' ? (v.length > 120 ? 's:' + short(v) : v) : String(v);
  if (isView(v)) return 'b' + v.byteLength + ':' + short(bytes(v));
  if (v._id !== undefined) return v._id;
  if (typeof v.length === 'number') return '[' + Array.from(v, text).join() + ']';
  return '{' + Object.keys(v).sort().map(k => k + ':' + text(v[k])).join() + '}';
};

class Recorder {
  constructor() { this.out = {}; this.open('start'); }
  open(name) {
    if (this.h) this.out[this.name] = this.h.digest('hex').slice(0, 16) + ' ' + this.n;
    this.name = name; this.n = 0; this.h = crypto.createHash('sha1'); this.dump = process.env.DUMP === name ? [] : null;
  }
  add(name, args) {
    let s = name; for (let i = 0; i < args.length; i++) s += ' ' + text(args[i]);
    this.h.update(s + '\n'); this.n++; if (this.dump) this.dump.push(s);
  }
  close() {
    const d = this.dump; this.open('end'); if (d) fs.writeFileSync(process.env.DUMP_TO, d.join('\n')); return this.out;
  }
  /* 换段时把正在记的那一段写出来 */
  next(name) { const d = this.dump; this.open(name); if (d) fs.writeFileSync(process.env.DUMP_TO, d.join('\n')); }
}
module.exports = { Recorder, text, short, bytes };
