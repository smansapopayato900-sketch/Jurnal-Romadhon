import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool } from 'lucide-react';
import { isValidSvgSignaturePath, Point, strokesToSvgPath } from '../../lib/signature';
import { Button } from '../ui/Button';

interface SignaturePadProps {
  value: string | null;
  onChange: (svgPath: string | null) => void;
  required?: boolean;
}

export function SignaturePad({ value, onChange, required = false }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [editing, setEditing] = useState(!isValidSvgSignaturePath(value));

  useEffect(() => {
    if (isValidSvgSignaturePath(value)) {
      setEditing(false);
    }
  }, [value]);

  const redrawCanvas = (allStrokes: Point[][]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0A3D4D';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of allStrokes) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i].x, stroke[i].y);
      }
      if (stroke.length === 1) {
        ctx.lineTo(stroke[0].x + 0.5, stroke[0].y);
      }
      ctx.stroke();
    }
  };

  const getPointerPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPointerPoint(e);
    const next = [...strokes, [pt]];
    setStrokes(next);
    setIsDrawing(true);
    redrawCanvas(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = getPointerPoint(e);
    setStrokes((prev) => {
      if (prev.length === 0) return [[pt]];
      const copy = [...prev];
      copy[copy.length - 1] = [...copy[copy.length - 1], pt];
      redrawCanvas(copy);
      return copy;
    });
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const handleReset = () => {
    setStrokes([]);
    redrawCanvas([]);
    onChange(null);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) return;
    const svgPath = strokesToSvgPath(strokes, canvas.width, canvas.height);
    if (!isValidSvgSignaturePath(svgPath)) return;
    onChange(svgPath);
    setEditing(false);
  };

  const byteSize = value ? new Blob([value]).size : 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#0A3D4D]">
          Tanda Tangan Imam {required ? '(Wajib)' : '(Opsional)'}
        </span>
        {value && (
          <span className="text-xs font-bold text-[#0B5D47] tabular-nums">
            Tersimpan ({(byteSize / 1024).toFixed(2)} KB SVG)
          </span>
        )}
      </div>

      {!editing && isValidSvgSignaturePath(value) ? (
        <div className="rounded-[24px] clay-in p-4 flex flex-col gap-3">
          <svg
            viewBox="0 0 300 120"
            className="w-full h-28 bg-[#F4FDFE] rounded-[18px] p-2"
            aria-label="Pratinjau tanda tangan imam"
          >
            <path
              d={value ?? ''}
              fill="none"
              stroke="#0A3D4D"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="flex justify-end">
            <Button
              variant="surface"
              size="sm"
              onClick={() => {
                setStrokes([]);
                onChange(null);
                setEditing(true);
              }}
              leftIcon={<PenTool className="w-4 h-4" aria-hidden="true" />}
            >
              Coret Ulang
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-[24px] clay-in p-3 flex flex-col gap-3">
          <div className="relative rounded-[18px] bg-[#F4FDFE] overflow-hidden border border-[#0A3D4D]/10">
            <canvas
              ref={canvasRef}
              width={480}
              height={192}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-36 touch-none cursor-crosshair block"
              aria-label="Area tanda tangan imam"
            />
            {strokes.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-semibold text-[#3F6B78]">
                Minta imam mencoretkan tanda tangan di sini
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              leftIcon={<Eraser className="w-4 h-4" aria-hidden="true" />}
            >
              Ulangi
            </Button>
            <Button
              variant="cyan"
              size="sm"
              disabled={strokes.length === 0}
              onClick={handleSave}
              leftIcon={<Check className="w-4 h-4" aria-hidden="true" />}
            >
              Simpan Tanda Tangan
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
