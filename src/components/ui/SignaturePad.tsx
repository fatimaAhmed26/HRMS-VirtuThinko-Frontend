// A box to draw a signature with a mouse, pen or finger. It gives back a PNG data URL, or '' once cleared.
import clsx from 'clsx';
import { useEffect, useRef, type PointerEvent } from 'react';
import { Button } from './Button';

const WIDTH = 600;
const HEIGHT = 180;

export function SignaturePad({ value, onChange, disabled = false }: {
  value: string;
  onChange: (dataUrl: string) => void;
  disabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);

  // Start on a white sheet, and redraw the saved signature if there is one (only on mount: the pad is the source after that)
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (value) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, WIDTH, HEIGHT);
      img.src = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // canvas pixels, so the stroke stays right when the canvas is scaled on screen
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height };
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    lastPoint.current = point(e);
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !lastPoint.current) return;
    const ctx = canvasRef.current!.getContext('2d')!;
    const p = point(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastPoint.current = p;
  }

  // Each finished stroke hands the whole drawing up, so the form always holds the current signature
  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    lastPoint.current = null;
    onChange(canvasRef.current!.toDataURL('image/png'));
  }

  function clear() {
    const ctx = canvasRef.current!.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    onChange('');
  }

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={WIDTH}
        height={HEIGHT}
        aria-label="Signature box"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
        className={clsx('w-full touch-none rounded-lg border bg-white', value ? 'border-slate-300' : 'border-dashed border-slate-400', disabled && 'opacity-60')}
      />
      <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
        <span>{value ? 'Signed' : 'Sign inside the box with your mouse, pen or finger'}</span>
        <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" onClick={clear} disabled={disabled}>Clear</Button>
      </div>
    </div>
  );
}
