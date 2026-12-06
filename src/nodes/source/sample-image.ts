import { TAU } from '../../core/math';

let SAMPLE: HTMLCanvasElement | null = null;

/** Görsel modülünün ilk açılıştaki örnek resmi: gün batımında dağlar (koddan üretilir, dış dosya yok). */
export function sampleImage(): HTMLCanvasElement {
  if (SAMPLE) return SAMPLE;
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const x = c.getContext('2d');
  if (!x) return (SAMPLE = c);
  const g = x.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#241845');
  g.addColorStop(0.55, '#ff7a59');
  g.addColorStop(1, '#f4c542');
  x.fillStyle = g;
  x.fillRect(0, 0, 1280, 720);
  x.fillStyle = '#fff1c9';
  x.beginPath();
  x.arc(860, 390, 120, 0, TAU);
  x.fill();
  const layers: [string, number, number, number][] = [
    ['#6b2f5c', 430, 0.004, 95],
    ['#3d1f45', 505, 0.006, 75],
    ['#1b1324', 585, 0.009, 55],
  ];
  layers.forEach(([col, base, f, amp], li) => {
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(0, 720);
    for (let i = 0; i <= 1280; i += 8)
      x.lineTo(i, base - Math.abs(Math.sin(i * f + li * 2)) * amp - Math.sin(i * f * 3.1 + li) * amp * 0.35);
    x.lineTo(1280, 720);
    x.closePath();
    x.fill();
  });
  x.fillStyle = '#ffffffcc';
  let s = 7;
  for (let i = 0; i < 80; i++) {
    s = (s * 16807) % 2147483647;
    const px = s % 1280;
    s = (s * 16807) % 2147483647;
    x.fillRect(px, s % 250, 2, 2);
  }
  return (SAMPLE = c);
}
