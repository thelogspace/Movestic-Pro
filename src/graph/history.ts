import { ui } from '../core/bus';
import { KEYS, LS } from '../core/storage';
import { restore, serialize } from './project';

/** Geri al / yinele: proje anlık görüntüleri (JSON), en fazla 100 adım. Değişiklikler gecikmeli kaydedilir. */
const HIST: string[] = [];
let at = -1;
let saveTimer = 0;
let saveHook: ((json: string) => void) | null = null;
/** Her kalıcı kayıttan sonra çağrılır (proje geçmişi). */
export const setSaveHook = (fn: (json: string) => void): void => void (saveHook = fn);
const persist = (s: string): void => {
  LS.set(KEYS.project, s);
  saveHook?.(s);
};

export function commit(): void {
  const s = JSON.stringify(serialize());
  if (HIST[at] === s) return;
  HIST.length = at + 1;
  HIST.push(s);
  if (HIST.length > 100) HIST.shift();
  at = HIST.length - 1;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => persist(s), 400);
  ui.updUndo();
}

function jump(to: number): void {
  const s = HIST[to];
  if (s === undefined) return;
  at = to;
  restore(JSON.parse(s));
  persist(s);
  ui.updUndo();
}

export const undo = (): void => {
  if (at > 0) jump(at - 1);
};
export const redo = (): void => {
  if (at < HIST.length - 1) jump(at + 1);
};
export const canUndo = (): boolean => at > 0;
export const canRedo = (): boolean => at < HIST.length - 1;
