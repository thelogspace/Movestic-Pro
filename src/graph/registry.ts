import type { NodeDef } from '../core/types';
import { T } from './defs';
import { FS_BODIES } from '../core/gl/program';
import { INTERNAL } from '../core/gl/glsl-common';
import { gradient } from '../nodes/source/gradient';
import { noise } from '../nodes/source/noise';
import { shape } from '../nodes/source/shape';
import { pattern } from '../nodes/source/pattern';
import { testPattern } from '../nodes/mapping/test-pattern';
import { meshWarp } from '../nodes/mapping/mesh-warp';
import { polyMask } from '../nodes/mapping/poly-mask';
import { split } from '../nodes/mapping/split';
import { mediaImage } from '../nodes/source/media-image';
import { camera } from '../nodes/source/camera';
import { remote } from '../nodes/source/remote';
import { cells } from '../nodes/source/cells';
import { fractal } from '../nodes/source/fractal';
import { raymarch } from '../nodes/source/raymarch';
import { spectrum } from '../nodes/source/spectrum';
import { reaction } from '../nodes/source/reaction';
import { textNode } from '../nodes/text/text-node';
import { particles } from '../nodes/particles/particles-node';
import { gpuParticles } from '../nodes/particles/gpu-particles';
import { pointCloud } from '../nodes/point-cloud/cloud-node';
import { colorAdjust } from '../nodes/effects/color-adjust';
import { colorMap } from '../nodes/effects/color-map';
import { blur } from '../nodes/effects/blur';
import { transform } from '../nodes/effects/transform';
import { kaleidoscope } from '../nodes/effects/kaleidoscope';
import { warp } from '../nodes/effects/warp';
import { feedback } from '../nodes/effects/feedback';
import { blendImages } from '../nodes/effects/blend-images';
import { pixelate } from '../nodes/effects/pixelate';
import { edges } from '../nodes/effects/edges';
import { rgbGlitch } from '../nodes/effects/rgb-glitch';
import { glow } from '../nodes/effects/glow';
import { lumaKey } from '../nodes/effects/luma-key';
import { motionBlur } from '../nodes/effects/motion-blur';
import { halftone } from '../nodes/effects/halftone';
import { polar } from '../nodes/effects/polar';
import { cinema } from '../nodes/effects/cinema';
import { displace } from '../nodes/effects/displace';
import { timeMachine } from '../nodes/effects/time-machine';
import { lens } from '../nodes/effects/lens';
import { dither } from '../nodes/effects/dither';
import { ascii } from '../nodes/effects/ascii';
import { analog } from '../nodes/effects/analog';
import { lightRays } from '../nodes/effects/light-rays';
import { matte } from '../nodes/effects/matte';
import { emboss } from '../nodes/effects/emboss';
import { mirrorTile } from '../nodes/effects/mirror-tile';
import { trigger } from '../nodes/numbers/trigger';
import { smooth } from '../nodes/numbers/smooth';
import { beat } from '../nodes/numbers/beat';
import { midiIn } from '../nodes/numbers/midi-in';
import { midiOut } from '../nodes/numbers/midi-out';
import { serialNode } from '../nodes/numbers/serial-node';
import { oscNode } from '../nodes/numbers/osc-node';
import { dmxInNode } from '../nodes/numbers/dmx-in';
import { keyboard } from '../nodes/numbers/keyboard';
import { gamepad } from '../nodes/numbers/gamepad';
import { random } from '../nodes/numbers/random';
import { sequencer } from '../nodes/numbers/sequencer';
import { geometry } from '../nodes/three-d/geometry';
import { render } from '../nodes/three-d/render';
import { deform } from '../nodes/three-d/deform';
import { lfo } from '../nodes/numbers/lfo';
import { slider } from '../nodes/numbers/slider';
import { touch } from '../nodes/numbers/touch';
import { mathNode } from '../nodes/numbers/math-op';
import { timeRamp } from '../nodes/numbers/time-ramp';
import { audioLevel } from '../nodes/numbers/audio-level';
import { freqBand } from '../nodes/numbers/freq-band';
import { levels } from '../nodes/color/levels';
import { colorWheels } from '../nodes/color/color-wheels';
import { selectiveColor } from '../nodes/color/selective-color';
import { gradientMap } from '../nodes/color/gradient-map';
import { exposure } from '../nodes/color/exposure';
import { lut } from '../nodes/color/lut';
import { normalMap } from '../nodes/material/normal-map';
import { light2d } from '../nodes/material/light';
import { material } from '../nodes/material/material';
import { iridescent } from '../nodes/material/iridescent';
import { prism } from '../nodes/material/prism';
import { glass } from '../nodes/material/glass';
import { switchNode } from '../nodes/effects/switch';
import { customGlsl } from '../nodes/effects/custom-glsl';
import { cornerPin } from '../nodes/effects/corner-pin';
import { opticalFlow } from '../nodes/effects/optical-flow';
import { tracker } from '../nodes/tracking/tracker';
import { trackValue } from '../nodes/tracking/track-value';
import { chromaKey } from '../nodes/effects/chroma-key';
import { accumulate } from '../nodes/numbers/accumulate';
import { output } from '../nodes/output/output';
import { artnetNode } from '../nodes/output/artnet-node';

const ALL: NodeDef[] = [
  gradient,
  noise,
  shape,
  pattern,
  testPattern,
  mediaImage,
  camera,
  remote,
  cells,
  fractal,
  raymarch,
  spectrum,
  reaction,
  textNode,
  particles,
  gpuParticles,
  pointCloud,
  colorAdjust,
  colorMap,
  levels,
  colorWheels,
  selectiveColor,
  gradientMap,
  exposure,
  lut,
  chromaKey,
  normalMap,
  light2d,
  material,
  iridescent,
  prism,
  glass,
  blur,
  transform,
  kaleidoscope,
  warp,
  feedback,
  blendImages,
  pixelate,
  edges,
  rgbGlitch,
  glow,
  lumaKey,
  motionBlur,
  halftone,
  polar,
  cinema,
  displace,
  timeMachine,
  lens,
  dither,
  ascii,
  analog,
  lightRays,
  matte,
  emboss,
  mirrorTile,
  switchNode,
  customGlsl,
  cornerPin,
  meshWarp,
  polyMask,
  split,
  opticalFlow,
  tracker,
  trackValue,
  geometry,
  deform,
  render,
  lfo,
  slider,
  touch,
  mathNode,
  timeRamp,
  audioLevel,
  freqBand,
  accumulate,
  trigger,
  smooth,
  beat,
  midiIn,
  midiOut,
  serialNode,
  oscNode,
  dmxInNode,
  keyboard,
  gamepad,
  random,
  sequencer,
  output,
  artnetNode,
];

/** Tanım tablosunu doldurur. Anahtarlar kayıtlı projelerle uyum için değişmez. */
for (const d of ALL) T[d.key] = d;

for (const d of ALL) {
  if (d.fs) FS_BODIES.set(d.key, d.fs);
  for (const [k, body] of Object.entries(d.progs ?? {})) FS_BODIES.set(k, body);
}
for (const [k, body] of Object.entries(INTERNAL)) FS_BODIES.set(k, body);

export { CATS, T, defOf } from './defs';
