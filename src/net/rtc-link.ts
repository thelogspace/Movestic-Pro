import { buildSdp, packDesc, parseSdp, unpackDesc, type DescType } from './rtc-sdp';

/**
 * İki cihaz arasında doğrudan WebRTC bağlantısı (tarayıcının kendi RTCPeerConnection'ı; sunucu, STUN ya da
 * TURN yok: yalnız aynı yerel ağ). Kuruluş:
 * 1. Ev sahibi (görüntüyü alan, ör. dizüstü) teklif üretir → kısa kod (bağlantı / QR).
 * 2. Konuk (ör. telefon) kodu açar, cevap üretir → kısa kod (QR / kopyala).
 * 3. Ev sahibi cevabı okur → veri kanalı açılır.
 * 4. Görüntü izleri veri kanalı üzerinden yeniden anlaşmayla eklenir ("perfect negotiation"; ev sahibi kibar).
 */
export type LinkState = 'idle' | 'waiting' | 'connecting' | 'open' | 'closed' | 'failed';

interface Msg {
  t: 'sdp' | 'ice' | 'hello' | 'bye';
  d?: RTCSessionDescriptionInit;
  c?: RTCIceCandidateInit | null;
  name?: string;
}

export const rtcSupported = (): boolean => typeof RTCPeerConnection !== 'undefined';

const GATHER_MS = 2500;

/** ICE toplama bitene (ya da süre dolana) kadar bekler. */
function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      clearTimeout(tm);
      res();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
    const tm = setTimeout(done, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

export class Link {
  pc: RTCPeerConnection;
  dc: RTCDataChannel;
  state: LinkState = 'idle';
  sid = 0;
  /** karşı cihazın adı (hello) */
  peer = '';
  /** karşıdan gelen görüntü */
  stream: MediaStream | null = null;
  onState: (s: LinkState) => void = () => {};
  onStream: (s: MediaStream | null) => void = () => {};
  private polite: boolean;
  private makingOffer = false;
  private negotiating = false;

  constructor(readonly role: 'host' | 'guest') {
    this.polite = role === 'host';
    this.pc = new RTCPeerConnection({ iceServers: [] });
    if (import.meta.env.MODE === 'e2e') ((globalThis as unknown as { __links?: Link[] }).__links ??= []).push(this);
    // anlaşmalı kanal: iki taraf da aynı kimlikle kurar, açılış iletisi gerekmez
    this.dc = this.pc.createDataChannel('ilmek', { negotiated: true, id: 0 });
    this.dc.onopen = () => {
      this.set('open');
      this.send({ t: 'hello', name: deviceName() });
      this.pc.onnegotiationneeded = () => void this.renegotiate();
      this.pc.onicecandidate = (e) => this.send({ t: 'ice', c: e.candidate?.toJSON() ?? null });
      if (this.negotiating) void this.renegotiate();
    };
    this.dc.onclose = () => this.set('closed');
    this.dc.onmessage = (e) => void this.onMsg(e.data);
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === 'failed') this.set('failed');
      else if (s === 'closed' || s === 'disconnected') {
        if (this.state === 'open') this.set('closed');
      }
    };
    this.pc.ontrack = (e) => {
      const st = e.streams[0] ?? new MediaStream([e.track]);
      this.stream = st;
      this.onStream(st);
      e.track.addEventListener('ended', () => {
        if (this.stream === st) {
          this.stream = null;
          this.onStream(null);
        }
      });
    };
  }

  private set(s: LinkState): void {
    if (this.state === s) return;
    this.state = s;
    this.onState(s);
  }

  private send(m: Msg): void {
    if (this.dc.readyState === 'open') this.dc.send(JSON.stringify(m));
  }

  /** Ev sahibi: teklif kodu. */
  async offer(): Promise<string> {
    this.sid = (Math.random() * 0xffffffff) >>> 0;
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await gathered(this.pc);
    this.set('waiting');
    return this.pack('offer');
  }

  /** Konuk: teklif kodundan cevap kodu. */
  async answer(code: string): Promise<string> {
    const d = unpackDesc(code);
    if (!d || d.type !== 'offer') throw new Error('bad-code');
    this.sid = d.sid;
    await this.pc.setRemoteDescription({ type: 'offer', sdp: buildSdp(d) });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await gathered(this.pc);
    this.set('connecting');
    return this.pack('answer');
  }

  /** Ev sahibi: cevap kodunu uygular. Kod bu teklife ait değilse false. */
  async accept(code: string): Promise<boolean> {
    const d = unpackDesc(code);
    if (!d || d.type !== 'answer' || d.sid !== this.sid) return false;
    if (this.pc.signalingState !== 'have-local-offer') return false;
    await this.pc.setRemoteDescription({ type: 'answer', sdp: buildSdp(d) });
    this.set('connecting');
    return true;
  }

  private pack(type: DescType): string {
    const d = parseSdp(this.pc.localDescription?.sdp ?? '', type, this.sid);
    if (!d) throw new Error('sdp');
    return packDesc(d);
  }

  /** Görüntü gönder (konuk). Önceki izler değiştirilir. */
  sendStream(st: MediaStream | null): void {
    const senders = this.pc.getSenders();
    const tracks = st?.getVideoTracks() ?? [];
    for (const s of senders) if (s.track && !tracks.includes(s.track)) this.pc.removeTrack(s);
    for (const tr of tracks) if (!senders.some((s) => s.track === tr)) this.pc.addTrack(tr, st as MediaStream);
    this.negotiating = true;
    if (this.dc.readyState === 'open') void this.renegotiate();
  }

  private async renegotiate(): Promise<void> {
    if (this.dc.readyState !== 'open') return;
    try {
      this.makingOffer = true;
      await this.pc.setLocalDescription();
      if (this.pc.localDescription) this.send({ t: 'sdp', d: this.pc.localDescription.toJSON() });
    } catch {
      /* çakışma: karşı tarafın teklifi işlenecek */
    } finally {
      this.makingOffer = false;
    }
  }

  private async onMsg(raw: unknown): Promise<void> {
    if (typeof raw !== 'string' || raw.length > 200000) return;
    let m: Msg;
    try {
      m = JSON.parse(raw) as Msg;
    } catch {
      return;
    }
    if (m.t === 'hello') {
      this.peer = String(m.name ?? '').slice(0, 60);
      this.onState(this.state);
    } else if (m.t === 'bye') this.close(false);
    else if (m.t === 'ice') {
      try {
        if (m.c) await this.pc.addIceCandidate(m.c);
      } catch {
        /* eski aday */
      }
    } else if (m.t === 'sdp' && m.d) {
      const collide = m.d.type === 'offer' && (this.makingOffer || this.pc.signalingState !== 'stable');
      if (collide && !this.polite) return;
      try {
        await this.pc.setRemoteDescription(m.d);
        if (m.d.type === 'offer') {
          await this.pc.setLocalDescription();
          if (this.pc.localDescription) this.send({ t: 'sdp', d: this.pc.localDescription.toJSON() });
        }
      } catch {
        /* yok say */
      }
    }
  }

  close(tell = true): void {
    if (tell) this.send({ t: 'bye' });
    try {
      this.dc.close();
      this.pc.close();
    } catch {
      /* zaten kapalı */
    }
    if (this.stream) {
      this.stream = null;
      this.onStream(null);
    }
    this.set('closed');
  }
}

/** Karşı tarafta görünecek kısa cihaz adı (tarayıcının kendi bilgisinden, kişisel bilgi içermez). */
export function deviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android' : 'Android tablet';
  if (/Mac OS X/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Linux/.test(ua)) return 'Linux';
  return 'ilmek';
}
