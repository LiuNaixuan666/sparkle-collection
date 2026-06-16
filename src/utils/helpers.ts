import { ItemImage, ImageSide, ClarityStatus } from '../types';

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 8);
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function truncateText(text: string, maxLength: number): string {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '...';
}

/**
 * 不压缩地读取图片（保留原始清晰度，便于后续识别代码）
 * 只在需要显示时压缩，识别/入库都用原图
 */
export function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * 把图片压缩成较小版本用于快速显示
 * 原图用于识别和保存
 */
export function makeThumbnail(imageData: string, maxSize = 600, quality = 0.85): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageData);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(imageData);
    img.src = imageData;
  });
}

/**
 * 分析图片的清晰度（方差-based Laplacian 近似）
 * 返回 0~1，值越高越清晰
 */
export function detectClarity(imageData: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 150;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(0.5);
        return;
      }
      const cropX = Math.max(0, img.width * 0.1);
      const cropY = Math.max(0, img.height * 0.5);
      const cropW = img.width * 0.8;
      const cropH = img.height * 0.5;
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      const gray: number[] = [];
      for (let i = 0; i < data.length; i += 4) {
        gray.push((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255);
      }

      let mean = 0;
      for (const v of gray) mean += v;
      mean /= gray.length;

      let variance = 0;
      for (const v of gray) variance += (v - mean) * (v - mean);
      variance /= gray.length;

      const score = Math.min(1, variance * 50);
      resolve(score);
    };
    img.onerror = () => resolve(0.3);
    img.src = imageData;
  });
}

export function clarityScoreToStatus(score: number): ClarityStatus {
  return score >= 0.35 ? 'clear' : 'unclear';
}

/**
 * 检测图片的正反面
 */
export function detectSide(imageData: string): Promise<ImageSide> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = 220;
      const h = Math.round((img.height / img.width) * w);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve('front');
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;

      let edgeCount = 0;
      const colorBuckets: Record<string, number> = {};

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const right = data[i + 4];
          const bottom = data[((y + 1) * w + x) * 4];
          const bright = (r + g + b) / 3;
          const rightBright = (right + data[i + 5] + data[i + 6]) / 3;
          const bottomBright = (bottom + data[((y + 1) * w + x) + 1] + data[((y + 1) * w + x) + 2]) / 3;
          if (Math.abs(bright - rightBright) > 15 || Math.abs(bright - bottomBright) > 15) {
            edgeCount++;
          }
          const bucket = `${Math.floor(r / 48)}-${Math.floor(g / 48)}-${Math.floor(b / 48)}`;
          colorBuckets[bucket] = (colorBuckets[bucket] || 0) + 1;
        }
      }
      const totalPixels = w * h;
      const edgeDensity = edgeCount / totalPixels;
      const maxBucket = Math.max(...Object.values(colorBuckets));
      const colorDominance = maxBucket / totalPixels;

      const frontScore = edgeDensity * 3 + (1 - colorDominance) * 2;
      const backScore = colorDominance * 2 + (1 - edgeDensity);

      resolve(frontScore >= backScore ? 'front' : 'back');
    };
    img.onerror = () => resolve('front');
    img.src = imageData;
  });
}

export async function assignSideToImage(
  imageData: string,
  existingImages: ItemImage[]
): Promise<{ side: ImageSide; autoDetected: boolean }> {
  const detectedSide = await detectSide(imageData);
  const hasFront = existingImages.some((i) => i.side === 'front' && i.imageData);
  const hasBack = existingImages.some((i) => i.side === 'back' && i.imageData);

  if (!hasFront && !hasBack) return { side: detectedSide, autoDetected: true };
  if (!hasFront) return { side: 'front', autoDetected: true };
  if (!hasBack) return { side: 'back', autoDetected: true };
  return { side: detectedSide, autoDetected: true };
}

/**
 * 尝试从图片中识别棱石代码（格式：数字-数字，如 11-045）
 */
