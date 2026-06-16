import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CollectionItem, GalleryItem, ViewType, ItemImage } from '../types';

interface AppState {
  currentView: ViewType;
  collection: CollectionItem[];
  gallery: GalleryItem[];
  isLoading: boolean;
  lastRecognition: string | null;

  setCurrentView: (view: ViewType) => void;
  addToCollection: (item: CollectionItem) => void;
  addImageToItem: (itemId: string, image: ItemImage) => void;
  removeFromCollection: (id: string) => void;
  swapItemImageSide: (itemId: string, imageId: string) => void;
  setGallery: (items: GalleryItem[]) => void;
  addToGallery: (item: GalleryItem) => void;
  setLoading: (loading: boolean) => void;
  setLastRecognition: (imageData: string | null) => void;
  exportData: () => string;
  importData: (data: string) => boolean;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      currentView: 'home',
      collection: [],
      gallery: [],
      isLoading: false,
      lastRecognition: null,

      setCurrentView: (view) => set({ currentView: view }),

      addToCollection: (item) =>
        set((state) => ({
          collection: [...state.collection, item],
        })),

      addImageToItem: (itemId, image) =>
        set((state) => ({
          collection: state.collection.map((item) =>
            item.id === itemId
              ? { ...item, images: [...item.images, image] }
              : item
          ),
        })),

      removeFromCollection: (id) =>
        set((state) => ({
          collection: state.collection.filter((item) => item.id !== id),
        })),

      swapItemImageSide: (itemId, imageId) =>
        set((state) => ({
          collection: state.collection.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  images: item.images.map((img) =>
                    img.id === imageId
                      ? { ...img, side: img.side === 'front' ? 'back' : 'front', autoDetected: false }
                      : img
                  ),
                }
              : item
          ),
        })),

      setGallery: (items) => set({ gallery: items }),

      addToGallery: (item) =>
        set((state) => ({
          gallery: [...state.gallery, item],
        })),

      setLoading: (loading) => set({ isLoading: loading }),

      setLastRecognition: (imageData) => set({ lastRecognition: imageData }),

      exportData: () => {
        const state = get();
        const data = {
          collection: state.collection,
          gallery: state.gallery,
          exportDate: new Date().toISOString(),
        };
        return JSON.stringify(data, null, 2);
      },

      importData: (data) => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.collection && Array.isArray(parsed.collection)) {
            set({ collection: parsed.collection });
          }
          if (parsed.gallery && Array.isArray(parsed.gallery)) {
            set({ gallery: parsed.gallery });
          }
          return true;
        } catch {
          return false;
        }
      },
    }),
    {
      name: 'sparkle-collection-storage',
    }
  )
);
