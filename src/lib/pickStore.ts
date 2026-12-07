// Remembers the last model + thinking depth on this device.
import 'expo-sqlite/localStorage/install';
import { EFFORT_OPTIONS, MODEL_OPTIONS, type Effort, type ModelKey } from './ask';

const KEY = 'authentic.modelPick';

export function loadPick(): { model: ModelKey; effort: Effort } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (MODEL_OPTIONS.some((m) => m.key === p.model) && EFFORT_OPTIONS.some((e) => e.key === p.effort)) return p;
    }
  } catch {
    // fall through to defaults
  }
  return { model: 'opus', effort: 'high' };
}

export function savePick(model: ModelKey, effort: Effort) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ model, effort }));
  } catch {
    // ignore
  }
}
