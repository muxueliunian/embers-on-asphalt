/* 帧率调节：看最近半秒的平均帧时间，不够就降分辨率，降了没用（瓶颈在处理器）就改省后视镜、阴影和远处细节。只管决定，不碰画面。 */
"use strict";
(() => {
  /* k 分辨率倍率，eco 省电级别 0..2。limit 是能接受的平均帧时间（秒） */
  class Pace {
    constructor(o) {
      this.limit = o.limit;
      this.min = o.min || 0.62;
      this.k = G.clamp(o.k || 1, this.min, 1);
      this.eco = o.eco || 0;
      this.buf = [];
      this.sum = 0;
      this.skip = 0.4;
      this.ok = 0;
      this.wait = 12;
      this.was = null;
      this.probe = null;
      this.stuck = false;
    }
    /* 每帧调用。返回 true 表示 k 或 eco 变了，要重新布置画面；stuck 表示已经省到底还不够 */
    push(dt) {
      if (dt > 0.25) {
        this.clear(0.4);
        return false;
      }
      if (this.skip > 0) {
        this.skip -= dt;
        return false;
      }
      this.buf.push(dt);
      this.sum += dt;
      if (this.sum < 0.6 || this.buf.length < 12) return false;
      // 去掉最慢的一成：偶尔一次卡顿不算画面跟不上
      const a = this.buf.sort((p, q) => p - q),
        n = Math.ceil(a.length * 0.9);
      let m = 0;
      for (let i = 0; i < n; i++) m += a[i];
      m /= n;
      const T = this.sum;
      this.buf = [];
      this.sum = 0;
      if (m > this.limit) return this.down(m);
      this.was = null;
      this.stuck = this.cpu = false;
      if (this.probe) {
        this.ok += T;
        if (this.ok > 4) {
          this.probe = null;
          this.wait = 12;
        }
        return false;
      }
      this.ok += T;
      if (this.ok < this.wait || (this.k >= 1 && !this.eco)) return false;
      this.probe = { k: this.k, eco: this.eco };
      if (this.k < 1) this.k = Math.min(1, this.k * 1.1);
      else this.eco--;
      return this.clear(0.4);
    }
    down(m) {
      // 刚试着升上去就不够：退回原来的样子，下次隔更久再试
      if (this.probe) {
        this.k = this.probe.k;
        this.eco = this.probe.eco;
        this.probe = null;
        this.wait = Math.min(240, this.wait * 2.5);
        return this.clear(0.4);
      }
      // 上次降了分辨率，帧时间几乎没变：瓶颈不在像素，把清晰度还回去，改省绘制次数
      const w = this.was;
      this.was = null;
      if (w && m > w.m * 0.94) {
        this.k = w.k;
        if (this.eco < 2) this.eco++;
        else this.cpu = true;
        return this.clear(0.4);
      }
      if (this.cpu) {
        this.stuck = true;
        this.ok = 0;
        return false;
      }
      if ((this.k <= 0.8 && this.eco < 1) || (this.k <= this.min && this.eco < 2)) {
        this.eco++;
        return this.clear(0.4);
      }
      if (this.k <= this.min) {
        this.stuck = true;
        this.ok = 0;
        return false;
      }
      this.was = { k: this.k, m };
      this.k = Math.max(this.min, this.k * G.clamp(Math.sqrt(this.limit / m) * 0.98, 0.8, 0.94));
      return this.clear(0.4);
    }
    clear(t) {
      this.buf = [];
      this.sum = 0;
      this.skip = t;
      this.ok = 0;
      return true;
    }
  }
  G.Pace = Pace;
})();
