import { DEFAULT_PARAMS } from '@gv/core';
import type { AsciiParams } from '@gv/core';

export type SourceMode = 'lottie' | 'text' | 'gen';

type Listener<T> = (value: T) => void;

class Atom<T> {
  private value: T;
  private listeners = new Set<Listener<T>>();

  constructor(initial: T) { this.value = initial; }

  get(): T { return this.value; }

  set(v: T): void {
    this.value = v;
    this.listeners.forEach(l => l(v));
  }

  update(fn: (prev: T) => T): void { this.set(fn(this.value)); }

  subscribe(l: Listener<T>): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const paramsAtom    = new Atom<AsciiParams>({ ...DEFAULT_PARAMS });
export const sourceAtom    = new Atom<SourceMode>('lottie');
export const playingAtom   = new Atom<boolean>(false);
export const recordingAtom = new Atom<boolean>(false);
