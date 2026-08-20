import { DEFAULT_PARAMS, DEFAULT_SHAPE_PARAMS } from '@gv/core';
import type { AsciiParams, ShapeParams, ShapeSlot } from '@gv/core';

export type SourceMode = 'lottie' | 'text' | 'gen' | 'camera' | 'video';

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

export interface Resolution { label: string; w: number; h: number; }

export const RESOLUTIONS: Resolution[] = [
  { label: 'SD',   w: 320,  h: 240  },
  { label: 'HD',   w: 640,  h: 480  },
  { label: 'FHD',  w: 960,  h: 720  },
  { label: '2K',   w: 1280, h: 960  },
];

export const paramsAtom     = new Atom<AsciiParams>({ ...DEFAULT_PARAMS });
export const sourceAtom     = new Atom<SourceMode>('lottie');
export const playingAtom    = new Atom<boolean>(false);
export const recordingAtom  = new Atom<boolean>(false);
export const resolutionAtom = new Atom<Resolution>(RESOLUTIONS[1]); // HD default
export const scanlinesAtom  = new Atom<boolean>(true);
export const bgColorAtom    = new Atom<string>('#1a1a1a');
export const fgColorAtom    = new Atom<string>('#d8ff3e');

export type RenderMode = 'ascii' | 'shapes';

export const renderModeAtom  = new Atom<RenderMode>('ascii');
export const shapeParamsAtom = new Atom<ShapeParams>({ ...DEFAULT_SHAPE_PARAMS });
export const shapeSlotsAtom  = new Atom<ShapeSlot[]>(
  Array.from({ length: 7 }, () => ({ svg: '', color: '#d8ff3e' })),
);
