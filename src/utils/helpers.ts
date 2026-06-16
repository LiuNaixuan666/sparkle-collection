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
      // 只分析图片下半部分（代码通常在那里）
      const targetW = 400;
      const ratio = img.height / img.width;
      const targetH = Math.round(targetW * ratio);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve('');
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const halfH = Math.floor(targetH * 0.5);
      const imgData = ctx.getImageData(0, halfH, targetW, halfH);

      // 二值化：深色像素为前景（文字）
      const binary: boolean[] = [];
      const w = imgData.width;
      const h = imgData.height;
      for (let i = 0; i < imgData.data.length; i += 4) {
        const r = imgData.data[i], g = imgData.data[i + 1], b = imgData.data[i + 2];
        const brightness = (r + g + b) / 3;
        binary.push(brightness < 128);
      }

      // 投影：找有文字的行（水平投影）
      const rowSums: number[] = [];
      for (let y = 0; y < h; y++) {
        let count = 0;
        for (let x = 0; x < w; x++) {
          if (binary[y * w + x]) count++;
        }
        rowSums.push(count);
      }

      // 找有密集前景像素的行（有文字的行）
      const topRows: number[] = [];
      for (let y = 0; y < h; y++) {
        if (rowSums[y] > w * 0.05) topRows.push(y);
      }
      if (topRows.length < 5) {
        resolve('');
        return;
      }

      // 在有文字的行里做列投影，找 "-" 模式（细的空白分隔左右）
      const colSums: number[] = [];
      const textStart = Math.min(...topRows);
      const textEnd = Math.max(...topRows);
      for (let x = 0; x < w; x++) {
        let count = 0;
        for (let y = textStart; y <= textEnd; y++) {
          if (binary[y * w + x]) count++;
        }
        colSums.push(count);
      }

      // 检测连字符模式（数字-数字）
      // 简化思路：在列投影中找 "宽-窄-宽" 的模式
      // 窄的地方是横杠（"-"）或字间距
      // 宽的地方是数字
      const threshold = (textEnd - textStart) * 0.15; // 像素密度阈值
      const digitWidth = Math.max(10, (textEnd - textStart) * 0.6);
      let candidate: string | null = null;

      // 在列投影中查找可能的 "-" 位置（一个窄像素高密区，宽度 < digitWidth/2）
      for (let x = Math.floor(digitWidth); x < w - Math.floor(digitWidth); x++) {
        if (colSums[x] > threshold) {
          // 检查这是不是一个狭窄的高密区（可能是"-"）
          let left = x;
          while (left > 0 && colSums[left] > threshold * 0.3) left--;
          let right = x;
          while (right < w - 1 && colSums[right] > threshold * 0.3) right++;
          const dashWidth = right - left;

          // 连字符应该比较窄（但也不窄到一个像素）
          if (dashWidth >= 3 && dashWidth <= digitWidth * 0.5) {
            // 检查左边和右边有没有数字（宽高密区）
            const leftHasDense = colSums.slice(Math.max(0, left - Math.floor(digitWidth * 2)), left).some((v) => v > threshold);
            const rightHasDense = colSums.slice(right, Math.min(w, right + Math.floor(digitWidth * 3))).some((v) => v > threshold);

            if (leftHasDense && rightHasDense) {
              // 找到了一个潜在的 "数字-数字" 模式
              // 估算左右数字数量
              const leftStart = Math.max(0, left - Math.floor(digitWidth * 2.5));
              const rightEnd = Math.min(w, right + Math.floor(digitWidth * 3.5));

              // 在候选区域内尝试提取：左数N位 + "-" + 右数N位
              // 简化为：估算连字符位置后的格式
              candidate = `XX-XXX`; // 无法完全 OCR，但我们知道存在代码模式

              // 尝试通过列投影更精细地计数
              const leftRange = colSums.slice(leftStart, left);
              const rightRange = colSums.slice(right, rightEnd);
              const leftDigits = countDigitGaps(leftRange, threshold);
              const rightDigits = countDigitGaps(rightRange, threshold);

              if (leftDigits >= 1 && rightDigits >= 1) {
                candidate = `${'?'.repeat(Math.min(3, leftDigits))}-${'?'.repeat(Math.min(4, rightDigits))}`;
              }
              break;
            }
          }
        }
      }

      resolve(candidate || '');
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
 * 1. 分析图片的前景/背景色（背景通常是较亮或较暗的大片纯色）
 * 2. 二值化后做连通域分析（connected components）
 * 3. 过滤出大小合适的连通域（候选物品）
 * 4. 按坐标排序，返回每个物品的裁剪图像
 *
 * 由于浏览器端没有 OpenCV，这里做了一个简化版的：
 * - 通过网格 + 颜色方差自动检测哪里有"内容"
 * - 在有内容的网格块上做扩展切割
 */
