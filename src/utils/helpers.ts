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
 * 从一张大图中自动检测并切割出多个棱石/卡片
 *
 * 双策略检测（针对米色/灰色/粉色背景的真实场景）：
 *  - 主策略：用更大邻域(11x11)的局部对比来找物体 —— 不依赖背景色
 *  - 兜底策略：网格分割（把图按 4-6 等分，把有足够"变化"的格子合并为单个物区域
 */
export async function autoSplitHeartShapes(imageData: string): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // Step 1: 缩小到 800px 分析
      const maxDim = 800;
      let w = img.width;
      let h = img.height;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      w = Math.round(w * scale);
      h = Math.round(h * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve([imageData]); return; }
      ctx.drawImage(img, 0, 0, w, h);
      const imageDataObj = ctx.getImageData(0, 0, w, h);
      const data = imageDataObj.data;
      const totalPixels = w * h;

      // ===== Step 2: 计算 "局部对比量" 图（更大邻域）
      const contrast: Float32Array = new Float32Array(totalPixels);
      const kernel = 5; // 11x11 邻域
      for (let y = kernel; y < h - kernel; y++) {
        for (let x = kernel; x < w - kernel; x++) {
          const ci = (y * w + x) * 4;
          const cr = data[ci], cg = data[ci + 1], cb = data[ci + 2];
          let maxDiff = 0;
          let sumDiff = 0;
          let cnt = 0;
          for (let dy2 = -kernel; dy2 <= kernel; dy2 += 2) {
            for (let dx2 = -kernel; dx2 <= kernel; dx2 += 2) {
              if (dx2 === 0 && dy2 === 0) continue;
              const ni = ((y + dy2) * w + (x + dx2)) * 4;
              const dr = cr - data[ni], dg = cg - data[ni + 1], db = cb - data[ni + 2];
              const diff = Math.sqrt(dr * dr + dg * dg + db * db);
              if (diff > maxDiff) maxDiff = diff;
              sumDiff += diff;
              cnt++;
            }
          }
          contrast[y * w + x] = Math.max(maxDiff * 0.6, (sumDiff / Math.max(1, cnt)) * 0.4);
        }
      }

      // ===== Step 3: 找"有足够对比量"的连通域
      const sortedContrastVals: number[] = [];
      for (let i = 0; i < totalPixels; i++) if (contrast[i] > 0) sortedContrastVals.push(contrast[i]);
      sortedContrastVals.sort((a, b) => a - b);
      let medianContrast = 15;
      if (sortedContrastVals.length > 0) {
        medianContrast = sortedContrastVals[Math.floor(sortedContrastVals.length * 0.5)];
      }
      const fgThresh = Math.max(8, medianContrast * 0.8);

      const fg: Uint8Array = new Uint8Array(totalPixels);
      for (let i = 0; i < totalPixels; i++) {
        if (contrast[i] > fgThresh) fg[i] = 1;
      }

      // 轻度膨胀
      const fg2: Uint8Array = new Uint8Array(totalPixels);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          if (fg[y * w + x] === 1) { fg2[y * w + x] = 1; continue; }
          let ngCount = 0;
          for (let dy2 = -1; dy2 <= 1; dy2++)
            for (let dx2 = -1; dx2 <= 1; dx2++) {
              if (dx2 === 0 && dy2 === 0) continue;
              if (fg[(y + dy2) * w + (x + dx2)] === 1) ngCount++;
            }
          if (ngCount >= 3) fg2[y * w + x] = 1;
        }
      }

      // ===== Step 4: 连通域（BFS）
      const visited = new Uint8Array(totalPixels);
      const regions: { x0: number; y0: number; x1: number; y1: number; area: number; cx: number; cy: number; }[] = [];
      const queue: number[] = [];
      const dxOff = [1, -1, 0, 0, 1, 1, -1, -1];
      const dyOff = [0, 0, 1, -1, 1, -1, 1, -1];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (visited[idx] || fg2[idx] === 0) continue;
          queue.length = 0; queue.push(idx); visited[idx] = 1;
          let minX = x, maxX = x, minY = y, maxY = y, area = 0, sumX = 0, sumY = 0;
          while (queue.length > 0) {
            const cur = queue.pop()!;
            const cy3 = Math.floor(cur / w);
            const cx3 = cur - cy3 * w;
            area++; sumX += cx3; sumY += cy3;
            if (cx3 < minX) minX = cx3;
            if (cx3 > maxX) maxX = cx3;
            if (cy3 < minY) minY = cy3;
            if (cy3 > maxY) maxY = cy3;
            for (let k = 0; k < 8; k++) {
              const nx = cx3 + dxOff[k]; const ny = cy3 + dyOff[k];
              if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
              const ni = ny * w + nx;
              if (!visited[ni] && fg2[ni] === 1) { visited[ni] = 1; queue.push(ni); }
            }
          }
          regions.push({ x0: minX, y0: minY, x1: maxX, y1: maxY, area, cx: sumX / area, cy: sumY / area });
        }
      }

      // ===== Step 5: 过滤
      const minArea = Math.max(300, totalPixels * 0.0015);
      const maxArea = totalPixels * 0.25;
      let filteredRegions = regions.filter((r) => {
        if (r.area < minArea || r.area > maxArea) return false;
        const rw = r.x1 - r.x0;
        const rh = r.y1 - r.y0;
        if (rw === 0 || rh === 0) return false;
        const aspect = rw / rh;
        if (aspect < 0.3 || aspect > 3.0) return false;
        const fillRatio = r.area / (rw * rh);
        if (fillRatio < 0.05) return false;
        return true;
      });

      // ===== Step 6: 如果主策略检测太少 (< 2)，用网格分割兜底
      if (filteredRegions.length < 2) {
        const gridResults: { x0: number; y0: number; x1: number; y1: number; area: number; cx: number; cy: number; }[][] = [];

        for (const gridN of [4, 5, 6]) {
          const gw = Math.floor(w / gridN);
          const gh = Math.floor(h / gridN);
          const grid: { x0: number; y0: number; x1: number; y1: number; area: number; cx: number; cy: number; }[] = [];
          for (let gy = 0; gy < gridN; gy++) {
            for (let gx = 0; gx < gridN; gx++) {
              const gx0 = gx * gw;
              const gy0 = gy * gh;
              const gx1 = Math.min(w, gx0 + gw);
              const gy1 = Math.min(h, gy0 + gh);
              let cellSum = 0;
              let cellCnt = 0;
              for (let y = gy0; y < gy1; y += 3) {
                for (let x = gx0; x < gx1; x += 3) {
                  cellSum += contrast[y * w + x];
                  cellCnt++;
                }
              }
              const cellAvg = cellSum / Math.max(1, cellCnt);
              if (cellAvg > medianContrast * 0.7) {
                grid.push({
                  x0: gx0, y0: gy0, x1: gx1, y1: gy1,
                  area: (gx1 - gx0) * (gy1 - gy0),
                  cx: (gx0 + gx1) / 2, cy: (gy0 + gy1) / 2,
                });
              }
            }
          }
          gridResults.push(grid);
        }
        const bestGrid = gridResults.reduce((best, cur) => (cur.length > best.length ? cur : best), gridResults[0]);

        if (bestGrid.length > 0) {
          const merged: { x0: number; y0: number; x1: number; y1: number; area: number; cx: number; cy: number; }[] = [];
          const usedCell = new Uint8Array(bestGrid.length);
          for (let i = 0; i < bestGrid.length; i++) {
            if (usedCell[i]) continue;
            let mergedReg = { ...bestGrid[i] };
            usedCell[i] = 1;
            let changed = true;
            while (changed) {
              changed = false;
              for (let j = 0; j < bestGrid.length; j++) {
                if (usedCell[j]) continue;
                const other = bestGrid[j];
                const dx = Math.max(mergedReg.x0, other.x0) - Math.min(mergedReg.x1, other.x1);
                const dy = Math.max(mergedReg.y0, other.y0) - Math.min(mergedReg.y1, other.y1);
                if (dx <= 0 && dy <= 0) {
                  mergedReg.x0 = Math.min(mergedReg.x0, other.x0);
                  mergedReg.y0 = Math.min(mergedReg.y0, other.y0);
                  mergedReg.x1 = Math.max(mergedReg.x1, other.x1);
                  mergedReg.y1 = Math.max(mergedReg.y1, other.y1);
                  mergedReg.area = (mergedReg.x1 - mergedReg.x0) * (mergedReg.y1 - mergedReg.y0);
                  mergedReg.cx = (mergedReg.x0 + mergedReg.x1) / 2;
                  mergedReg.cy = (mergedReg.y0 + mergedReg.y1) / 2;
                  usedCell[j] = 1;
                  changed = true;
                }
              }
            }
            merged.push(mergedReg);
          }
          filteredRegions = merged;
        }
      }

      // ===== Step 7: 如果还是太少 (< 2)，返回整张图
      if (filteredRegions.length < 2) {
        resolve([imageData]);
        return;
      }

      // 排序：从上到下，从左到右
      filteredRegions.sort((a, b) => {
        const ah = a.y1 - a.y0;
        if (Math.abs(a.cy - b.cy) > ah * 0.6) return a.cy - b.cy;
        return a.cx - b.cx;
      });

      // ===== Step 8: 裁剪（减小 padding 到 10%）
      const crops: string[] = [];
      const scaleX = img.width / w;
      const scaleY = img.height / h;
      const outCanvas = document.createElement('canvas');
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) { resolve([imageData]); return; }
      for (const r of filteredRegions) {
        const regionW = r.x1 - r.x0;
        const regionH = r.y1 - r.y0;
        const padX = Math.max(8, Math.floor(regionW * 0.10));
        const padY = Math.max(8, Math.floor(regionH * 0.10));
        const x0 = Math.max(0, r.x0 - padX);
        const y0 = Math.max(0, r.y0 - padY);
        const x1 = Math.min(w, r.x1 + padX);
        const y1 = Math.min(h, r.y1 + padY);
        const cropW = x1 - x0;
        const cropH = y1 - y0;
        outCanvas.width = cropW;
        outCanvas.height = cropH;
        outCtx.drawImage(img, x0 * scaleX, y0 * scaleY, cropW * scaleX, cropH * scaleY, 0, 0, cropW, cropH);
        crops.push(outCanvas.toDataURL('image/png'));
      }
      resolve(crops);
    };
    img.onerror = () => resolve([imageData]);
    img.src = imageData;
  });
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
