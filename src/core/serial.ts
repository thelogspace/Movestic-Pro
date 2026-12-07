/**
 * Seri kapı (Arduino, ESP32, micro:bit…): tarayıcının kendi Web Serial API'si (Chrome, Edge masaüstü).
 * Kart her satırda sayılar yollar ("512,300,1" ya da "pot:512 isik:300"); son satırın sayıları sütun
 * sırasıyla tutulur. Gönderirken her değer kendi satırında yazı olarak gider ("128\n"): kartta
 * Serial.parseInt() ile okunur. Bir kapı bütün modüllerce paylaşılır.
 */

interface SPort {
  open(o: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}
interface SerialApi {
  requestPort(o?: object): Promise<SPort>;
  getPorts(): Promise<SPort[]>;
}
const api = (): SerialApi | null =>
  typeof navigator !== 'undefined' ? ((navigator as unknown as { serial?: SerialApi }).serial ?? null) : null;

export const BAUDS = [9600, 19200, 38400, 57600, 115200, 250000] as const;
export const serialSupported = (): boolean => !!api();

/** Satırdaki sayılar sırayla (virgül, boşluk, noktalı virgül, sekme; "ad:değer" de olur). Saf fonksiyon. */
export function parseLine(line: string): number[] {
  const out: number[] = [];
  const re = /-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g;
  // "ad:değer" çiftlerinde adların içindeki rakamlar (ör. "a0:512") sayılmasın: yalnız ':' sonrası
  const parts = line.includes(':') ? line.split(/[\s,;]+/).map((p) => p.slice(p.lastIndexOf(':') + 1)) : [line];
  for (const p of parts) for (const m of p.match(re) ?? []) out.push(Number(m));
  return out.filter(Number.isFinite);
}

/** Akan metni satırlara böler (\n, \r\n, \r). Yarım kalan satır bir sonrakine taşınır. */
export class LineSplitter {
  private rest = '';
  push(chunk: string): string[] {
    const s = this.rest + chunk;
    const lines = s.split(/\r\n|\n|\r/);
    this.rest = lines.pop() ?? '';
    if (this.rest.length > 4096) this.rest = ''; // satır sonu hiç gelmiyorsa bellek şişmesin
    return lines.filter((l) => l.trim().length > 0);
  }
}

const st = {
  port: null as SPort | null,
  baud: 0,
  values: [] as number[],
  lines: 0,
  last: '',
  writer: null as WritableStreamDefaultWriter<Uint8Array> | null,
  reader: null as ReadableStreamDefaultReader<Uint8Array> | null,
  reading: false,
  tried: false,
};
const enc = new TextEncoder();

export const serialOpen = (): boolean => !!st.port;
export const serialInfo = (): { lines: number; last: string; baud: number } => ({
  lines: st.lines,
  last: st.last,
  baud: st.baud,
});
/** Son satırın c. sayısı (1'den); yoksa NaN. */
export const serialValue = (c: number): number => st.values[c - 1] ?? NaN;

/** Gelen satırı işler (kapıdan ya da testten). */
export function serialFeed(line: string): void {
  const v = parseLine(line);
  st.lines++;
  st.last = line.slice(0, 80);
  if (v.length) st.values = v;
}

async function readLoop(p: SPort): Promise<void> {
  st.reading = true;
  const split = new LineSplitter();
  const dec = new TextDecoder();
  try {
    while (p.readable && st.port === p) {
      const r = p.readable.getReader();
      st.reader = r;
      try {
        for (;;) {
          const { value, done } = await r.read();
          if (done || st.port !== p) break;
          if (value) for (const l of split.push(dec.decode(value, { stream: true }))) serialFeed(l);
        }
      } finally {
        st.reader = null;
        r.releaseLock();
      }
    }
  } catch {
    /* kart çıkarıldı */
  }
  st.reading = false;
  if (st.port === p) await serialClose();
}

async function start(p: SPort, baud: number): Promise<void> {
  await p.open({ baudRate: baud });
  st.port = p;
  st.baud = baud;
  st.values = [];
  st.lines = 0;
  st.writer = p.writable ? p.writable.getWriter() : null;
  void readLoop(p);
}

/**
 * Bağlan: ask ise kullanıcıya kapı seçtirir (dokunuş / tıklama içinde çağrılmalı); değilse daha önce izin
 * verilmiş ilk kapıyı sormadan açar. Hız değişirse kapı yeniden açılır.
 */
export async function serialConnect(baud: number, ask: boolean): Promise<boolean> {
  const a = api();
  if (!a) return false;
  if (st.port && st.baud === baud) return true;
  try {
    let p = st.port;
    if (p) await serialClose();
    if (ask) p = await a.requestPort();
    else p = p ?? (await a.getPorts())[0] ?? null;
    if (!p) return false;
    await start(p, baud);
    return true;
  } catch {
    return false;
  }
}

/** Proje açılınca bir kez: izinli kapı varsa sormadan bağlanır. */
export function serialAuto(baud: number): void {
  if (st.tried || st.port) return;
  st.tried = true;
  void serialConnect(baud, false);
}

export async function serialClose(): Promise<void> {
  const p = st.port;
  st.port = null;
  try {
    st.writer?.releaseLock();
  } catch {
    /* */
  }
  st.writer = null;
  try {
    // okuyucu kilitliyken akış ancak okuyucu üzerinden durdurulur
    await st.reader?.cancel();
  } catch {
    /* */
  }
  // okuma döngüsü kilidi bıraksın (en çok ~0,5 sn)
  for (let i = 0; i < 20 && st.reading; i++) await new Promise((r) => setTimeout(r, 25));
  try {
    await p?.close();
  } catch {
    /* */
  }
}

let wq: Promise<void> = Promise.resolve();
/** Bir satır yazar (sıraya alınır; kapı yoksa yok sayılır). */
export function serialWrite(text: string): void {
  const w = st.writer;
  if (!w) return;
  wq = wq.then(() => w.write(enc.encode(text))).catch(() => undefined);
}
