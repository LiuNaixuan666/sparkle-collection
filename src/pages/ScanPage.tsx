import { useState, useRef } from 'react';
import { Sparkles, RotateCcw, Plus, Check, Camera, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { generateId, autoSplitHeartShapes, readImageFile } from '../utils/helpers';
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
  const { addItem, items, setItemImage } = useAppStore();
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedType, setSelectedType] = useState<ItemType>('prism');
  const [analyzeProgress, setAnalyzeProgress] = useState<{ current: number; total: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsAnalyzing(true);

    const fileArr = Array.from(files).filter((f) => f.size <= 8 * 1024 * 1024);
    setAnalyzeProgress({ current: 0, total: fileArr.length });
    const allNew: PendingItem[] = [];

    for (let fi = 0; fi < fileArr.length; fi++) {
      const file = fileArr[fi];
      setAnalyzeProgress({ current: fi + 1, total: fileArr.length });
      try {
        const imageData = await readImageFile(file);
        // 自动切割：1张整面 → 多个心形；1张单个 → 1个心形
        const crops = await autoSplitHeartShapes(imageData);

        // 如果只检测到1个，且它明显大于整图的 60%（可能检测错了）→ 改用原图
        if (crops.length === 1) {
          allNew.push({
            id: generateId(),
            frontImage: imageData,
            backImage: null,
            side: 'front',
            code: '',
            clarity: 'unclear',
            analyzing: false,
          });
        } else {
          for (const crop of crops) {
            allNew.push({
              id: generateId(),
              frontImage: crop,
              backImage: null,
              side: 'front',
              code: '',
              clarity: 'unclear',
              analyzing: false,
            });
          }
        }
      } catch {
        // 出问题就退化成单张添加（用原图）
        const imageData = await readImageFile(file);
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
    setAnalyzeProgress(null);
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
      const code = pi.code.trim();
      const existing = code ? items.find((it) => it.code.trim().toLowerCase() === code.toLowerCase()) : undefined;

      if (existing) {
        // 代码已存在 → 补缺失的面
        const frontImg = existing.images.find((im) => im.side === 'front');
        const backImg = existing.images.find((im) => im.side === 'back');
        // 如果已有正面，把新图当成反面；如果已有反面，新图当正面；都没有则两面都添加
        if (pi.frontImage && (!frontImg || !frontImg.imageData)) {
          setItemImage(existing.id, {
            id: generateId(),
            imageData: pi.frontImage,
            side: 'front',
            autoDetected: false,
          });
        } else if (pi.frontImage && (!backImg || !backImg.imageData)) {
          setItemImage(existing.id, {
            id: generateId(),
            imageData: pi.frontImage,
            side: 'back',
            autoDetected: false,
          });
        }
        if (pi.backImage && (!backImg || !backImg.imageData)) {
          setItemImage(existing.id, {
            id: generateId(),
            imageData: pi.backImage,
            side: 'back',
            autoDetected: false,
          });
        }
        // 更新清晰度和收藏状态
        if (pi.clarity === 'clear') {
          useAppStore.getState().updateItem(existing.id, { clarity: 'clear', owned: true });
        } else {
          useAppStore.getState().updateItem(existing.id, { owned: true });
        }
        merged++;
      } else {
        // 新建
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
          code,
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
      alert(`已保存！新增 ${added} 个到图鉴${merged > 0 ? `，并合并了 ${merged} 个已有物品的正反面` : ''}`);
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
        <p>上传整面棱石照片，自动切割成心形卡片</p>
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
            <p>正在分析图片 {analyzeProgress ? `${analyzeProgress.current}/${analyzeProgress.total}` : ''}...</p>
            <p className="small-hint" style={{ marginTop: 4, opacity: 0.7 }}>（自动切割心形位置 + 检测有几个棱石）</p>
          </div>
        )}

        {/* 待保存物品列表 */}
        {pendingItems.length > 0 && !isAnalyzing && (
          <>
            <div className="result-summary">
              <Check size={16} />
              <span>检测到 {pendingItems.length} 个物品，输入代码后保存到图鉴</span>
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
                    <div className="scan-heart-preview">
                      <FlipCard item={pi} />
                    </div>

                    <div className="pending-form">
                      <label className="form-label">代码（如 11-045）</label>
                      <input
                        type="text"
                        className="form-input"
                        value={pi.code}
                        placeholder="输入代码，系统用来查重合并"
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
            <p>上传整面棱石的照片，系统会自动切割出每一个心形。</p>
            <p className="small-hint">（也可以上传单个棱石的正反面，系统会当成 1 个物品）</p>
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