export async function recognizePrismCode(imageData: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 300;
      const ratio = img.height / img.width;
      const targetH = Math.round(targetW * ratio);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(''); return; }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const bottomY = Math.floor(targetH * 0.65);
      const cropH = targetH - bottomY;
      const imgData = ctx.getImageData(0, bottomY, targetW, cropH);

      const w = imgData.width;
      const h = imgData.height;
      const data = imgData.data;

      let totalBright = 0;
      for (let i = 0; i < data.length; i += 4) {
        totalBright += (data[i] + data[i + 1] + data[i + 2]) / 3;
      }
      const avgBright = totalBright / (w * h);
      const threshold = avgBright < 128 ? 140 : 100;
      const textIsDark = avgBright > 128;

      const binary: boolean[] = [];
      for (let i = 0; i < data.length; i += 4) {
        const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (textIsDark) binary.push(brightness < threshold);
        else binary.push(brightness > threshold);
      }

      const rowSums: number[] = [];
      for (let y = 0; y < h; y++) {
        let count = 0;
        for (let x = 0; x < w; x++) if (binary[y * w + x]) count++;
        rowSums.push(count);
      }
      const maxRow = Math.max(...rowSums);
      if (maxRow < w * 0.08) { resolve(''); return; }

      const textRowThreshold = maxRow * 0.35;
      let bestRowStart = -1, bestRowEnd = -1, bestLen = 0;
      let curStart = -1;
      for (let y = 0; y < h; y++) {
        if (rowSums[y] > textRowThreshold) {
          if (curStart === -1) curStart = y;
        } else {
          if (curStart !== -1) {
            const len = y - curStart;
            if (len > bestLen) { bestLen = len; bestRowStart = curStart; bestRowEnd = y; }
            curStart = -1;
          }
        }
      }
      if (curStart !== -1) {
        const len = h - curStart;
        if (len > bestLen) { bestLen = len; bestRowStart = curStart; bestRowEnd = h; }
      }
      if (bestRowStart === -1) { resolve(''); return; }

      const colSums: number[] = [];
      for (let x = 0; x < w; x++) {
        let count = 0;
        for (let y = bestRowStart; y < bestRowEnd; y++) if (binary[y * w + x]) count++;
        colSums.push(count);
      }

      const rowH = bestRowEnd - bestRowStart;
      const colThresh = rowH * 0.2;
      const segments: { start: number; end: number; height: number }[] = [];
      for (let x = 0; x < w; x++) {
        if (colSums[x] > colThresh) {
          let end = x;
          while (end < w && colSums[end] > colThresh * 0.4) end++;
          let segMax = 0;
          for (let i = x; i < end; i++) if (colSums[i] > segMax) segMax = colSums[i];
          segments.push({ start: x, end, height: segMax });
          x = end;
        }
      }

      const avgWidth = segments.reduce((s, seg) => s + (seg.end - seg.start), 0) / Math.max(1, segments.length);
      for (const seg of segments) {
        const segW = seg.end - seg.start;
        const ratioSeg = segW / Math.max(1, avgWidth);
        if (ratioSeg >= 0.2 && ratioSeg <= 0.8 && segW >= 3 && segW <= rowH * 0.8) {
          const leftSegs = segments.filter((s) => s.end < seg.start && s.end - s.start > segW * 0.5);
          const rightSegs = segments.filter((s) => s.start > seg.end && s.end - s.start > segW * 0.5);
          if (leftSegs.length >= 1 && rightSegs.length >= 1) {
            resolve(`${'?'.repeat(Math.min(3, leftSegs.length))}-${'?'.repeat(Math.min(4, rightSegs.length))}`);
            return;
          }
        }
      }
      resolve('');
    };
    img.onerror = () => resolve('');
    img.src = imageData;
  });
}

/**
 * 辅助函数：在列投影中计数"数字间隙" → 估计数字个数
 */
function countDigitGaps(colSums: number[], threshold: number): number {
  if (colSums.length === 0) return 0;
  let inDigit = colSums[0] > threshold;
  let transitions = inDigit ? 1 : 0;
  for (let i = 1; i < colSums.length; i++) {
    const isDigit = colSums[i] > threshold;
    if (isDigit && !inDigit) transitions++;
    inDigit = isDigit;
  }
  return transitions;
}

/**
 * 围绕指定坐标裁剪一个正方形区域（用于"点击标记"模式）
 * @param imageData 原图
 * @param relX 点击点 X 坐标（0~1 的相对坐标）
 * @param relY 点击点 Y 坐标（0~1 的相对坐标）
 * @param relSize 裁剪框大小（0~1 的相对值，即占图片短边的比例）
 */
