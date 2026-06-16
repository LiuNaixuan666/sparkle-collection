import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CollectionItem, ItemImage, ItemType } from '../types';
import { generateId, makeEmptyImage } from '../utils/helpers';

interface AppState {
  items: CollectionItem[]; // 统一的物品列表（图鉴 = 所有，收藏 = owned=true）

  // 基本操作
  addItem: (item: CollectionItem) => void;
  addItemFromImage: (params: {
    imageData: string;
    type: ItemType;
    side?: 'front' | 'back';
    code?: string;
    clarity?: 'clear' | 'unclear';
    owned?: boolean;
  }) => string; // 返回 item id
  updateItem: (id: string, patch: Partial<CollectionItem>) => void;
  removeItem: (id: string) => void;

  // 图片管理
  setItemImage: (itemId: string, image: ItemImage) => void;
  toggleOwned: (id: string) => void;
  editCode: (id: string, code: string) => void;
  editName: (id: string, name: string) => void;
  swapImageSide: (itemId: string, imageId: string) => void;

  // 工具
  findItemByCode: (code: string) => CollectionItem | undefined;
  exportData: () => string;
  importData: (data: string) => boolean;
  clearAll: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (item) => set((state) => ({ items: [...state.items, item] })),

      addItemFromImage: ({ imageData, type, side = 'front', code = '', clarity = 'clear', owned = true }) => {
        const id = generateId();
        const front = side === 'front'
          ? { id: generateId(), imageData, side: 'front' as const, autoDetected: true }
          : makeEmptyImage('front');
        const back = side === 'back'
          ? { id: generateId(), imageData, side: 'back' as const, autoDetected: true }
          : makeEmptyImage('back');
        const images: ItemImage[] = [front, back];
        const newItem: CollectionItem = {
          id,
          type,
          name: '',
          code,
          images,
          clarity,
          owned,
          dateAdded: Date.now(),
        };
        set((state) => ({ items: [...state.items, newItem] }));
        return id;
      },

      updateItem: (id, patch) =>
        set((state) => ({
          items: state.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
        })),

      removeItem: (id) =>
        set((state) => ({ items: state.items.filter((it) => it.id !== id) })),

      setItemImage: (itemId, image) =>
        set((state) => ({
          items: state.items.map((it) => {
            if (it.id !== itemId) return it;
            // 替换同 side 的 image
            const hasSameSide = it.images.some((im) => im.side === image.side);
            const newImages = hasSameSide
              ? it.images.map((im) => (im.side === image.side ? image : im))
              : [...it.images, image];
            return { ...it, images: newImages };
          }),
        })),

      toggleOwned: (id) =>
        set((state) => ({
          items: state.items.map((it) =>
            it.id === id ? { ...it, owned: !it.owned } : it
          ),
        })),

      editCode: (id, code) =>
        set((state) => ({
          items: state.items.map((it) => (it.id === id ? { ...it, code } : it)),
        })),

      editName: (id, name) =>
        set((state) => ({
          items: state.items.map((it) => (it.id === id ? { ...it, name } : it)),
        })),

      swapImageSide: (itemId, imageId) =>
        set((state) => ({
          items: state.items.map((it) => {
            if (it.id !== itemId) return it;
            return {
              ...it,
              images: it.images.map((im) =>
                im.id === imageId
                  ? { ...im, side: im.side === 'front' ? 'back' : 'front', autoDetected: false }
                  : im
              ),
            };
          }),
        })),

      findItemByCode: (code) => {
        if (!code) return undefined;
        const trimmed = code.trim().toLowerCase();
        return get().items.find((it) => it.code.trim().toLowerCase() === trimmed && it.code.length > 0);
      },

      exportData: () => {
        const state = get();
        const data = {
          items: state.items,
          exportDate: new Date().toISOString(),
        };
        return JSON.stringify(data, null, 2);
      },

      importData: (data) => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.items && Array.isArray(parsed.items)) {
            set({ items: parsed.items });
            return true;
          }
          // 兼容旧数据
          if (parsed.collection && Array.isArray(parsed.collection)) {
            const migrated: CollectionItem[] = parsed.collection.map(
              (old: any) => ({
                id: old.id || generateId(),
                type: old.type || 'prism',
                name: old.name || '',
                code: '',
                images: old.images || [makeEmptyImage('front'), makeEmptyImage('back')],
                clarity: 'clear',
                owned: true,
                dateAdded: old.dateAdded || Date.now(),
              })
            );
            set({ items: migrated });
            return true;
          }
          return false;
        } catch {
          return false;
        }
      },

      clearAll: () => set({ items: [] }),
    }),
    {
      name: 'sparkle-collection-storage',
    }
  )
);
