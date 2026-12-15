// Tiny browser stand-in for node:events, so the real game engine runs in the preview page.
export class EventEmitter {
  constructor() { this._l = {}; }
  on(e, f) { (this._l[e] ||= []).push(f); return this; }
  emit(e, ...a) { (this._l[e] || []).forEach((f) => f(...a)); return true; }
  removeAllListeners() { this._l = {}; }
}
