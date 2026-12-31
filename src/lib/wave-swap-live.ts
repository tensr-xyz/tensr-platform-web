/** Outputs show Outdated while a wave swap is running, before stale flags refresh. */

type Listener = () => void;

let swapping = false;
const listeners = new Set<Listener>();

export function waveSwapInProgress(): boolean {
  return swapping;
}

export function setWaveSwapInProgress(next: boolean): void {
  if (swapping === next) return;
  swapping = next;
  for (const listener of listeners) listener();
}

export function subscribeWaveSwap(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
