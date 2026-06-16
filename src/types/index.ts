export type ItemType = 'prism' | 'card';

export type ImageSide = 'front' | 'back';

export type ClarityStatus = 'clear' | 'unclear';

export interface ItemImage {
  id: string;
  imageData: string | null; // null = 暂缺（尚未上传）
  side: ImageSide;
  autoDetected?: boolean;
}

/**
 * 统一的物品模型：
 * - 图鉴中的每个物品（棱石/卡片）
 * - 上传图片自动识别并创建 Item
 * - owned=true 的在"收藏"页面显示
 * - 所有 item（无论 owned）都在"图鉴"页面显示
 */
export interface CollectionItem {
  id: string;
  type: ItemType;
  name: string; // 显示名称（用户可编辑）
  code: string; // 棱石代码，如 "11-045"（系统自动识别或用户编辑）
  images: ItemImage[]; // 支持正反面，缺的一面用 imageData=null 占位
  clarity: ClarityStatus; // 清晰度状态
  owned: boolean; // 是否已拥有（加入收藏）
  dateAdded: number;
  note?: string;
}

// 保留老的 GalleryItem 名字做兼容，指向 CollectionItem
export type GalleryItem = CollectionItem;

export interface ExtractedItem {
  id: string;
  imageData: string;
  originalIndex: number;
  gridPosition?: { row: number; col: number };
}

export interface MatchResult {
  extractedItem: ExtractedItem;
  matchedCollectionItem: CollectionItem | null;
  matchedGalleryItem: CollectionItem | null;
  status: 'owned' | 'in_gallery' | 'new';
  confidence: number;
}

export type ViewType = 'home' | 'camera' | 'collection' | 'gallery' | 'scan';
