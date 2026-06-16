export type ItemType = 'prism' | 'card';

export interface CollectionItem {
  id: string;
  type: ItemType;
  name: string;
  imageData: string;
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
