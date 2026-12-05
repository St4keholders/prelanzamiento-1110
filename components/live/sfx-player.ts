"use client";

import { SFX, type Sfx } from "@/lib/live/sfx-rules";

/** Efectos del evento con Web Audio: baja latencia y varios sonidos a la vez. */
let ctx: AudioContext | null = null;
const buffers = new Map<Sfx, AudioBuffer>();

/** Debe llamarse desde un clic (los navegadores bloquean el audio sin gesto del usuario). */
export async function unlockSfx(): Promise<boolean> {
  try {
    ctx ??= new AudioContext();
    await ctx.resume();
    await Promise.all(
      SFX.filter((name) => !buffers.has(name)).map(async (name) => {
        const res = await fetch(`/sounds/live-${name}.wav`);
        buffers.set(name, await ctx!.decodeAudioData(await res.arrayBuffer()));
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function playSfx(name: Sfx, volume = 0.9): void {
  const buffer = buffers.get(name);
  if (!ctx || !buffer || ctx.state !== "running") return;
  try {
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.buffer = buffer;
    src.connect(gain).connect(ctx.destination);
    src.start();
  } catch {
    /* sin audio: no interrumpe la pantalla */
  }
}
