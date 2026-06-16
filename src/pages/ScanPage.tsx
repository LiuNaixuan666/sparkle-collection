import { useState, useRef } from 'react';
import { Sparkles, RotateCcw, Plus, Check, Camera, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { generateId, recognizePrismCode, autoSplitHeartShapes, readImageFile } from '../utils/helpers';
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
  const { addItem, items } = useAppStore();
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedType, setSelectedType] = useState<ItemType>('prism');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsAnalyzing(true);

    const fileArr = Array.from(files).filter((f) => f.size <= 8 * 1024 * 1024);
    const allNew: PendingItem[] = [];

    for (const file of fileArr) {
      const imageData = await readImageFile(file);

      // 尝试自动切割 — 如果找到多物品，每个变成一个卡片
      try {
        const crops = await autoSplitHeartShapes(imageData);
        if (crops.length > 1) {
          // 检测到多个物品：每个添加为一个待保存卡片
          for (const crop of crops) {
            const detectedCode = await recognizePrismCode(crop);
            allNew.push({
              id: generateId(),
              frontImage: crop,
              backImage: null,
              side: 'front',
              code: detectedCode,
              clarity: detectedCode ? 'clear' : 'unclear',
              analyzing: false,
            });
          }
        } else {
          // 单张图片：作为一个物品
          const detectedCode = await recognizePrismCode(imageData);
          allNew.push({
            id: generateId(),
            frontImage: imageData,
            backImage: null,
            side: 'front',
            code: detectedCode,
            clarity: detectedCode ? 'clear' : 'unclear',
            analyzing: false,
          });
        }
      } catch {
        // 出错则退化为单张添加
        allNew.push({
          id: generateId(),
          frontImage: imageData,
          backImage: null,
          side: 'front',
          code: '',
          clarity: 'unclear',
          analyzing: false,
        });
      }
    }

    setPendingItems((prev) => [...prev, ...allNew]);
    setIsAnalyzing(false);
    e.target.value = '';
  };

  const handleUpdateItem = (id: string, patch: Partial<PendingItem>) => {
    setPendingItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (id: string) => {
    setPendingItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSwapSide = (id: string) => {
    setPendingItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        return { ...it, frontImage: it.backImage, backImage: it.frontImage, side: it.side === 'front' ? 'back' : 'front' };
      })
    );
  };

  const handleAddBack = async (e: React.ChangeEvent<HTMLInputElement>, id: string) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const data = await readImageFile(files[0]);
    handleUpdateItem(id, { backImage: data });
    e.target.value = '';
  };

  const handleSaveAll = () => {
    if (pendingItems.length === 0) return;

    let added = 0;
    let merged = 0;

    for (const pi of pendingItems) {
      const existing = pi.code
        ? items.find((it) => it.code.trim().toLowerCase() === pi.code.trim().toLowerCase())
        : undefined;

      if (existing) {
        // 已存在：补缺失面
        addItem({ ...existing });
        merged++;
      } else {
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

    if (added > 0 || merged > 0) {
      alert(`已保存！新增 ${added} 个到图鉴${merged > 0 ? `，重复识别 ${merged} 个` : ''}`);
    }
    setPendingItems([]);
  };

  const handleReset = () => {
    setPendingItems([]);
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

      <div className="scan-content">
        <div className="type-switcher">
          <button className={`type-btn prism ${selectedType === 'prism' ? 'selected' : ''}`} onClick={() => setSelectedType('prism')}>棱石</button>
          <button className={`type-btn card ${selectedType === 'card' ? 'selected' : ''}`} onClick={() => setSelectedType('card')}>卡片</button>
        </div>

        {/* 上传按钮区 */}
        <div className="upload-buttons">
          <label className="upload-btn primary">
            <Plus size={18} />
            {pendingItems.length === 0 ? '从相册选择' : '再添加一些图片'}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="file-input-hidden"
            />
          </label>
          <label className="upload-btn secondary">
            <Camera size={18} />
            拍照
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="file-input-hidden"
            />
          </label>
        </div>

        {/* 处理中状态 */}
        {isAnalyzing && (
          <div className="processing-overlay inline">
            <div className="processing-spinner small"></div>
            <p>正在分析图片...</p>
          </div>
        )}

        {/* 待保存物品列表 */}
        {pendingItems.length > 0 && (
          <>
            <div className="result-summary">
              <Check size={16} />
              <span>已识别 {pendingItems.length} 个物品，确认后保存到图鉴</span>
            </div>

            <div className="pending-list">
              {pendingItems.map((pi, idx) => (
                <div className="pending-card" key={pi.id}>
                  <div className="pending-card-top">
                    <span className="pending-index">#{idx + 1}</span>
                    {pi.clarity === 'unclear' && <span className="tag unclear">需手动填代码</span>}
                    <button className="small-btn danger" onClick={() => handleRemoveItem(pi.id)}><Trash2 size={12} />删除</button>
                  </div>

                  <div className="pending-card-body">
                    {/* 图片区：显示翻转卡片 */}
                    <div className="scan-heart-preview">
                      <FlipCard item={pi} />
                    </div>

                    {/* 代码输入区 */}
                    <div className="pending-form">
                      <label className="form-label">代码（如 11-045）</label>
                      <input
                        type="text"
                        className="form-input"
                        value={pi.code}
                        placeholder="系统没识别到请手动输入"
                        onChange={(e) => handleUpdateItem(pi.id, { code: e.target.value })}
                      />
                      <label className="form-label">清晰度</label>
                      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                        <button
                          className={`small-btn ${pi.clarity === 'clear' ? 'primary' : ''}`}
                          onClick={() => handleUpdateItem(pi.id, { clarity: 'clear' })}
                        >清晰</button>
                        <button
                          className={`small-btn ${pi.clarity === 'unclear' ? 'primary' : ''}`}
                          onClick={() => handleUpdateItem(pi.id, { clarity: 'unclear' })}
                        >不明确</button>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {!pi.backImage ? (
                          <label className="small-btn-label">
                            添加反面图
                            <input type="file" accept="image/*" onChange={(e) => handleAddBack(e, pi.id)} className="file-input-hidden" />
                          </label>
                        ) : (
                          <button className="small-btn" onClick={() => handleUpdateItem(pi.id, { backImage: null })}>移除背面</button>
                        )}
                        <button className="small-btn" onClick={() => handleSwapSide(pi.id)}>正反互换</button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button className="confirm-save-btn" onClick={handleSaveAll}>
              <Check size={18} />
              保存 {pendingItems.length} 个到图鉴
            </button>
            <button className="reset-btn" onClick={handleReset}>
              <RotateCcw size={14} />
              重新开始
            </button>
          </>
        )}

        {/* 空状态 */}
        {pendingItems.length === 0 && !isAnalyzing && (
          <div className="empty-state scan-empty">
            <Sparkles size={56} className="empty-icon" />
            <h2>还没有上传图片</h2>
            <p>上传整面棱石的照片，系统会自动切割出每一个。</p>
            <p className="small-hint">（也可以上传单个棱石的正反面）</p>
          </div>
        )}
      </div>
    </div>
  );
}

function FlipCard({ item }: { item: PendingItem }) {
  const [flipped, setFlipped] = useState(false);
  const front = item.frontImage;
  const back = item.backImage;
  const current = flipped ? back : front;

  return (
    <div className="flip-card-wrapper" onClick={() => setFlipped(!flipped)}>
      <div className={`flip-card ${flipped ? 'is-flipped' : ''}`}>
        <div className="flip-face flip-front">
          <div className="heart-container">
            {front ? (
              <img src={front} alt="正面" className="heart-img" />
            ) : (
              <div className="heart-placeholder"><span className="placeholder-text">正面暂缺</span></div>
            )}
          </div>
        </div>
        <div className="flip-face flip-back">
          <div className="heart-container">
            {back ? (
              <img src={back} alt="背面" className="heart-img" />
            ) : (
              <div className="heart-placeholder"><span className="placeholder-text">背面暂缺</span></div>
            )}
          </div>
        </div>
      </div>
      <div className="flip-hint small">点击翻转查看{flipped ? '正面' : '背面'}</div>
    </div>
  );
}
