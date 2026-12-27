const LINES = 14;
const TURN = Math.PI * 2;

export interface Ring {
  x: number;
  y: number;
  radius: number;
  /** How far the lines swing in and out of the circle. */
  wave: number;
  petals: number;
  angle: number;
  /** More points keep a large ring smooth. */
  points?: number;
  /** Moves each point, for example away from the cursor. */
  bend?: (x: number, y: number) => [number, number];
}

/** How far one woven line swings at this point, from -1 to 1. */
const swing = (petals: number, around: number, offset: number) =>
  0.75 * Math.sin(petals * around + offset) + 0.25 * Math.sin(petals * 2 * around - offset);

/** Draws one ring of fine woven lines, like the pattern on a banknote. */
export function drawRing(context: CanvasRenderingContext2D, { x, y, radius, wave, petals, angle, points = 300, bend }: Ring) {
  for (let line = 0; line < LINES; line++) {
    const offset = (line / LINES) * TURN;
    context.beginPath();
    for (let point = 0; point <= points; point++) {
      const around = (point / points) * TURN;
      const distance = radius + wave * swing(petals, around, offset);
      const lineX = x + Math.cos(around + angle) * distance;
      const lineY = y + Math.sin(around + angle) * distance;
      const [toX, toY] = bend ? bend(lineX, lineY) : [lineX, lineY];
      if (point === 0) context.moveTo(toX, toY);
      else context.lineTo(toX, toY);
    }
    context.stroke();
  }
}

const toPath = (points: [number, number][]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
const eachLine = (draw: (offset: number) => [number, number][]) =>
  Array.from({ length: LINES }, (_, line) => toPath(draw((line / LINES) * TURN))).join('');

/** The same ring as an SVG path, which stays sharp on paper. */
export function ringPath({ x, y, radius, wave, petals }: Pick<Ring, 'x' | 'y' | 'radius' | 'wave' | 'petals'>) {
  return eachLine((offset) => Array.from({ length: 421 }, (_, point) => {
    const around = (point / 420) * TURN;
    const distance = radius + wave * swing(petals, around, offset);
    return [x + Math.cos(around) * distance, y + Math.sin(around) * distance];
  }));
}

/** The same weave as a straight strip. */
export function stripPath(width: number, height: number, petals: number) {
  return eachLine((offset) => Array.from({ length: width + 1 }, (_, x) =>
    [x, height / 2 + height * 0.46 * swing(petals, (x / width) * TURN, offset)]));
}

/** Matches the canvas to its size on screen, then clears it. Returns that size. */
export function prepareCanvas(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) {
  const { clientWidth: width, clientHeight: height } = canvas;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  return { width, height };
}
