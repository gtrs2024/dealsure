import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/reducedMotion';
import { drawRing, prepareCanvas } from '../lib/ring';

/**
 * How the seal looks at each step of a deal. Sizes are shares of the space it has.
 * The outer ring is the brand's and the inner one the creator's. `wave` is how loose the lines are.
 */
const shapes = [
  { apart: 0.3, outer: 0.5, inner: 0.5, wave: 0.1, spin: 0.15, locked: 0 }, // Agree: the rings link
  { apart: 0, outer: 0.62, inner: 0.54, wave: 0.045, spin: 0.08, locked: 1 }, // Lock: they close around the money
  { apart: 0, outer: 0.84, inner: 0.72, wave: 0.07, spin: 0.15, locked: 1 }, // Deliver: room for the work
  { apart: 0, outer: 0.84, inner: 0.72, wave: 0.1, spin: 0.6, locked: 1 }, // Check
  { apart: 0, outer: 0.74, inner: 0.4, wave: 0.18, spin: 0.15, locked: 0 }, // Release: they open
];
type Shape = (typeof shapes)[number];

/** The cursor works like a magnifying glass over a banknote: how wide it is, in pixels, and how much it enlarges. */
const LENS_WIDTH = 50;
const LENS_POWER = 1.3;

export interface DealSealProps {
  /** From 0 (agree) to 4 (release). */
  step: number;
  /** Keeps the rings turning. Otherwise they only move when something changes. */
  isTurning?: boolean;
  /** The two sides haven't agreed yet, so their rings stay separate. */
  isApart?: boolean;
}

/** The brand's and the creator's rings, drawn like the fine line pattern on a banknote. The cursor magnifies them. */
export function DealSeal({ step, isTurning = false, isApart = false }: DealSealProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Kept between steps, so each one moves on from wherever the seal is now.
  const seal = useRef({ shape: { ...shapes[0], apart: 1 } as Shape, angle: 0, step: -1, since: 0, pointer: { x: 0, y: 0, strength: 0, isNear: false } });

  useEffect(() => {
    const canvas = canvasRef.current!;
    const context = canvas.getContext('2d')!;
    const state = seal.current;
    const reduceMotion = prefersReducedMotion();
    let frame = 0;
    let previous = performance.now();
    if (state.step !== step) {
      state.step = step;
      state.since = previous;
    }

    const magnify = (x: number, y: number): [number, number] => {
      const { x: pointerX, y: pointerY, strength } = state.pointer;
      const awayX = x - pointerX;
      const awayY = y - pointerY;
      const enlarge = LENS_POWER * strength * Math.exp(-(awayX * awayX + awayY * awayY) / (LENS_WIDTH * LENS_WIDTH));
      return [x + awayX * enlarge, y + awayY * enlarge];
    };

    const draw = (now: number) => {
      const elapsed = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      const { shape, pointer } = state;
      const target = shapes[step];
      // At the start, each side has its own ring for a moment before they link.
      const isWaiting = step === 0 && !isApart && !reduceMotion && now - state.since < 1100;
      const ease = reduceMotion ? 1 : 1 - Math.exp(-elapsed * 4.5);
      let isSettled = !isTurning && !isWaiting && !pointer.isNear && pointer.strength < 0.01;
      for (const key of Object.keys(target) as (keyof Shape)[]) {
        const change = (key === 'apart' && (isApart || isWaiting) ? 1 : target[key]) - shape[key];
        if (Math.abs(change) > 0.001) isSettled = false;
        shape[key] += change * ease;
      }
      pointer.strength += ((pointer.isNear ? 1 : 0) - pointer.strength) * ease;
      if (isTurning) state.angle += shape.spin * elapsed;

      const { width, height } = prepareCanvas(canvas, context);
      const tone = Math.round(255 * shape.locked);
      context.strokeStyle = `rgba(${tone}, ${tone}, ${tone}, 0.5)`;
      context.lineWidth = 0.8;
      const shift = shape.apart * width * 0.33;
      // Rings that are far apart shrink if they have to, so the edges don't cut them off.
      const unit = Math.min(width / 2, height / 2, (width / 2 - shift) / (shape.outer + shape.wave));
      const ring = { y: height / 2, wave: shape.wave * unit, bend: magnify };
      drawRing(context, { ...ring, x: width / 2 - shift, radius: shape.outer * unit, petals: 12, angle: state.angle });
      drawRing(context, { ...ring, x: width / 2 + shift, radius: shape.inner * unit, petals: 9, angle: -state.angle });
      // Stops drawing once nothing changes, and starts again when the cursor comes back.
      frame = reduceMotion || isSettled ? 0 : requestAnimationFrame(draw);
    };

    const wake = () => {
      if (frame) return;
      previous = performance.now();
      frame = requestAnimationFrame(draw);
    };

    const followPointer = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const isNear = x > 0 && y > 0 && x < box.width && y < box.height;
      if (isNear || state.pointer.isNear) wake();
      Object.assign(state.pointer, isNear ? { x, y, isNear } : { isNear });
    };

    wake();
    const resize = new ResizeObserver(wake);
    resize.observe(canvas);
    if (!reduceMotion) window.addEventListener('pointermove', followPointer);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('pointermove', followPointer);
    };
  }, [step, isTurning, isApart]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