export function cropRegionAt(imageData: string, relX: number, relY: number, relSize: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.width;
      const h = img.height;
      // 以图片短边为基准计算裁剪尺寸
      const shortSide = Math.min(w, h);
      const size = Math.round(relSize * shortSide);
      const half = size / 2;
      const cx = relX * w;
      const cy = relY * h;

      // 裁剪区域，不超出图片边界
      const x0 = Math.max(0, Math.round(cx - half));
      const y0 = Math.max(0, Math.round(cy - half));
      const cropW = Math.min(size, w - x0);
      const cropH = Math.min(size, h - y0);

      const canvas = document.createElement('canvas');
      canvas.width = cropW;
      canvas.height = cropH;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(imageData); return; }
      ctx.drawImage(img, x0, y0, cropW, cropH, 0, 0, cropW, cropH);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(imageData);
    img.src = imageData;
  });
}

/**
 * 保留 autoSplitHeartShapes 用于兼容，但实际上改用"用户点击"模式
 * 此函数现在仅返回整张图（由上层 ScanPage 负责让用户标记）
 */
export async function autoSplitHeartShapes(imageData: string): Promise<string[]> {
  return [imageData];
}

/**
 * 把物品图像裁剪并矫正为正立的心形
 */
export async function cropToSquare(imageData: string, size = 480): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageData);
        return;
      }
      const scale = Math.max(size / img.width, size / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const x = (size - drawW) / 2;
      const y = (size - drawH) / 2;
      ctx.drawImage(img, x, y, drawW, drawH);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(imageData);
    img.src = imageData;
  });
}

/**
 * 创建一个带心形遮罩的图像：把非心形区域变成透明
 */
export async function applyHeartMask(imageData: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 480;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageData);
        return;
      }
      ctx.clearRect(0, 0, size, size);

      ctx.save();
      ctx.beginPath();
      const cx = size / 2;
      const cy = size / 2;
      const topY = cy - size * 0.35;
      ctx.moveTo(cx, cy + size * 0.42);
      ctx.bezierCurveTo(
        cx - size * 0.55, cy,
        cx - size * 0.45, topY - size * 0.02,
        cx - size * 0.18, topY
      );
      ctx.bezierCurveTo(
        cx - size * 0.02, topY - size * 0.15,
        cx, topY + size * 0.02,
        cx, topY + size * 0.08
      );
      ctx.bezierCurveTo(
        cx, topY + size * 0.02,
        cx + size * 0.02, topY - size * 0.15,
        cx + size * 0.18, topY
      );
      ctx.bezierCurveTo(
        cx + size * 0.45, topY - size * 0.02,
        cx + size * 0.55, cy,
        cx, cy + size * 0.42
      );
      ctx.closePath();
      ctx.clip();

      const scale = Math.max(size / img.width, size / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
      ctx.restore();

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(imageData);
    img.src = imageData;
  });
}

export function swapImageSide(images: ItemImage[], imageId: string): ItemImage[] {
  return images.map((img) =>
    img.id === imageId
      ? { ...img, side: img.side === 'front' ? 'back' : 'front', autoDetected: false }
      : img
  );
}

export function getPrimaryImage(images: ItemImage[]): string | null {
  if (!images || images.length === 0) return null;
  const front = images.find((i) => i.side === 'front' && i.imageData);
  if (front) return front.imageData;
  const any = images.find((i) => i.imageData);
  return any ? any.imageData : null;
}

export function getBackImage(images: ItemImage[]): string | null {
  const back = images.find((i) => i.side === 'back' && i.imageData);
  return back ? back.imageData : null;
}

export function hasFront(images: ItemImage[]): boolean {
  return images.some((i) => i.side === 'front' && i.imageData);
}

export function hasBack(images: ItemImage[]): boolean {
  return images.some((i) => i.side === 'back' && i.imageData);
}

/**
 * 创建一个空的 ItemImage（占位：暂缺）
 */
export function makeEmptyImage(side: ImageSide): ItemImage {
  return {
    id: generateId(),
    imageData: null,
    side,
    autoDetected: false,
  };
}

/**
 * 把代码作为默认显示名
 */
export function getDisplayName(item: { name: string; code: string }): string {
  if (item.name && item.name.trim()) return item.name;
  if (item.code && item.code.trim()) return item.code;
  return '未命名';
}
