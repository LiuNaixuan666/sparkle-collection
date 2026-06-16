export type ItemType = 'prism' | 'card';

export interface ItemImage {
  id: string;
  imageData: string;
  side: 'front' | 'back';
  autoDetected?: boolean;
}

export interface CollectionItem {
  id: string;
  type: ItemType;
  name: string;
  images: ItemImage[];
  dateAdded: number;
}

export interface GalleryItem {
  id: string;
  type: ItemType;
  name: string;
  category: string;
  description: string;
  rarity: string;
  imageUrl?: string;
}

export interface RecognitionResult {
  success: boolean;
  message: string;
  predictions?: Array<{
    className: string;
    probability: number;
  }>;
}

export type ViewType = 'home' | 'camera' | 'collection' | 'gallery';
