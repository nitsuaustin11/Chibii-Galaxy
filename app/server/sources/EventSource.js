// Swappable event source. Anything that can produce TikTok LIVE interactions implements this:
// today TikTokConnectorSource (tiktok-live-connector) and the control panel's simulator;
// later e.g. an Euler Stream hosted WebSocket for the separate overlay product.
//
// A source emits:
//   'event'  -> a normalized event (below)
//   'status' -> { state: 'idle'|'connecting'|'connected'|'offline'|'error', message }
//
// Normalized event shape (the only thing the game engine sees):
// {
//   type: 'like' | 'comment' | 'share' | 'follow' | 'gift' | 'join',
//   user: { id: string, handle: string, nickname: string, avatar: string },
//   count?: number,      // likes in this event (TikTok sends 1-15 per event)
//   text?: string,       // comment text
//   diamonds?: number,   // total diamonds for a finished gift (cost x repeat count)
//   giftName?: string,
//   ts: number,          // ms
//   source: string,
// }
import { EventEmitter } from 'node:events';

export class EventSource extends EventEmitter {
  get name() { return 'base'; }
  /** @param {{ streamer: string }} _opts */
  async start(_opts) { throw new Error('not implemented'); }
  async stop() {}
  status(state, message = '') { this.emit('status', { state, message, source: this.name }); }
}
