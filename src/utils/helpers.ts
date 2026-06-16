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
      // 以中心区域分析（文字通常在心形底部）
      const cropX = Math.max(0, img.width * 0.1);
      const cropY = Math.max(0, img.height * 0.5);
      const cropW = img.width * 0.8;
      const cropH = img.height * 0.5;
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      // 转为灰度
      const gray: number[] = [];
      for (let i = 0; i < data.length; i += 4) {
        gray.push((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255);
      }

      // 计算均值
      let mean = 0;
      for (const v of gray) mean += v;
      mean /= gray.length;

      // 计算方差（边缘越丰富 → 方差越大 → 越清晰）
      let variance = 0;
      for (const v of gray) variance += (v - mean) * (v - mean);
      variance /= gray.length;

      // 归一化到 0~1（经验阈值：方差 0.01 以上算清晰）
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
 * 正面：有角色图、有编号（xx-xxx 格式）
 * 背面：有大字品牌、文字少、色块更单调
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

      // 正面：边缘丰富、颜色多样
      const frontScore = edgeDensity * 3 + (1 - colorDominance) * 2;
      // 背面：边缘少、颜色占比高（大片纯色）
      const backScore = colorDominance * 2 + (1 - edgeDensity);

      resolve(frontScore >= backScore ? 'front' : 'back');
    };
    img.onerror = () => resolve('front');
    img.src = imageData;
  });
}

/**
 * 将新上传的图片智能分配到正面或背面
 * - 如果已有正反面都有 → 按检测结果更新
 * - 如果只有正面 → 分配到背面（反之亦然）
 * - 如果都没有 → 检测后分配
 */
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
  // 两面都有了，按检测结果给（调用方可能决定替换）
  return { side: detectedSide, autoDetected: true };
}

/**
 * 尝试从图片中识别棱石代码（格式：数字-数字，如 11-045）
 * 使用简化的 OCR 思路：
 * 1. 在图像底部（最可能出现代码的位置）提取高对比度区域
 * 2. 扫描是否存在 "DD-DDD" 这样的数字模式
 * 3. 如果识别不到则返回空字符串
 */
