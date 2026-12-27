import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { prefersReducedMotion } from '../lib/reducedMotion';
import { drawRing, prepareCanvas } from '../lib/ring';

/** How long the circle spins at least, and how long it takes to grow off the screen, in milliseconds. */
const SPIN_TIME = 1600;
const OPEN_TIME = 2600;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One circle spins while the app gets ready. Then it grows off the screen, and the page appears through it. */
export function Opening({ children }: { children: ReactNode }) {
  const { isLoading } = useAuth();
  const [isPrepared, setIsPrepared] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const isOpening = isPrepared && !isLoading;

  useEffect(() => {
    let isCurrent = true;
    // Loads the font first, so the text doesn't change shape as the page appears. A slow one doesn't hold up the page.
    const font = document.fonts.load("1em 'Anek Latin Variable'", 'DealSure ₹').catch(() => {});
    Promise.all([wait(SPIN_TIME), Promise.race([font, wait(3000)])]).then(() => isCurrent && setIsPrepared(true));
    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <>
      {/* The story on the login page waits until the circle is gone. */}
      {isOpening && <div data-held={!isDone}>{children}</div>}
      {!isDone && <Circle isOpening={isOpening} onDone={setIsDone} />}
    </>
  );
}

function Circle({ isOpening, onDone }: { isOpening: boolean; onDone: (isDone: true) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Kept when it starts to open, so the circle carries on from where it was.
  const spin = useRef({ angle: 0, openedAt: 0 });

  useEffect(() => {
    const canvas = canvasRef.current!;
    const context = canvas.getContext('2d')!;
    const state = spin.current;
    const reduceMotion = prefersReducedMotion();
    let previous = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      if (isOpening && !state.openedAt) state.openedAt = now;
      const progress = isOpening ? (now - state.openedAt) / OPEN_TIME : 0;
      if (progress >= 1 || (isOpening && reduceMotion)) {
        onDone(true);
        return;
      }
      // It spins up a little as it opens.
      state.angle += Math.min(0.05, (now - previous) / 1000) * (0.9 + progress);
      previous = now;

      const { width, height } = prepareCanvas(canvas, context);
      const x = width / 2;
      const y = height / 2;
      const small = Math.min(130, Math.min(width, height) * 0.22);
      const large = (Math.hypot(width, height) / 2) * 1.3; // Far enough for the lines to leave the corners.
      const radius = small * (large / small) ** (progress ** 1.35);

      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      if (isOpening) {
        // The white inside the circle clears first, then the circle carries the rest away.
        context.globalCompositeOperation = 'destination-out';
        context.globalAlpha = Math.min(1, progress / 0.45);
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
        context.globalCompositeOperation = 'source-over';
        context.globalAlpha = 1;
      }

      context.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      context.lineWidth = 0.8 + progress;
      drawRing(context, { x, y, radius, wave: radius * 0.19, petals: 12, angle: state.angle, points: 720 });
      if (!reduceMotion) frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [isOpening, onDone]);

  return (
    <div role="status" className="pointer-events-none fixed inset-0 z-50">
      <span className="sr-only">{isOpening ? '' : 'Loading DealSure'}</span>
      <canvas ref={canvasRef} aria-hidden="true" className="h-full w-full" />
    </div>
  );
}