export async function autoSplitHeartShapes(imageData: string): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // 处理尺寸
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
        // 退化成整个图片
        resolve([imageData]);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imageDataObj = ctx.getImageData(0, 0, w, h);
      const data = imageDataObj.data;

      // Step 1: 分析背景颜色（取四角平均）
      const corners = [
        [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1],
        [w / 2, 0], [w / 2, h - 1], [0, h / 2], [w - 1, h / 2],
      ];
      let bgR = 0, bgG = 0, bgB = 0;
      for (const [cx, cy] of corners) {
        const i = (Math.floor(cy) * w + Math.floor(cx)) * 4;
        bgR += data[i]; bgG += data[i + 1]; bgB += data[i + 2];
      }
      bgR /= corners.length; bgG /= corners.length; bgB /= corners.length;

      // Step 2: 网格分析 - 把图分成 N×N 小块，标记有"内容"的块
      const cellSize = Math.max(40, Math.floor(Math.min(w, h) / 15));
      const cols = Math.ceil(w / cellSize);
      const rows = Math.ceil(h / cellSize);
      const contentGrid: boolean[][] = [];

      for (let r = 0; r < rows; r++) {
        contentGrid[r] = [];
        for (let c = 0; c < cols; c++) {
          // 在这个 cell 的中心区域采样
          const cx0 = c * cellSize;
          const cy0 = r * cellSize;
          const cx1 = Math.min(w, cx0 + cellSize);
          const cy1 = Math.min(h, cy0 + cellSize);

          let contentPixels = 0;
          let totalPixels = 0;
          const sampleStep = 4; // 采样步长，加速

          for (let y = cy0; y < cy1; y += sampleStep) {
            for (let x = cx0; x < cx1; x += sampleStep) {
              const i = (y * w + x) * 4;
              const r2 = data[i], g = data[i + 1], b = data[i + 2];
              // 与背景色的差
              const diff = Math.sqrt(
                (r2 - bgR) * (r2 - bgR) +
                (g - bgG) * (g - bgG) +
                (b - bgB) * (b - bgB)
              );
              if (diff > 45) contentPixels++;
              totalPixels++;
            }
          }

          const ratio = totalPixels > 0 ? contentPixels / totalPixels : 0;
          contentGrid[r][c] = ratio > 0.15; // 15% 以上的像素与背景不同 → 有内容
        }
      }

      // Step 3: 连通域分析（在 grid 层面做 BFS）
      const visited: boolean[][] = [];
      for (let r = 0; r < rows; r++) visited[r] = [];
      const regions: { minR: number; maxR: number; minC: number; maxC: number; cells: number }[] = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (visited[r][c] || !contentGrid[r][c]) continue;

          // BFS
          const queue: [number, number][] = [[r, c]];
          let minR = r, maxR = r, minC = c, maxC = c;
          let cells = 0;
          while (queue.length) {
            const [cr, cc] = queue.shift()!;
            if (cr < 0 || cr >= rows || cc < 0 || cc >= cols) continue;
            if (visited[cr][cc]) continue;
            if (!contentGrid[cr][cc]) continue;
            visited[cr][cc] = true;
            cells++;
            minR = Math.min(minR, cr); maxR = Math.max(maxR, cr);
            minC = Math.min(minC, cc); maxC = Math.max(maxC, cc);
            queue.push([cr - 1, cc], [cr + 1, cc], [cr, cc - 1], [cr, cc + 1]);
          }

          if (cells >= 2) { // 过滤掉太小的噪声
            regions.push({ minR, maxR, minC, maxC, cells });
          }
        }
      }

      // Step 4: 过滤出合理大小的区域，按从上到下、从左到右排序
      const minCells = 3;
      const maxCells = rows * cols * 0.5;
      const validRegions = regions
        .filter((rg) => rg.cells >= minCells && rg.cells <= maxCells)
        .sort((a, b) => {
          // 先按行再按列
          const rowDiff = (a.minR + a.maxR) / 2 - (b.minR + b.maxR) / 2;
          if (Math.abs(rowDiff) > 1.5) return rowDiff;
          return (a.minC + a.maxC) / 2 - (b.minC + b.maxC) / 2;
        });

      // Step 5: 如果没检测到任何区域，返回整张图
      if (validRegions.length === 0) {
        resolve([imageData]);
        return;
      }

      // Step 6: 对每个区域做裁剪（扩展一点 padding，保留心形完整轮廓）
      const outCanvas = document.createElement('canvas');
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        resolve([imageData]);
        return;
      }

      const crops: string[] = [];
      for (const rg of validRegions) {
        // padding 0.5 格
        const padC = Math.max(1, Math.floor((rg.maxC - rg.minC) * 0.3));
        const padR = Math.max(1, Math.floor((rg.maxR - rg.minR) * 0.3));
        const x0 = Math.max(0, (rg.minC - padC) * cellSize);
        const y0 = Math.max(0, (rg.minR - padR) * cellSize);
        const x1 = Math.min(w, (rg.maxC + 1 + padC) * cellSize);
        const y1 = Math.min(h, (rg.maxR + 1 + padR) * cellSize);

        const cropW = x1 - x0;
        const cropH = y1 - y0;

        // 裁剪 + 保存为原图大小（从原始图像数据获取，需要重新画）
        outCanvas.width = cropW;
        outCanvas.height = cropH;
        // 先在 outCanvas 上用原始缩放画整个图
        const scaleX = img.width / w;
        const scaleY = img.height / h;
        outCtx.drawImage(
          img,
          x0 * scaleX, y0 * scaleY, cropW * scaleX, cropH * scaleY,
          0, 0, cropW, cropH
        );
        const cropped = outCanvas.toDataURL('image/png');
        crops.push(cropped);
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