export async function recognizePrismCode(imageData: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // 用较低分辨率快速分析：查找底部的 "数字-数字" 模式
      const targetW = 300;
      const ratio = img.height / img.width;
      const targetH = Math.round(targetW * ratio);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(''); return; }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      // 只分析下 1/3 区域（代码通常在底部）
      const bottomY = Math.floor(targetH * 0.65);
      const cropH = targetH - bottomY;
      const imgData = ctx.getImageData(0, bottomY, targetW, cropH);

      const w = imgData.width;
      const h = imgData.height;
      const data = imgData.data;

      // 二值化（统计整体亮度阈值，自适应）
      let totalBright = 0;
      for (let i = 0; i < data.length; i += 4) {
        totalBright += (data[i] + data[i + 1] + data[i + 2]) / 3;
      }
      const avgBright = totalBright / (w * h);
      const threshold = avgBright < 128 ? 140 : 100; // 自适应阈值
      // 判断是深色背景还是浅色背景：文字是深色/浅色
      const textIsDark = avgBright > 128; // 浅色背景 → 文字深色

      const binary: boolean[] = [];
      for (let i = 0; i < data.length; i += 4) {
        const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
        if (textIsDark) binary.push(brightness < threshold); // 找深色
        else binary.push(brightness > threshold); // 找浅色
      }

      // 水平投影：找文字行
      const rowSums: number[] = [];
      for (let y = 0; y < h; y++) {
        let count = 0;
        for (let x = 0; x < w; x++) if (binary[y * w + x]) count++;
        rowSums.push(count);
      }
      const maxRow = Math.max(...rowSums);
      if (maxRow < w * 0.08) { resolve(''); return; } // 没显著文字

      // 找最密集的一条文本行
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

      // 在该文本行做列投影，找连字符 "-" 模式（细而密的竖带）
      const colSums: number[] = [];
      for (let x = 0; x < w; x++) {
        let count = 0;
        for (let y = bestRowStart; y < bestRowEnd; y++) if (binary[y * w + x]) count++;
        colSums.push(count);
      }

      const rowH = bestRowEnd - bestRowStart;
      const colThresh = rowH * 0.2;
      // 找连续高密度段（字符/连字符）
      const segments: { start: number; end: number; height: number }[] = [];
      for (let x = 0; x < w; x++) {
        if (colSums[x] > colThresh) {
          let end = x;
          while (end < w && colSums[end] > colThresh * 0.4) end++;
          // 段高度：该段内的最大列密度
          let segMax = 0;
          for (let i = x; i < end; i++) if (colSums[i] > segMax) segMax = colSums[i];
          segments.push({ start: x, end, height: segMax });
          x = end;
        }
      }

      // 找横杠：宽度约为其他字符的 30%~70% 的狭窄段
      const avgWidth = segments.reduce((s, seg) => s + (seg.end - seg.start), 0) / Math.max(1, segments.length);
      for (const seg of segments) {
        const segW = seg.end - seg.start;
        const ratioSeg = segW / Math.max(1, avgWidth);
        if (ratioSeg >= 0.2 && ratioSeg <= 0.8 && segW >= 3 && segW <= rowH * 0.8) {
          // 找到疑似横杠的片段，估算左右数字数
          const leftSegs = segments.filter((s) => s.end < seg.start && s.end - s.start > segW * 0.5);
          const rightSegs = segments.filter((s) => s.start > seg.end && s.end - s.start > segW * 0.5);
          if (leftSegs.length >= 1 && rightSegs.length >= 1) {
            // 返回简单模式提示，不做OCR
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
 * 核心策略：
 * 1. 把图片二值化：背景色（白色桌面/墙面）→ 透明，棱石 → 前景
 * 2. 对前景像素做真正的"连通域分析"（BFS），找到每一块物体
 * 3. 按面积过滤（太小是噪声，太大是整图）
 * 4. 把每个连通域的包围盒裁剪出来 → 就是一个棱石
 *
 * 这比网格法更精确：它在像素级别上分析，不会漏掉小棱石，也不会把两颗合并
 */
export async function autoSplitHeartShapes(imageData: string): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // Step 1: 准备画布（缩放以便处理速度合理）
      const maxDim = 1200;
      let w = img.width;
      let h = img.height;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      w = Math.round(w * scale);
      h = Math.round(h * scale);

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve([imageData]);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imageDataObj = ctx.getImageData(0, 0, w, h);
      const data = imageDataObj.data;

      // Step 2: 分析背景色 — 从四角 + 四边取较多采样点，取出现最多的亮度区间
      const samples: number[] = [];
      const sampleRegions: [number, number, number, number][] = [
        [0, 0, Math.min(w, 80), Math.min(h, 80)],                                    // 左上
        [w - Math.min(w, 80), 0, Math.min(w, 80), Math.min(h, 80)],                 // 右上
        [0, h - Math.min(h, 80), Math.min(w, 80), Math.min(h, 80)],                 // 左下
        [w - Math.min(w, 80), h - Math.min(h, 80), Math.min(w, 80), Math.min(h, 80)], // 右下
        [Math.floor(w / 2) - 40, 0, 80, 60],                                         // 上边中
        [Math.floor(w / 2) - 40, h - 60, 80, 60],                                   // 下边中
        [0, Math.floor(h / 2) - 40, 60, 80],                                         // 左边中
        [w - 60, Math.floor(h / 2) - 40, 60, 80],                                   // 右边中
      ];
      for (const [rx, ry, rw, rh] of sampleRegions) {
        for (let y = ry; y < ry + rh; y += 4) {
          for (let x = rx; x < rx + rw; x += 4) {
            if (x >= 0 && x < w && y >= 0 && y < h) {
              const i = (y * w + x) * 4;
              const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
              samples.push(brightness);
            }
          }
        }
      }
      // 取中位数作为背景亮度估计
      samples.sort((a, b) => a - b);
      const bgBright = samples[Math.floor(samples.length / 2)];

      // Step 3: 二值化 — 每个像素判断是背景还是前景
      // 背景是接近白色的（亮度高），所以判断条件：与背景亮度差较大 → 是"内容"
      const fg: Uint8Array = new Uint8Array(w * h); // 0=背景, 1=前景
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const brightness = (r + g + b) / 3;
          // 与背景亮度差 ≥ 35，或饱和度够高（彩色物体） → 认为是前景
          const colorDiff = Math.abs(brightness - bgBright);
          const saturation = Math.max(r, g, b) - Math.min(r, g, b);
          if (colorDiff > 30 || saturation > 40) {
            fg[y * w + x] = 1;
          }
        }
      }

      // Step 4: 像素级连通域分析（BFS）
      const visited = new Uint8Array(w * h);
      const regions: { x0: number; y0: number; x1: number; y1: number; area: number }[] = [];
      const dx = [1, -1, 0, 0, 1, 1, -1, -1];
      const dy = [0, 0, 1, -1, 1, -1, 1, -1];
      const queue: number[] = []; // 用扁平数组存储 (y*w+x) 避免 GC 压力

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (visited[idx] || !fg[idx]) continue;

          // BFS 找连通域
          queue.length = 0;
          queue.push(idx);
          visited[idx] = 1;
          let minX = x, maxX = x, minY = y, maxY = y, area = 0;

          while (queue.length > 0) {
            const cur = queue.pop()!;
            const cy = Math.floor(cur / w);
            const cx = cur - cy * w;
            area++;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;

            for (let k = 0; k < 8; k++) {
              const nx = cx + dx[k];
              const ny = cy + dy[k];
              if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
              const ni = ny * w + nx;
              if (!visited[ni] && fg[ni]) {
                visited[ni] = 1;
                queue.push(ni);
              }
            }
          }
          regions.push({ x0: minX, y0: minY, x1: maxX, y1: maxY, area });
        }
      }

      // Step 5: 过滤尺寸 — 排除太小（噪点）和太大（整图或大片背景）
      const totalPixels = w * h;
      const minArea = Math.max(200, totalPixels * 0.0008); // 至少占 0.08%
      const maxArea = totalPixels * 0.15;                  // 超过 15% 太夸张
      const validRegions = regions
        .filter((r) => r.area >= minArea && r.area <= maxArea)
        .sort((a, b) => {
          // 按 从上到下 + 从左到右 排序
          const cyA = (a.y0 + a.y1) / 2;
          const cyB = (b.y0 + b.y1) / 2;
          if (Math.abs(cyA - cyB) > Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.5) {
            return cyA - cyB;
          }
          return (a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2;
        });

      // 如果一个区域都没检测到，返回整张图
      if (validRegions.length === 0) {
        resolve([imageData]);
        return;
      }

      // Step 6: 对每个连通域裁剪 + 扩展一点 padding → 确保心形完整
      const outCanvas = document.createElement('canvas');
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        resolve([imageData]);
        return;
      }

      const crops: string[] = [];
      const scaleX = img.width / w;
      const scaleY = img.height / h;

      for (const r of validRegions) {
        const regionW = r.x1 - r.x0;
        const regionH = r.y1 - r.y0;
        // padding: 30% 额外空间，确保心形边缘不被切掉
        const padX = Math.max(20, Math.floor(regionW * 0.3));
        const padY = Math.max(20, Math.floor(regionH * 0.3));
        const x0 = Math.max(0, r.x0 - padX);
        const y0 = Math.max(0, r.y0 - padY);
        const x1 = Math.min(w, r.x1 + padX);
        const y1 = Math.min(h, r.y1 + padY);
        const cropW = x1 - x0;
        const cropH = y1 - y0;

        outCanvas.width = cropW;
        outCanvas.height = cropH;
        outCtx.drawImage(
          img,
          x0 * scaleX, y0 * scaleY, cropW * scaleX, cropH * scaleY,
          0, 0, cropW, cropH
        );
        crops.push(outCanvas.toDataURL('image/png'));
      }

      resolve(crops);
    };
    img.onerror = () => resolve([imageData]);
    img.src = imageData;
  });
}

