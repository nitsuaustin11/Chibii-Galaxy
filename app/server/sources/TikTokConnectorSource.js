import { EventSource } from './EventSource.js';

const firstUrl = (img) => {
  if (!img) return '';
  if (typeof img === 'string') return img;
  for (const k of ['url', 'urlList', 'urls', 'mUrls']) {
    const v = img[k];
    if (Array.isArray(v) && v.length) return v[0];
    if (typeof v === 'string') return v;
  }
  return '';
};

/**
 * True if TikTok says this viewer already follows the streamer. TikTok attaches this to most
 * events (likes, chat, gifts, joins), not only to the moment someone follows.
 */
export function followsStreamer(data = {}) {
  const ids = [data.userIdentity, data.user?.userIdentity].filter(Boolean);
  if (ids.some((i) => i.isFollowerOfAnchor || i.isMutualFollowingWithAnchor)) return true;
  // followStatus / followRole: 0 = not following, 1 = follower, 2 = friends (mutual)
  const status = data.user?.followInfo?.followStatus ?? data.followRole ?? data.followInfo?.followStatus;
  return Number(status) >= 1;
}

/** Map a library user (field names vary between library versions) to our user shape. */
export function normalizeUser(u = {}, fallback = {}) {
  const handle = u.uniqueId || u.displayId || fallback.uniqueId || '';
  const id = String(u.userId || u.id || fallback.userId || handle || '');
  return {
    id,
    handle,
    nickname: u.nickname || fallback.nickname || handle,
    avatar: firstUrl(u.profilePicture) || firstUrl(u.avatarThumb) || fallback.profilePictureUrl || '',
  };
}

/**
 * Reads a TikTok LIVE via the unofficial tiktok-live-connector library (signing by Euler Stream).
 * It can break when TikTok changes things; that's why it sits behind the EventSource interface.
 */
export class TikTokConnectorSource extends EventSource {
  constructor({ apiKey } = {}) {
    super();
    this.apiKey = apiKey || undefined;
    this.conn = null;
  }

  get name() { return 'tiktok-live-connector'; }

  async start({ streamer }) {
    await this.stop();
    const lib = await import('tiktok-live-connector');
    const { TikTokLiveConnection, WebcastEvent, ControlEvent } = lib;
    const conn = new TikTokLiveConnection(streamer, {
      apiKey: this.apiKey,
      processInitialData: false,
      enableExtendedGiftInfo: true,
    });
    this.conn = conn;
    const emit = (type, data, extra) => {
      const user = normalizeUser(data.user, data);
      if (!user.id) return;
      if (followsStreamer(data)) user.following = true;
      this.emit('event', { type, user, ts: Date.now(), source: this.name, ...extra });
    };

    conn.on(WebcastEvent.LIKE, (d) => emit('like', d, { count: d.likeCount || 1 }));
    conn.on(WebcastEvent.CHAT, (d) => emit('comment', d, { text: d.comment ?? d.content ?? '' }));
    conn.on(WebcastEvent.SHARE, (d) => emit('share', d));
    conn.on(WebcastEvent.FOLLOW, (d) => emit('follow', d));
    conn.on(WebcastEvent.MEMBER, (d) => emit('join', d));
    conn.on(WebcastEvent.GIFT, (d) => {
      const gift = d.gift || d.giftDetails || d.extendedGiftInfo || {};
      const type = gift.type ?? gift.giftType ?? d.giftType;
      const streakable = type === 1;
      // streakable gifts fire repeatedly while the streak runs; count once, when it ends
      if (streakable && !d.repeatEnd) return;
      const each = gift.diamondCount ?? gift.diamond_count ?? d.diamondCount ?? 0;
      const count = Math.max(1, d.repeatCount || 1);
      emit('gift', d, { diamonds: each * count, giftName: gift.name || gift.giftName || d.giftName || 'gift' });
    });

    conn.on(ControlEvent.DISCONNECTED, () => this.status('offline', 'Disconnected from the LIVE'));
    conn.on(WebcastEvent.STREAM_END, () => this.status('offline', 'The LIVE ended'));
    conn.on(ControlEvent.ERROR, (e) => this.status('error', e?.info || e?.message || String(e)));

    this.status('connecting', `Connecting to @${streamer}...`);
    try {
      const state = await conn.connect();
      this.status('connected', `Connected to @${streamer} (room ${state.roomId})`);
    } catch (e) {
      this.conn = null;
      const msg = e?.constructor?.name === 'UserOfflineError' ? `@${streamer} isn't live right now` : e?.message || String(e);
      this.status('error', msg);
      throw new Error(msg);
    }
  }

  async stop() {
    if (!this.conn) {
      this.status('idle', 'Not connected');
      return;
    }
    const c = this.conn;
    this.conn = null;
    c.removeAllListeners?.();
    try { await c.disconnect(); } catch { /* already closed */ }
    this.status('idle', 'Disconnected');
  }
}
