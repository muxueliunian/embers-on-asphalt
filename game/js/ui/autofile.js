/* 自动更新的存档文件：用户选好一个本地文件后，进度一变就写进去。只有电脑上的 Chrome、Edge 这类浏览器支持。
   文件可能放在网盘里、被别的设备改过，所以每次写之前先看一眼，不是自己上次写的就停下来问，不盖掉。 */
"use strict";
(() => {
  /* 存文件句柄的小库。句柄只能放 IndexedDB，不能放 localStorage */
  const openKv = () => {
    const run = (mode, f) =>
      new Promise((ok, no) => {
        const q = indexedDB.open("lastkm.file.v1", 1);
        q.onupgradeneeded = () => q.result.createObjectStore("kv");
        q.onerror = () => no(q.error);
        q.onsuccess = () => {
          const t = q.result.transaction("kv", mode),
            r = f(t.objectStore("kv"));
          t.oncomplete = () => {
            q.result.close();
            ok(r.result);
          };
          t.onerror = t.onabort = () => no(t.error);
        };
      });
    return {
      get: () => run("readonly", s => s.get("file")),
      set: v => run("readwrite", s => s.put(v, "file")),
      del: () => run("readwrite", s => s.delete("file")),
    };
  };

  /* state：none 没设置，ask 要用户再允许一次，on 正常，clash 文件里有别的进度，lost 找不到文件，fail 写不进去 */
  class AutoFile {
    constructor(S, kv, changed) {
      this.S = S;
      this.kv = kv;
      this.changed = changed || (() => {});
      this.state = "none";
      this.handle = null;
      this.other = null; // clash 时文件里的内容，G.Save.read 的结果
      this.at = 0; // 上次写成的时刻
      this.job = Promise.resolve();
    }
    static ok() {
      return typeof showSaveFilePicker === "function" && typeof showOpenFilePicker === "function" && !!globalThis.indexedDB;
    }
    get name() {
      return this.handle ? this.handle.name : "";
    }
    to(state) {
      this.state = state;
      this.changed();
    }
    async init() {
      let r = null;
      try {
        r = await this.kv.get();
      } catch (e) {}
      if (!r || !r.handle) return;
      this.handle = r.handle;
      let p = "prompt";
      try {
        p = await this.handle.queryPermission({ mode: "readwrite" });
      } catch (e) {}
      this.to(p === "granted" ? "on" : "ask");
      if (this.state === "on") await this.write();
    }
    /* 要在点击里调用，浏览器会弹出自己的询问 */
    async allow() {
      if ((await this.handle.requestPermission({ mode: "readwrite" })) !== "granted") return false;
      this.to("on");
      await this.write();
      return true;
    }
    /* 用上一个文件。mine 是文件里现有内容的记号，说明用户已经同意从它接着写 */
    async use(handle, mine) {
      if (handle.requestPermission && (await handle.requestPermission({ mode: "readwrite" })) !== "granted") return false;
      await this.kv.set({ handle, stamps: mine == null ? [] : [mine] });
      this.handle = handle;
      this.other = null;
      this.to("on");
      await this.write(mine == null);
      return true;
    }
    async stop() {
      try {
        await this.kv.del();
      } catch (e) {}
      this.handle = this.other = null;
      this.to("none");
    }
    /* 排队写，不会两次同时写一个文件。force：用户选了“用现在的进度盖掉” */
    write(force) {
      return (this.job = this.job.then(() => this.put(force)).catch(() => this.to("fail")));
    }
    async put(force) {
      if (!this.handle || !(this.state === "on" || this.state === "fail" || (force && this.state === "clash"))) return;
      // 记号每次都从库里读：另一个标签页可能刚写过同一个文件
      const rec = (await this.kv.get()) || { handle: this.handle, stamps: [] };
      let text;
      try {
        text = await (await this.handle.getFile()).text();
      } catch (e) {
        return this.to(e.name === "NotFoundError" ? "lost" : e.name === "NotAllowedError" ? "ask" : "fail");
      }
      const now = JSON.stringify(G.Save.progress(this.S)),
        r = text.trim() ? G.Save.read(text) : null,
        same = r && r.data && JSON.stringify(r.data) === JSON.stringify(G.Save.read(G.Save.pack(this.S, 0, "")).data);
      if (same) {
        await this.kv.set({ handle: this.handle, stamps: [r.stamp] });
        this.at = r.savedAt || this.at;
        this.other = null;
        return this.to("on");
      }
      if (!force && r && !rec.stamps.includes(r.stamp)) {
        this.other = r;
        return this.to("clash");
      }
      const at = Date.now(),
        stamp = at.toString(36) + Math.random().toString(36).slice(2, 10);
      // 先记下新旧两个记号：写到一半关掉页面，下次两种结果都认得
      await this.kv.set({ handle: this.handle, stamps: [stamp, ...(r && r.stamp ? [r.stamp] : [])] });
      const w = await this.handle.createWritable(); // 写的是临时文件，close 时才整份换上去
      await w.write(G.Save.pack(JSON.parse(now), at, stamp));
      await w.close();
      this.at = at;
      this.other = null;
      this.to("on");
    }
  }
  G.AutoFile = AutoFile;
  G.AutoFile.openKv = openKv;
})();