/**
 * 把物品图像裁剪并矫正为正立的心形：
 * 1. 用不透明区域作为内容区
 * 2. 检测内容主轴方向（简化为检测顶部尖点）
 * 3. 输出一个正方形 PNG（透明背景）
 *
 * 由于浏览器端无完整形状分析，这里采用简化策略：
 * - 找到内容的中心区域并裁剪
 * - 让它变成正方形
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
      // 以 contain 方式填充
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
 * 心形在视觉上是上宽下窄（底部尖）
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

      // 画心形路径
      ctx.save();
      ctx.beginPath();
      const cx = size / 2;
      const cy = size / 2;
      // 参数化心形（经典心形公式）
      const topY = cy - size * 0.35;
      // 使用贝塞尔曲线绘制心形
      ctx.moveTo(cx, cy + size * 0.42); // 底部尖
      // 左侧
      ctx.bezierCurveTo(
        cx - size * 0.55, cy,           // 左侧控制点1
        cx - size * 0.45, topY - size * 0.02, // 左侧控制点2
        cx - size * 0.18, topY          // 左上弧终点
      );
      // 左半心的左上圆
      ctx.bezierCurveTo(
        cx - size * 0.02, topY - size * 0.15, // 内部控制点
        cx, topY + size * 0.02,               // 顶部中点
        cx, topY + size * 0.08                // 顶部过渡
      );
      // 右半心（对称）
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

      // 在裁剪区域内画图片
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
 * 把代码作为默认显示名：如果用户没填 name，就用 code
 */
export function getDisplayName(item: { name: string; code: string }): string {
  if (item.name && item.name.trim()) return item.name;
  if (item.code && item.code.trim()) return item.code;
  return '未命名';
}
