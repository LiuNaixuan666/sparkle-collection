import { useState, useRef } from 'react';
import { Sparkles, RotateCcw, Plus, Check, Camera } from 'lucide-react';
import { ImageUploader } from '../components/ImageUploader';
import { useAppStore } from '../store/useAppStore';
import {
  generateId,
  detectSide,
  detectClarity,
  clarityScoreToStatus,
  recognizePrismCode,
  autoSplitHeartShapes,
  readImageFile,
} from '../utils/helpers';
import { CollectionItem, ItemType, ItemImage, ImageSide } from '../types';

interface PendingItem {
  id: string;
  frontImage: string | null;
  backImage: string | null;
  side: ImageSide;
  code: string;
  clarity: 'clear' | 'unclear';
  analyzing: boolean;
}

export function ScanPage() {
  const [step, setStep] = useState<'upload' | 'edit'>('upload');
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedType, setSelectedType] = useState<ItemType>('prism');

  const { addItem, items, updateItem, setItemImage } = useAppStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImagesSelected = async (images: string[]) => {
    setIsAnalyzing(true);
    setStep('edit');

    // 如果上传多张图，可能是多个物品的正反面；先尝试假设每张都是一个物品
    const newItems: PendingItem[] = [];
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      const side = await detectSide(img);
      const clarityScore = await detectClarity(img);
      const clarity = clarityScoreToStatus(clarityScore);
      const code = await recognizePrismCode(img);

      newItems.push({
        id: generateId(),
        frontImage: side === 'front' ? img : null,
        backImage: side === 'back' ? img : null,
        side,
        code,
        clarity,
        analyzing: false,
      });
    }

    // 对于只有一张的情况，再尝试自动切割（如果图片里有多个物品）
    if (images.length === 1) {
      const crops = await autoSplitHeartShapes(images[0]);
      if (crops.length > 1) {
        // 检测到多物品：替换为切割后的
        const splitItems: PendingItem[] = [];
        for (const crop of crops) {
          const side = await detectSide(crop);
          const clarityScore = await detectClarity(crop);
          const clarity = clarityScoreToStatus(clarityScore);
          const code = await recognizePrismCode(crop);

          splitItems.push({
            id: generateId(),
            frontImage: side === 'front' ? crop : null,
            backImage: side === 'back' ? crop : null,
            side,
            code,
            clarity,
            analyzing: false,
          });
        }
        setPendingItems(splitItems);
        setIsAnalyzing(false);
        return;
      }
    }

    setPendingItems(newItems);
    setIsAnalyzing(false);
  };

  const handleAddMoreFromLocal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsAnalyzing(true);

    const images: string[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 8 * 1024 * 1024) continue;
      const data = await readImageFile(file);
      images.push(data);
    }

    for (const img of images) {
      const side = await detectSide(img);
      const clarityScore = await detectClarity(img);
      const clarity = clarityScoreToStatus(clarityScore);
      const code = await recognizePrismCode(img);
      setPendingItems((prev) => [
        ...prev,
        {
          id: generateId(),
          frontImage: side === 'front' ? img : null,
          backImage: side === 'back' ? img : null,
          side,
          code,
          clarity,
          analyzing: false,
        },
      ]);
    }

    setIsAnalyzing(false);
    e.target.value = '';
  };

  const handleUpdateItem = (id: string, patch: Partial<PendingItem>) => {
    setPendingItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
  };

  const handleRemoveItem = (id: string) => {
    setPendingItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSwapSide = (id: string) => {
    setPendingItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        // 交换 front/back image 和 side 标记
        return {
          ...it,
          frontImage: it.backImage,
          backImage: it.frontImage,
          side: it.side === 'front' ? 'back' : 'front',
        };
      })
    );
  };

  const handleSaveAllToGallery = () => {
    if (pendingItems.length === 0) return;

    let added = 0;
    let merged = 0;

    for (const pi of pendingItems) {
      // 如果已存在相同 code 的物品 → 合并/更新
      const existing = pi.code
        ? items.find((it) => it.code.trim().toLowerCase() === pi.code.trim().toLowerCase())
        : undefined;

      if (existing) {
        // 把缺失的那一面补进去
        if (pi.frontImage && !existing.images.some((im) => im.side === 'front' && im.imageData)) {
          setItemImage(existing.id, {
            id: generateId(),
            imageData: pi.frontImage,
            side: 'front',
            autoDetected: true,
          });
        }
        if (pi.backImage && !existing.images.some((im) => im.side === 'back' && im.imageData)) {
          setItemImage(existing.id, {
            id: generateId(),
            imageData: pi.backImage,
            side: 'back',
            autoDetected: true,
          });
        }
        // 若之前清晰度更差，用新的
        if (pi.clarity === 'clear' && existing.clarity === 'unclear') {
          updateItem(existing.id, { clarity: 'clear' });
        }
        merged++;
      } else {
        // 新建（默认标记为"已拥有"，因为用户正在上传自己的收藏）
        const front: ItemImage = pi.frontImage
          ? { id: generateId(), imageData: pi.frontImage, side: 'front', autoDetected: true }
          : { id: generateId(), imageData: null, side: 'front' };
        const back: ItemImage = pi.backImage
          ? { id: generateId(), imageData: pi.backImage, side: 'back', autoDetected: true }
          : { id: generateId(), imageData: null, side: 'back' };

        const newItem: CollectionItem = {
          id: generateId(),
          type: selectedType,
          name: '',
          code: pi.code,
          images: [front, back],
          clarity: pi.clarity,
          owned: true,
          dateAdded: Date.now(),
        };
        addItem(newItem);
        added++;
      }
    }

    alert(`已保存！新增 ${added} 个，合并 ${merged} 个到图鉴和收藏。`);
    setPendingImages([]);
    setStep('upload');
    function setPendingImages(_: PendingItem[]) { /* 兼容 */ }
  };

  const handleReset = () => {
    setPendingItems([]);
    setStep('upload');
    setIsAnalyzing(false);
  };

  return (
    <div className="scan-page">
      <header className="page-header">
        <h1>
          <Sparkles size={24} />
          扫描识别
        </h1>
        <p>上传整面棱石照片，自动切割并识别代码</p>
      </header>

      {step === 'upload' && (
        <div className="scan-content">
          <div className="type-selector">
            <button
              className={`type-btn prism ${selectedType === 'prism' ? 'selected' : ''}`}
              onClick={() => setSelectedType('prism')}
            >
              棱石
            </button>
            <button
              className={`type-btn card ${selectedType === 'card' ? 'selected' : ''}`}
              onClick={() => setSelectedType('card')}
            >
              卡片
            </button>
          </div>

          <ImageUploader
            onImagesSelected={handleImagesSelected}
            allowMultiple={true}
            label="开始扫描"
            hint="可以一次上传多张。对整面的棱石照片，系统会自动检测并切割出每个。"
          />
        </div>
      )}

      {step === 'edit' && (
        <div className="scan-content">
          {isAnalyzing && (
            <div className="matching-progress">
              <div className="matching-spinner" />
              <p>正在分析图片...</p>
            </div>
          )}

          {!isAnalyzing && (
            <>
              <div className="match-summary">
                <div className="summary-stat owned">
                  <Check size={18} />
                  <span>待保存 {pendingItems.length} 个</span>
                </div>
              </div>

              <div className="pending-items-list">
                {pendingItems.map((pi, idx) => (
                  <PendingItemCard
                    key={pi.id}
                    index={idx}
                    item={pi}
                    onChange={(patch) => handleUpdateItem(pi.id, patch)}
                    onSwap={() => handleSwapSide(pi.id)}
                    onRemove={() => handleRemoveItem(pi.id)}
                  />
                ))}
              </div>

              {/* 添加更多 */}
              <label className="add-more-inline-label">
                <Plus size={16} />
                再添加一些图片
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleAddMoreFromLocal}
                  className="file-input-hidden"
                />
              </label>

              <button
                className="confirm-save-btn"
                onClick={handleSaveAllToGallery}
                disabled={pendingItems.length === 0}
              >
                <Check size={18} />
                保存 {pendingItems.length} 个到图鉴和收藏
              </button>

              <button className="reset-btn" onClick={handleReset}>
                <RotateCcw size={16} />
                重新开始
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PendingItemCard({
  index,
  item,
  onChange,
  onSwap,
  onRemove,
}: {
  index: number;
  item: PendingItem;
  onChange: (patch: Partial<PendingItem>) => void;
  onSwap: () => void;
  onRemove: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const currentImage = flipped ? item.backImage : item.frontImage;
  const otherSide: ImageSide = flipped ? 'front' : 'back';
  const otherImage = flipped ? item.frontImage : item.backImage;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 8 * 1024 * 1024) return;
    const data = await readImageFile(file);
    // 添加到缺失的那一面
    if (!item.frontImage && !item.backImage) {
      // 两面都空：用 detectSide 判断
      const side = await detectSide(data);
      if (side === 'front') onChange({ frontImage: data, side: 'front' });
      else onChange({ backImage: data, side: 'back' });
    } else if (!otherImage) {
      // 另一面为空，添加到另一面
      if (otherSide === 'front') onChange({ frontImage: data });
      else onChange({ backImage: data });
    } else {
      // 两面都有，替换当前显示的这一面
      if (flipped) onChange({ backImage: data });
      else onChange({ frontImage: data });
    }
    e.target.value = '';
  };

  return (
    <div className="pending-item-card">
      <div className="pending-item-header">
        <span className="pending-item-index">#{index + 1}</span>
        {item.clarity === 'unclear' && <span className="clarity-tag unclear">不清晰</span>}
        <button className="small-btn danger" onClick={onRemove}>删除</button>
      </div>

      <div className="pending-item-body">
        {/* 心形预览区 */}
        <div className="heart-image-area small">
          <div className={`heart-flipper ${flipped ? 'flipped' : ''}`}>
            <div className="heart-face front-side">
              {item.frontImage ? (
                <img src={item.frontImage} alt="正面" className="heart-img" />
              ) : (
                <div className="heart-placeholder">
                  <span className="placeholder-text">正面 暂缺</span>
                </div>
              )}
            </div>
            <div className="heart-face back-side">
              {item.backImage ? (
                <img src={item.backImage} alt="背面" className="heart-img" />
              ) : (
                <div className="heart-placeholder">
                  <span className="placeholder-text">背面 暂缺</span>
                </div>
              )}
            </div>
          </div>
          <div className="flip-hint" onClick={() => setFlipped(!flipped)}>
            <RotateCcw size={12} />
            点击翻转（当前{flipped ? '背面' : '正面'}）
          </div>
        </div>

        {/* 编辑区 */}
        <div className="pending-item-form">
          <label className="form-label">代码（可修改）</label>
          <input
            type="text"
            className="form-input"
            value={item.code}
            placeholder="例如 11-045（系统没识别到的话请手动输入）"
            onChange={(e) => onChange({ code: e.target.value })}
          />
          <label className="form-label">名称（可选）</label>
          <input
            type="text"
            className="form-input"
            placeholder="给它起个名字"
            onChange={(e) => onChange({ /* 存储到额外字段前，临时用 code 作为显示名 */ } as any)}
          />
          <div className="pending-actions-row">
            <label className="add-more-label small">
              <Camera size={14} />
              {!item.frontImage || !item.backImage ? '补拍缺失的一面' : '更新此图片'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="file-input-hidden"
              />
            </label>
            <label className="add-more-label small">
              <Plus size={14} />
              从相册选
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="file-input-hidden"
              />
            </label>
            <button className="small-btn" onClick={onSwap}>正反面互换</button>
            <button
              className="small-btn"
              onClick={() =>
                onChange({ clarity: item.clarity === 'clear' ? 'unclear' : 'clear' })
              }
            >
              标记{item.clarity === 'clear' ? '不清晰' : '清晰'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
