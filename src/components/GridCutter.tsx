import { useState, useRef, useCallback } from 'react';
import { Grid3x3, Crop, RotateCcw, Check } from 'lucide-react';

interface GridCutterProps {
  imageData: string;
  onComplete: (crops: string[]) => void;
  onCancel: () => void;
}

export function GridCutter({ imageData, onComplete, onCancel }: GridCutterProps) {
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(3);
  const [previewCrops, setPreviewCrops] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const extractCrops = useCallback(() => {
    if (!imageRef.current || !canvasRef.current) return [];

    const img = imageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    const crops: string[] = [];
    const cellW = img.naturalWidth / cols;
    const cellH = img.naturalHeight / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        canvas.width = cellW;
        canvas.height = cellH;
        ctx.drawImage(
          img,
          c * cellW, r * cellH, cellW, cellH,
          0, 0, cellW, cellH
        );
        crops.push(canvas.toDataURL('image/jpeg', 0.85));
      }
    }

    return crops;
  }, [rows, cols]);

  const handleConfirm = () => {
    const crops = extractCrops();
    onComplete(crops);
  };

  return (
    <div className="grid-cutter">
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      <img
        ref={imageRef}
        src={imageData}
        alt="待分割图片"
        onLoad={() => setPreviewCrops(true)}
        className="cutter-image"
      />

      {previewCrops && (
        <>
          <div
            className="crop-overlay"
            style={{
              backgroundImage: `
                repeating-linear-gradient(
                  0deg,
                  transparent,
                  transparent calc(100% / ${rows} - 1px),
                  rgba(192, 132, 252, 0.5) calc(100% / ${rows} - 1px),
                  rgba(192, 132, 252, 0.5) calc(100% / ${rows})
                ),
                repeating-linear-gradient(
                  90deg,
                  transparent,
                  transparent calc(100% / ${cols} - 1px),
                  rgba(192, 132, 252, 0.5) calc(100% / ${cols} - 1px),
                  rgba(192, 132, 252, 0.5) calc(100% / ${cols})
                )
              `,
            }}
          />
        </>
      )}

      <div className="cutter-controls">
        <div className="grid-inputs">
          <div className="grid-input-group">
            <label>
              <Grid3x3 size={14} />
              行数
            </label>
            <div className="stepper">
              <button onClick={() => setRows(Math.max(1, rows - 1))}>-</button>
              <span>{rows}</span>
              <button onClick={() => setRows(Math.min(6, rows + 1))}>+</button>
            </div>
          </div>
          <div className="grid-input-group">
            <label>
              <Grid3x3 size={14} />
              列数
            </label>
            <div className="stepper">
              <button onClick={() => setCols(Math.max(1, cols - 1))}>-</button>
              <span>{cols}</span>
              <button onClick={() => setCols(Math.min(6, cols + 1))}>+</button>
            </div>
          </div>
        </div>

        <div className="crop-preview-count">
          共 {rows * cols} 个物品
        </div>

        <div className="cutter-actions">
          <button className="cutter-btn cancel" onClick={onCancel}>
            <RotateCcw size={16} />
            取消
          </button>
          <button className="cutter-btn confirm" onClick={handleConfirm}>
            <Check size={16} />
            确认分割
          </button>
        </div>
      </div>
    </div>
  );
}
