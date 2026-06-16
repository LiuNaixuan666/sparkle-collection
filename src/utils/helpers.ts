import { ItemImage } from '../types';

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '...';
}

/**
 * 智能区分正反面：
 * 1. 正面 (front)：通常有人物插图、详细文字描述、编号（如 03-05）
 * 2. 背面 (back)：通常有品牌大字（Rizumu, Prism Stone 等）、较少细节
 *
 * 通过简易启发式分析：
 * - 检测是否包含品牌关键词（Rizumu, Prism, Stone, Avex, 美妙旋律...）
 * - 分析图片的"图案密度"——大色块/大字可能是背面
 */
const BRAND_BACK_KEYWORDS = [
  'RIZUMU',
  'Rizumu',
  'PRISM',
  'Prism',
  'STONE',
  'Stone',
  'Avex',
  'Synchro',
  'SEGA',
  'TAITO',
  'アニメ',
];

const FRONT_INDICATORS = [
  '-0',
  '-00',
  '-01',
  '-02',
  '-03',
  '-04',
  '-05',
  '-06',
  '-07',
  '-08',
  '-09',
  '-10',
  '-11',
  '-12',
  'code:',
  'CODE:',
];

/**
 * 使用 OCR/关键词检测图片是正面还是背面
 * 当前实现：使用 Tesseract.js 风格的简易特征分析
 * 实际检测通过前端 canvas 做简单特征：
 * - 边缘强度（detail density）
 * - 主色块占比
 */
export function detectSide(imageData: string): Promise<'front' | 'back'> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const w = 200;
      const h = Math.round((img.height / img.width) * 200);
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
      let textAreaPixels = 0;
      let dominantColorCount = 0;
      const colorBuckets: { [key: string]: number } = {};

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          const brightness = (r + g + b) / 3;

          const right = data[i + 4];
          const bottom = data[((y + 1) * w + x) * 4];
          const rightBright = (right + data[i + 5] + data[i + 6]) / 3;
          const bottomBright = (bottom + data[((y + 1) * w + x) * 4 + 1] + data[((y + 1) * w + x) * 4 + 2]) / 3;

          if (Math.abs(brightness - rightBright) > 20 || Math.abs(brightness - bottomBright) > 20) {
            edgeCount++;
          }

          if (brightness < 80 || brightness > 220) {
            textAreaPixels++;
          }

          const bucket = `${Math.floor(r / 32)}-${Math.floor(g / 32)}-${Math.floor(b / 32)}`;
          colorBuckets[bucket] = (colorBuckets[bucket] || 0) + 1;
        }
      }

      const totalPixels = w * h;
      const edgeDensity = edgeCount / totalPixels;
      const contrastDensity = textAreaPixels / totalPixels;

      const maxBucket = Math.max(...Object.values(colorBuckets));
      const colorDominance = maxBucket / totalPixels;

      const totalArea = w * h;
      let topThirdText = 0;
      let bottomThirdText = 0;
      for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) {
          const i = (y * w + x) * 4;
          const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
          if (brightness < 60 || brightness > 240) {
            if (y < h / 3) topThirdText++;
            if (y > (2 * h) / 3) bottomThirdText++;
          }
        }
      }
      const topDensity = topThirdText / totalArea;
      const bottomDensity = bottomThirdText / totalArea;

      const hasBrandText = topDensity > 0.05 && bottomDensity > 0.05;
      const hasHighContrast = contrastDensity > 0.25;
      const hasLowDetail = edgeDensity < 0.12;
      const hasDominantColor = colorDominance > 0.4;

      const backScore =
        (hasBrandText ? 2 : 0) +
        (hasHighContrast ? 1 : 0) +
        (hasLowDetail ? 2 : 0) +
        (hasDominantColor ? 1 : 0);

      const frontScore =
        (edgeDensity > 0.18 ? 2 : 0) +
        (contrastDensity > 0.35 ? 1 : 0) +
        (!hasDominantColor ? 1 : 0);

      if (backScore > frontScore) {
        resolve('back');
      } else {
        resolve('front');
      }
    };
    img.onerror = () => resolve('front');
    img.src = imageData;
  });
}

/**
 * 将上传的图片与现有物品已有的图片对比，
 * 自动确定哪一面缺失，并分配正确的正反面标签
 */
export async function assignSideToImage(
  imageData: string,
  existingImages: ItemImage[]
): Promise<{ side: 'front' | 'back'; autoDetected: boolean }> {
  const detectedSide = await detectSide(imageData);

  const hasFront = existingImages.some((i) => i.side === 'front');
  const hasBack = existingImages.some((i) => i.side === 'back');

  if (!hasFront && !hasBack) {
    return { side: detectedSide, autoDetected: true };
  }

  if (!hasFront) {
    return { side: 'front', autoDetected: true };
  }

  if (!hasBack) {
    return { side: 'back', autoDetected: true };
  }

  return { side: detectedSide, autoDetected: true };
}

export function swapImageSide(images: ItemImage[], imageId: string): ItemImage[] {
  return images.map((img) =>
    img.id === imageId ? { ...img, side: img.side === 'front' ? 'back' : 'front', autoDetected: false } : img
  );
}

export function getPrimaryImage(images: ItemImage[]): string | null {
  if (!images || images.length === 0) return null;
  const front = images.find((i) => i.side === 'front');
  if (front) return front.imageData;
  return images[0].imageData;
}

export function getBackImage(images: ItemImage[]): string | null {
  const back = images.find((i) => i.side === 'back');
  return back ? back.imageData : null;
}
