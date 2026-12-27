import { useRef, type PointerEvent } from 'react';
import { Button } from './Button';

interface SignaturePadProps {
  /** An SVG path on a 600 by 200 area. */
  value: string;
  onChange: (path: string) => void;
  /** Called when the pen is lifted. Anything that could move the box has to wait for this. */
  onStrokeEnd: () => void;
}

/** A box to sign in with a finger, a pen or the mouse. */
export function SignaturePad({ value, onChange, onStrokeEnd }: SignaturePadProps) {
  const path = useRef('');
  const isDrawing = useRef(false);
  /** Where the box was when the pen came down. If the page moves during a stroke, the stroke keeps its shape. */
  const box = useRef(new DOMRect());

  const addPoint = (event: PointerEvent<SVGSVGElement>, command: 'M' | 'L') => {
    const { left, top, width, height } = box.current;
    const x = Math.round(Math.min(600, Math.max(0, ((event.clientX - left) / width) * 600)));
    const y = Math.round(Math.min(200, Math.max(0, ((event.clientY - top) / height) * 200)));
    path.current += `${command}${x} ${y}`;
    onChange(path.current);
  };

  const endStroke = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    onStrokeEnd();
  };

  return (
    <div>
      <svg
        viewBox="0 0 600 200"
        role="img"
        aria-label={value ? 'Your drawn signature' : 'Empty box for your signature'}
        className="signature-drawing block aspect-[3/1] h-auto! w-full cursor-crosshair touch-none rounded-xl border border-gray-300 bg-white"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          isDrawing.current = true;
          box.current = event.currentTarget.getBoundingClientRect();
          // Cleared from outside, or a new stroke on what is there.
          path.current = value;
          addPoint(event, 'M');
        }}
        onPointerMove={(event) => isDrawing.current && addPoint(event, 'L')}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
      >
        <line x1="30" x2="570" y1="160" y2="160" stroke="#d1d5db" strokeWidth="1.5" />
        <path d={value} />
      </svg>
      <div className="mt-2 flex items-center justify-between text-sm text-quiet">
        <p>Sign with your finger, a pen or the mouse.</p>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')} disabled={!value}>Clear</Button>
      </div>
    </div>
  );
}
