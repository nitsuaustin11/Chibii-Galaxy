import fs from 'node:fs/promises';
import path from 'node:path';
import { Store, safeId } from './Store.js';

/** Saves everything to app/data/<streamer>.json. Good for testing without Firebase. */
export class LocalJsonStore extends Store {
  constructor(dir) {
    super();
    this.dir = dir;
    this.cache = new Map(); // streamer -> { meta, viewers: {} }
  }

  get label() { return `local file (${path.relative(process.cwd(), this.dir) || '.'})`; }

  file(streamer) { return path.join(this.dir, `${safeId(streamer)}.json`); }

  async db(streamer) {
    const key = safeId(streamer);
    if (!this.cache.has(key)) {
      let data = { meta: null, viewers: {} };
      try { data = JSON.parse(await fs.readFile(this.file(streamer), 'utf8')); } catch { /* new file */ }
      this.cache.set(key, data);
    }
    return this.cache.get(key);
  }

  async loadStreamer(streamer) { return (await this.db(streamer)).meta; }
  async loadViewer(streamer, id) { return structuredClone((await this.db(streamer)).viewers[id] || null); }

  async topViewers(streamer, n) {
    const v = Object.values((await this.db(streamer)).viewers);
    return structuredClone(v.sort((a, b) => b.lifetimeSprites - a.lifetimeSprites).slice(0, n));
  }

  async save(streamer, profiles, meta) {
    const db = await this.db(streamer);
    for (const p of profiles) db.viewers[p.id] = structuredClone(p);
    if (meta) db.meta = { ...(db.meta || {}), ...meta };
    await fs.mkdir(this.dir, { recursive: true });
    const tmp = this.file(streamer) + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(db));
    await fs.rename(tmp, this.file(streamer));
  }

  async wipe(streamer) {
    this.cache.delete(safeId(streamer));
    await fs.rm(this.file(streamer), { force: true });
  }
}
