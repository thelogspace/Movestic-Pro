/** Küçük 4×4 matris kütüphanesi (sütun öncelikli). Çıkış dizisine yazar: sıcak döngüde bellek ayırmaz. */
export type V3 = [number, number, number];
export const mat4 = (): Float32Array => new Float32Array(16);

const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function perspective(out: Float32Array, fov: number, aspect: number, near: number, far: number): Float32Array {
  const t = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = t / aspect;
  out[5] = t;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

/** Dik (ortografik) izdüşüm: gölge haritası için yönlü ışığın kutusu. */
export function ortho(
  out: Float32Array,
  l: number,
  r: number,
  b: number,
  t: number,
  near: number,
  far: number,
): Float32Array {
  out.fill(0);
  out[0] = 2 / (r - l);
  out[5] = 2 / (t - b);
  out[10] = -2 / (far - near);
  out[12] = -(r + l) / (r - l);
  out[13] = -(t + b) / (t - b);
  out[14] = -(far + near) / (far - near);
  out[15] = 1;
  return out;
}

/** out = a · b (sütun öncelikli). */
export function mul(out: Float32Array, a: Float32Array, b: Float32Array): Float32Array {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0);
      out[c * 4 + r] = s;
    }
  return out;
}

export function lookAt(out: Float32Array, eye: V3, center: V3, up: V3): Float32Array {
  const z = norm([eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]]);
  const x = norm([up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]);
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  out[0] = x[0];
  out[1] = y[0];
  out[2] = z[0];
  out[3] = 0;
  out[4] = x[1];
  out[5] = y[1];
  out[6] = z[1];
  out[7] = 0;
  out[8] = x[2];
  out[9] = y[2];
  out[10] = z[2];
  out[11] = 0;
  out[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
  out[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
  out[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  out[15] = 1;
  return out;
}

/** Öteleme · döndürme (X, Y, Z açıları) · eşit ölçek */
export function trs(out: Float32Array, t: V3, r: V3, s: number): Float32Array {
  const cx = Math.cos(r[0]),
    cy = Math.cos(r[1]),
    cz = Math.cos(r[2]);
  const sx = Math.sin(r[0]),
    sy = Math.sin(r[1]),
    sz = Math.sin(r[2]);
  out[0] = cz * cy * s;
  out[1] = sz * cy * s;
  out[2] = -sy * s;
  out[3] = 0;
  out[4] = (cz * sy * sx - sz * cx) * s;
  out[5] = (sz * sy * sx + cz * cx) * s;
  out[6] = cy * sx * s;
  out[7] = 0;
  out[8] = (cz * sy * cx + sz * sx) * s;
  out[9] = (sz * sy * cx - cz * sx) * s;
  out[10] = cy * cx * s;
  out[11] = 0;
  out[12] = t[0];
  out[13] = t[1];
  out[14] = t[2];
  out[15] = 1;
  return out;
}

/** Yörünge kamerası: açı (az), yükseklik (el), uzaklık (d) → göz konumu */
export function orbitEye(az: number, el: number, d: number): V3 {
  const ce = Math.cos(el);
  return [ce * Math.sin(az) * d, Math.sin(el) * d, ce * Math.cos(az) * d];
}
