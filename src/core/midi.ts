/**
 * MIDI girişi: tarayıcının kendi Web MIDI API'si (Chrome, Edge, Firefox; Safari desteklemez).
 * Bütün bağlı aygıtlar dinlenir; son değerler anahtar → 0..1 tablosunda tutulur.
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

function onMsg(e: MIDIMessageEvent): void {
  if (!e.data) return;
  const m = parseMidi(e.data);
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

/** Bir sonraki gelen mesajı bildirir (öğrenme modu). */
export function midiLearn(fn: ((m: MidiMsg) => void) | null): void {
  learner = fn;
}
export const midiLearning = (): boolean => !!learner;
