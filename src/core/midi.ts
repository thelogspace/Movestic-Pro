/**
 * MIDI giriş ve çıkışı: tarayıcının kendi Web MIDI API'si (Chrome, Edge, Firefox; Safari desteklemez).
 * Bütün bağlı aygıtlar dinlenir; son değerler anahtar → 0..1 tablosunda tutulur. Gelen MIDI saati
 * (24 vuruş / dörtlük) tempo ve vuruş sayısına çevrilir; çıkışa CC, nota ve saat gönderilir.
 */
export interface MidiMsg {
  /** 0 kontrol (CC), 1 nota */
  kind: 0 | 1;
  /** 1..16 */
  ch: number;
  num: number;
  /** 0..1 */
  val: number;
}

/** Ham MIDI baytlarını çözer (CC, nota aç/kapa). Saf fonksiyon. */
export function parseMidi(d: ArrayLike<number>): MidiMsg | null {
  const st = d[0] ?? 0;
  const type = st & 0xf0;
  const ch = (st & 0x0f) + 1;
  const a = d[1] ?? 0;
  const b = d[2] ?? 0;
  if (type === 0xb0) return { kind: 0, ch, num: a, val: b / 127 };
  if (type === 0x90) return { kind: 1, ch, num: a, val: b / 127 };
  if (type === 0x80) return { kind: 1, ch, num: a, val: 0 };
  return null;
}

export const midiKey = (kind: number, ch: number, num: number): string => `${kind}:${ch}:${num}`;

const vals = new Map<string, number>();
let access: MIDIAccess | null = null;
let pending: Promise<boolean> | null = null;
let learner: ((m: MidiMsg) => void) | null = null;

export const midiSupported = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';

export const midiReady = (): boolean => !!access;
export const midiInputs = (): number => (access ? access.inputs.size : 0);

/* ---------- MIDI saati (giriş) ---------- */
export const CLOCK_PPQ = 24;
/** Saat vuruşu aralıklarından (ms) tempo; çok az veri ya da saçma aralıkta null. Saf fonksiyon. */
export function clockBpm(gapsMs: readonly number[]): number | null {
  const g = gapsMs.filter((x) => x > 2 && x < 200);
  if (g.length < 6) return null;
  const avg = g.reduce((a, b) => a + b, 0) / g.length;
  return Math.round((60000 / (avg * CLOCK_PPQ)) * 10) / 10;
}
const clock = { ticks: 0, last: 0, gaps: [] as number[], stopped: false };
/** Saat mesajları: başla sayacı sıfırlar, dur sayacı dondurur; başla gelmeden akan saat de sayılır. */
function onClock(st: number, ts: number): void {
  if (st === 0xfa) {
    clock.ticks = 0;
    clock.stopped = false;
  } else if (st === 0xfb) clock.stopped = false;
  else if (st === 0xfc) clock.stopped = true;
  else if (st === 0xf8) {
    if (clock.last) {
      clock.gaps.push(ts - clock.last);
      if (clock.gaps.length > 48) clock.gaps.shift();
    }
    clock.last = ts;
    if (!clock.stopped) clock.ticks++;
  }
}
/** Gelen saat: tempo, geçen vuruş (kesirli, son saat vuruşundan bu yana aradeğerli), akıyor mu. */
export function midiClock(now = performance.now()): { bpm: number | null; beats: number; running: boolean } {
  const bpm = clockBpm(clock.gaps);
  const running = !clock.stopped && clock.last > 0 && now - clock.last < 500;
  const tick = bpm ? 60000 / (bpm * CLOCK_PPQ) : 0;
  // başla mesajından sonra ilk vuruş gelene kadar aradeğer yok (0. vuruşta beklenir)
  const frac = running && tick && clock.ticks > 0 ? Math.min((now - clock.last) / tick, 1) : 0;
  return { bpm, beats: (clock.ticks + frac) / CLOCK_PPQ, running };
}

function onMsg(e: MIDIMessageEvent): void {
  if (e.data) midiFeed(e.data, e.timeStamp);
}

/** Gelen bir MIDI mesajını işler (aygıttan ya da testten). ts: ms. */
export function midiFeed(data: ArrayLike<number>, ts: number): void {
  const st0 = data[0] ?? 0;
  if (st0 >= 0xf8) {
    onClock(st0, ts);
    return;
  }
  const m = parseMidi(data);
  if (!m) return;
  vals.set(midiKey(m.kind, m.ch, m.num), m.val);
  vals.set(midiKey(m.kind, 0, m.num), m.val); // "bütün kanallar"
  if (learner && (m.kind === 0 || m.val > 0)) {
    const fn = learner;
    learner = null;
    fn(m);
  }
}

function attach(a: MIDIAccess): void {
  a.inputs.forEach((inp) => {
    inp.onmidimessage = onMsg;
  });
}

/** İzin ister ve aygıtları dinlemeye başlar. */
export function midiStart(): Promise<boolean> {
  if (access) return Promise.resolve(true);
  if (!midiSupported()) return Promise.resolve(false);
  pending ??= navigator
    .requestMIDIAccess()
    .then((a) => {
      access = a;
      attach(a);
      a.onstatechange = () => attach(a);
      return true;
    })
    .catch(() => {
      pending = null;
      return false;
    });
  return pending;
}

export const midiValue = (kind: number, ch: number, num: number): number => vals.get(midiKey(kind, ch, num)) ?? 0;

/* ---------- MIDI çıkışı ---------- */
export const midiOutputs = (): string[] => {
  const o: string[] = [];
  access?.outputs.forEach((p) => o.push(p.name ?? p.id));
  return o;
};
/**
 * Gönderir. port 0: bütün çıkışlar, n: n. çıkış. at: performance.now() zamanında (ms; ileride olabilir:
 * tarayıcı tam o anda yollar, kare hızından bağımsız).
 */
export function midiSend(port: number, data: number[], at?: number): void {
  if (!access) return;
  let i = 0;
  access.outputs.forEach((p) => {
    i++;
    if (port && i !== port) return;
    try {
      p.send(data, at);
    } catch {
      /* bağlantısı kopan aygıt */
    }
  });
}

/** Kanal mesajları (kanal 1..16). Saf fonksiyonlar. */
export const ccMsg = (ch: number, cc: number, v01: number): number[] => [
  0xb0 | ((ch - 1) & 15),
  cc & 127,
  Math.round(Math.min(Math.max(v01, 0), 1) * 127),
];
export const noteOn = (ch: number, note: number, vel: number): number[] => [
  0x90 | ((ch - 1) & 15),
  note & 127,
  Math.min(Math.max(Math.round(vel), 1), 127),
];
export const noteOff = (ch: number, note: number): number[] => [0x80 | ((ch - 1) & 15), note & 127, 0];
export const CLOCK_TICK = 0xf8;
export const CLOCK_START = 0xfa;
export const CLOCK_STOP = 0xfc;

/** Bir sonraki gelen mesajı bildirir (öğrenme modu). */
export function midiLearn(fn: ((m: MidiMsg) => void) | null): void {
  learner = fn;
}
export const midiLearning = (): boolean => !!learner;
