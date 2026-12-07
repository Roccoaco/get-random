// Shared helpers: every scene is a seamless 3-second loop driven by one phase signal t in [0,1).
import {createSignal, linear, SimpleSignal} from '@motion-canvas/core';
export const LOOP = 3;
export const TAU = Math.PI * 2;
export function phase(): SimpleSignal<number, void> {
  return createSignal(0);
}
export function* run(t: SimpleSignal<number, void>) {
  yield* t(1, LOOP, linear);
}
export const wave = (t: number, k = 1, off = 0) => Math.sin(TAU * (t * k + off));
