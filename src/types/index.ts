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
  dateAdded: number;
  source?: 'gallery' | 'wished'; // gallery = user uploaded reference, wished = they want this
}

export interface ExtractedItem {
  id: string;
  imageData: string;
  originalIndex: number;
  gridPosition?: { row: number; col: number };
}

export interface MatchResult {
  extractedItem: ExtractedItem;
  matchedCollectionItem: CollectionItem | null;
  matchedGalleryItem: GalleryItem | null;
  status: 'owned' | 'in_gallery' | 'new';
  confidence: number;
}

export type ViewType = 'home' | 'camera' | 'collection' | 'gallery' | 'scan';
