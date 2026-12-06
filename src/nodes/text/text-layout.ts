/** Yazıyı satır/kelime/harf birimlerine ayırır ve kalem konumlarını hesaplar. Saf (ölçüm fonksiyonu dışarıdan). */
export interface LaidGlyph {
  ch: string;
  line: number;
  word: number;
  /** görünen harfler arasındaki sıra */
  idx: number;
  /** satır başından kalem konumu (ölçüm birimi) */
  x: number;
}
export interface Layout {
  glyphs: LaidGlyph[];
  lineWidths: number[];
  lines: number;
  words: number;
  maxWidth: number;
}

/** Grafem kümeleri (birleşik işaretler, emoji) tek birim sayılır. */
export function graphemes(s: string): string[] {
  const Seg = (
    Intl as unknown as {
      Segmenter?: new (
        l?: string,
        o?: { granularity: string },
      ) => { segment(s: string): Iterable<{ segment: string }> };
    }
  ).Segmenter;
  if (Seg) return Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment);
  return Array.from(s);
}

/**
 * @param measure dizginin genişliği (kerning dahil); öneki ölçerek harf konumu bulunur
 * @param tracking harf başına ek aralık (ölçüm birimi)
 */
export function layoutText(text: string, measure: (s: string) => number, tracking: number): Layout {
  const lines = text.replace(/\r/g, '').split('\n');
  const glyphs: LaidGlyph[] = [];
  const lineWidths: number[] = [];
  let word = 0;
  let idx = 0;
  lines.forEach((line, li) => {
    const parts = graphemes(line);
    let prefix = '';
    let inWord = false;
    parts.forEach((ch, i) => {
      const x = measure(prefix) + tracking * i;
      prefix += ch;
      if (/\s/.test(ch)) {
        if (inWord) word++;
        inWord = false;
        return;
      }
      inWord = true;
      glyphs.push({ ch, line: li, word, idx: idx++, x });
    });
    if (inWord) word++;
    const n = parts.length;
    lineWidths.push(n ? measure(line) + tracking * (n - 1) : 0);
  });
  return { glyphs, lineWidths, lines: lines.length, words: word, maxWidth: Math.max(0, ...lineWidths) };
}
