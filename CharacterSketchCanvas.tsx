import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, Paintbrush, RotateCcw, Trash2 } from 'lucide-react';
import { compressSketchCanvas } from '../utils/imageUtils';

interface CharacterSketchCanvasProps {
  initialImage?: string;
  onApply: (dataUrl: string) => void;
  onCancel: () => void;
}

const CANVAS_SIZE = 360;
const PAPER_BG = '#FAF7F2';

const BRUSH_COLORS = [
  { hex: '#2C241E', bgClass: 'bg-[#2C241E]', label: 'Tinta Gelap' },
  { hex: '#7A5C43', bgClass: 'bg-[#7A5C43]', label: 'Cokelat Hangat' },
  { hex: '#4E6B50', bgClass: 'bg-[#4E6B50]', label: 'Hijau Sage' },
  { hex: '#B65D4C', bgClass: 'bg-[#B65D4C]', label: 'Terakota' },
  { hex: '#C48F3D', bgClass: 'bg-[#C48F3D]', label: 'Kuning Oker' },
  { hex: '#3E566E', bgClass: 'bg-[#3E566E]', label: 'Biru Senja' },
] as const;

const BRUSH_SIZES = [
  { value: 3, label: 'Tipis' },
  { value: 7, label: 'Sedang' },
  { value: 14, label: 'Tebal' },
] as const;

export const CharacterSketchCanvas: React.FC<CharacterSketchCanvasProps> = ({
  initialImage,
  onApply,
  onCancel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<ImageData[]>([]);

  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [color, setColor] = useState<string>(BRUSH_COLORS[0].hex);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1].value);
  const [canUndo, setCanUndo] = useState(false);
  const [sketchError, setSketchError] = useState<string | null>(null);

  function fillPaper(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.restore();
  }

  function pushSnapshot() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const snapshot = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    historyRef.current = [...historyRef.current.slice(-14), snapshot];
    setCanUndo(historyRef.current.length > 0);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    fillPaper(ctx);
    historyRef.current = [];
    setCanUndo(false);

    if (initialImage) {
      const img = new Image();
      img.onload = () => {
        fillPaper(ctx);
        const scale = Math.min(CANVAS_SIZE / img.width, CANVAS_SIZE / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (CANVAS_SIZE - drawW) / 2;
        const dy = (CANVAS_SIZE - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      };
      img.src = initialImage;
    }
  }, [initialImage]);

  function getCanvasCoords(e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    pushSnapshot();
    drawingRef.current = true;
    const pt = getCanvasCoords(e);
    lastPointRef.current = pt;

    ctx.save();
    ctx.fillStyle = tool === 'eraser' ? PAPER_BG : color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, (tool === 'eraser' ? brushSize * 1.6 : brushSize) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx || !lastPointRef.current) return;

    const pt = getCanvasCoords(e);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tool === 'eraser' ? PAPER_BG : color;
    ctx.lineWidth = tool === 'eraser' ? brushSize * 1.6 : brushSize;
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    lastPointRef.current = pt;
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors when pointer already left
    }
  }

  function handleUndo() {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    ctx.putImageData(prev, 0, 0);
    setCanUndo(historyRef.current.length > 0);
  }

  function handleClear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushSnapshot();
    fillPaper(ctx);
  }

  function handleSaveSketch() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSketchError(null);
    try {
      const dataUrl = compressSketchCanvas(canvas);
      onApply(dataUrl);
    } catch (err) {
      setSketchError(err instanceof Error ? err.message : 'Gagal menyimpan sketsa.');
    }
  }

  return (
    <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-3.5 space-y-3">
      {/* Alat & Aksi */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('brush')}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              tool === 'brush'
                ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242]'
                : 'bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9]'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            <span>Kuas</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              tool === 'eraser'
                ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242]'
                : 'bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9]'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUndo}
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#615165] dark:text-[#F9F2F4] flex items-center gap-1 disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Urungkan</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Bersihkan</span>
          </button>
        </div>
      </div>

      {/* Warna & Ukuran Kuas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2" role="group" aria-label="Pilih warna kuas">
          {BRUSH_COLORS.map((swatch) => {
            const selected = tool === 'brush' && color === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => {
                  setColor(swatch.hex);
                  setTool('brush');
                }}
                aria-label={`Warna ${swatch.label}`}
                title={swatch.label}
                className={`w-8 h-8 rounded-full border-2 transition-transform ${swatch.bgClass} ${
                  selected
                    ? 'border-[#FDADB3] dark:border-[#FDADB3] scale-110 ring-2 ring-[#FDADB3]/55 dark:ring-[#FDADB3]/35'
                    : 'border-[#EAD2D6] dark:border-[#614F66]'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5E5E8] dark:bg-[#342937]">
          {BRUSH_SIZES.map((sz) => (
            <button
              key={sz.value}
              type="button"
              onClick={() => setBrushSize(sz.value)}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                brushSize === sz.value
                  ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                  : 'text-[#615165] dark:text-[#DDD0D9]'
              }`}
            >
              {sz.label}
            </button>
          ))}
        </div>
      </div>

      {/* Kanvas Sentuh & Mouse */}
      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full max-w-[300px] aspect-square rounded-2xl border border-[#D68A96] dark:border-[#614F66] bg-[#FAF7F2] cursor-crosshair touch-none shadow-xs"
        />
      </div>

      {sketchError && (
        <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{sketchError}</p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66]">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#615165] dark:text-[#DDD0D9] hover:bg-[#FFF9FA] dark:hover:bg-[#56455A]"
        >
          Tutup Kanvas
        </button>
        <button
          type="button"
          onClick={handleSaveSketch}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-1.5"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Pakai Sketsa Ini</span>
        </button>
      </div>
    </div>
  );
};
