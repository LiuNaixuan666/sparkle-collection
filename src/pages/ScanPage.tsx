import { useState, useEffect } from 'react';
import { Sparkles, RotateCcw, Plus, Check, Camera, Trash2, X, ChevronRight } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { generateId, readImageFile, cropRegionAt } from '../utils/helpers';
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

interface Marker {
  id: string;
  relX: number; // 0~1
  relY: number; // 0~1
}

interface PhotoToMark {
  id: string;
  imageData: string;
  markers: Marker[];
  cropSize: number; // 0~1 相对于短边，默认 0.22
}

export function ScanPage() {
  const { addItem, items, setItemImage } = useAppStore();
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [photos, setPhotos] = useState<PhotoToMark[]>([]);
  const [selectedType, setSelectedType] = useState<ItemType>('prism');
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileArr = Array.from(files).filter((f) => f.size <= 8 * 1024 * 1024);
    const newPhotos: PhotoToMark[] = [];
    for (const file of fileArr) {
      const data = await readImageFile(file);
      newPhotos.push({ id: generateId(), imageData: data, markers: [], cropSize: 0.22 });
    }
    setPhotos((prev) => [...prev, ...newPhotos]);
    // 如果是第一次添加，当前索引就是新添加的第一张
    if (photos.length === 0) setCurrentPhotoIndex(0);
    e.target.value = '';
  };

  // 为每个标记生成裁剪预览图
  const [previewImages, setPreviewImages] = useState<Record<string, string>>({});
  
  // 当 markers 或 cropSize 变化时，异步生成裁剪预览
  useEffect(() => {
    const photo = photos[currentPhotoIndex];
    if (!photo) return;
    
    photo.markers.forEach(async (marker) => {
      const key = `${photo.id}-${marker.id}`;
      if (!previewImages[key]) {
        const crop = await cropRegionAt(photo.imageData, marker.relX, marker.relY, photo.cropSize);
        setPreviewImages((prev) => ({ ...prev, [key]: crop }));
      }
    });
  }, [photos, currentPhotoIndex]);

  // 在图片上点击 → 添加/删除标记
  const handleTapOnPhoto = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    const rect = container.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return;

    const currentPhoto = photos[currentPhotoIndex];
    if (!currentPhoto) return;
    
    // 检查是否点到了已有的标记附近（使用更小的点击范围）
    const existingIdx = currentPhoto.markers.findIndex(
      (m) => Math.abs(m.relX - relX) < currentPhoto.cropSize / 3 && Math.abs(m.relY - relY) < currentPhoto.cropSize / 3
    );
    if (existingIdx >= 0) {
      // 删除这个标记
      setPhotos((prev) => prev.map((p, idx) => {
        if (idx !== currentPhotoIndex) return p;
        return { ...p, markers: p.markers.filter((_, i) => i !== existingIdx) };
      }));
      return;
    }
    
    // 添加新标记
    setPhotos((prev) => prev.map((p, idx) => {
      if (idx !== currentPhotoIndex) return p;
      return { ...p, markers: [...p.markers, { id: generateId(), relX, relY }] };
    }));
  };

  const removeMarker = (photoId: string, markerId: string) => {
    setPhotos((prev) => prev.map((p) => p.id === photoId ? { ...p, markers: p.markers.filter((m) => m.id !== markerId) } : p));
  };

  const updateCropSize = (photoId: string, size: number) => {
    setPhotos((prev) => prev.map((p) => p.id === photoId ? { ...p, cropSize: size } : p));
  };

  const removePhoto = (photoId: string) => {
    setPhotos((prev) => {
      const result = prev.filter((p) => p.id !== photoId);
      // 如果删除的是当前项，或当前索引超出了，调整索引
      if (currentPhotoIndex >= result.length) {
        setCurrentPhotoIndex(Math.max(0, result.length - 1));
      }
      return result;
    });
  };

  // 把所有标记转换为待保存物品
  const convertPhotosToItems = async () => {
    const newItems: PendingItem[] = [];
    for (const photo of photos) {
      if (photo.markers.length === 0) {
        // 没有标记 → 整张图当成 1 个物品
        newItems.push({ id: generateId(), frontImage: photo.imageData, backImage: null, side: 'front', code: '', clarity: 'unclear', analyzing: false });
      } else {
        for (const marker of photo.markers) {
          const crop = await cropRegionAt(photo.imageData, marker.relX, marker.relY, photo.cropSize);
          newItems.push({ id: generateId(), frontImage: crop, backImage: null, side: 'front', code: '', clarity: 'unclear', analyzing: false });
        }
      }
    }
    setPendingItems((prev) => [...prev, ...newItems]);
    setPhotos([]);
    setCurrentPhotoIndex(0);
  };

  const handleUpdateItem = (id: string, patch: Partial<PendingItem>) => {
    setPendingItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (id: string) => {
    setPendingItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleSwapSide = (id: string) => {
    setPendingItems((prev) => prev.map((it) => (it.id === id ? { ...it, frontImage: it.backImage, backImage: it.frontImage, side: it.side === 'front' ? 'back' : 'front' } : it)));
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
    let added = 0, merged = 0;
    for (const pi of pendingItems) {
      const code = pi.code.trim();
      const existing = code ? items.find((it) => it.code.trim().toLowerCase() === code.toLowerCase()) : undefined;
      if (existing) {
        const frontImg = existing.images.find((im) => im.side === 'front');
        const backImg = existing.images.find((im) => im.side === 'back');
        if (pi.frontImage && (!frontImg || !frontImg.imageData)) {
          setItemImage(existing.id, { id: generateId(), imageData: pi.frontImage, side: 'front', autoDetected: false });
        } else if (pi.frontImage && (!backImg || !backImg.imageData)) {
          setItemImage(existing.id, { id: generateId(), imageData: pi.frontImage, side: 'back', autoDetected: false });
        }
        if (pi.backImage && (!backImg || !backImg.imageData)) {
          setItemImage(existing.id, { id: generateId(), imageData: pi.backImage, side: 'back', autoDetected: false });
        }
        if (pi.clarity === 'clear') useAppStore.getState().updateItem(existing.id, { clarity: 'clear', owned: true });
        else useAppStore.getState().updateItem(existing.id, { owned: true });
        merged++;
      } else {
        const front: ItemImage = pi.frontImage ? { id: generateId(), imageData: pi.frontImage, side: 'front', autoDetected: true } : { id: generateId(), imageData: null, side: 'front', autoDetected: false };
        const back: ItemImage = pi.backImage ? { id: generateId(), imageData: pi.backImage, side: 'back', autoDetected: true } : { id: generateId(), imageData: null, side: 'back', autoDetected: false };
        const newItem: CollectionItem = { id: generateId(), type: selectedType, name: '', code, images: [front, back], clarity: pi.clarity, owned: true, dateAdded: Date.now() };
        addItem(newItem);
        added++;
      }
    }
    if (added > 0 || merged > 0) alert(`已保存！新增 ${added} 个到图鉴${merged > 0 ? `，并合并了 ${merged} 个已有物品的正反面` : ''}`);
    setPendingItems([]);
  };

  const handleReset = () => {
    setPendingItems([]);
    setPhotos([]);
    setCurrentPhotoIndex(0);
  };

  // ===== 界面渲染 =====
  const showMarkMode = photos.length > 0 && pendingItems.length === 0;
  const showItemsMode = pendingItems.length > 0;

  const currentPhoto = showMarkMode ? photos[currentPhotoIndex] : null;
  const totalMarkers = photos.reduce((sum, p) => sum + Math.max(1, p.markers.length), 0);

  return (
    <div className="scan-page">
      <header className="page-header">
        <h1><Sparkles size={22} />扫描识别</h1>
        <p>{showMarkMode ? '在图片上点一下每个物品，再次点击可取消' : showItemsMode ? '为每个物品填写代码信息' : '上传整面棱石/卡片的照片'}</p>
      </header>

      <div className="scan-content">
        {/* 类型选择器 */}
        {!showItemsMode && (
          <div className="type-switcher">
            <button className={`type-btn prism ${selectedType === 'prism' ? 'selected' : ''}`} onClick={() => setSelectedType('prism')}>棱石</button>
            <button className={`type-btn card ${selectedType === 'card' ? 'selected' : ''}`} onClick={() => setSelectedType('card')}>卡片</button>
          </div>
        )}

        {/* 上传按钮 */}
        {!showItemsMode && (
          <div className="upload-buttons">
            <label className="upload-btn primary">
              <Plus size={18} />
              {photos.length === 0 ? '从相册选择' : '再添加一些图片'}
              <input type="file" accept="image/*" multiple onChange={handleFileChange} className="file-input-hidden" />
            </label>
            <label className="upload-btn secondary">
              <Camera size={18} />
              拍照
              <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="file-input-hidden" />
            </label>
          </div>
        )}

        {/* ====== 标记模式：显示图片让用户点击标记 ====== */}
        {showMarkMode && currentPhoto && (
          <>
            <div className="mark-summary">
              <span>📸 第 {currentPhotoIndex + 1} / {photos.length} 张</span>
              <span>已标记 {currentPhoto.markers.length} 个</span>
            </div>

            {/* 图片缩略图切换行 */}
            {photos.length > 1 && (
              <div className="photo-thumbs-row">
                {photos.map((p, idx) => (
                  <div key={p.id} className={`photo-thumb ${idx === currentPhotoIndex ? 'active' : ''}`} onClick={() => setCurrentPhotoIndex(idx)}>
                    <img src={p.imageData} alt="" />
                    <span className="photo-thumb-badge">{Math.max(1, p.markers.length)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* 点击标记区 */}
            <div className="mark-image-wrapper" onClick={handleTapOnPhoto}>
              <img src={currentPhoto.imageData} alt="" draggable={false} />
              {currentPhoto.markers.map((m, idx) => (
                <div key={m.id}
                  className="mark-dot"
                  style={{
                    left: `${m.relX * 100}%`,
                    top: `${m.relY * 100}%`,
                    width: `${currentPhoto.cropSize * 100}%`,
                    aspectRatio: '1 / 1',
                  }}
                  onClick={(e) => {
                    // 阻止冒泡，点到标记圆圈 → 删除这个标记
                    e.stopPropagation();
                    removeMarker(currentPhoto.id, m.id);
                  }}
                >
                  <div className="mark-dot-inner">{idx + 1}</div>
                </div>
              ))}
            </div>

            {/* 裁剪大小控制 */}
            <div className="mark-controls">
              <label className="mark-size-label">
                裁剪框大小：
                <input
                  type="range"
                  min="0.10"
                  max="0.40"
                  step="0.01"
                  value={currentPhoto.cropSize}
                  onChange={(e) => updateCropSize(currentPhoto.id, parseFloat(e.target.value))}
                  className="mark-size-slider"
                />
                <span className="mark-size-value">{Math.round(currentPhoto.cropSize * 100)}%</span>
              </label>
            </div>

            {/* 预览当前标记（使用真实裁剪的图片）*/}
            {currentPhoto.markers.length > 0 && (
              <div className="mark-preview-row">
                {currentPhoto.markers.map((m, idx) => {
                  const key = `${currentPhoto.id}-${m.id}`;
                  const preview = previewImages[key];
                  return (
                    <div className="mark-preview-item" key={m.id}>
                      <div className="mark-preview-img-wrapper">
                        {preview ? (
                          <img
                            src={preview}
                            alt=""
                            className="mark-preview-img"
                          />
                        ) : (
                          <div className="mark-preview-placeholder">...</div>
                        )}
                      </div>
                      <span className="mark-preview-index">#{idx + 1}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 说明 */}
            <div className="mark-hint">
              💡 点击图片上的每个物品添加标记；再次点击可删除；调整滑块改变裁剪范围
            </div>

            {/* 确认按钮 */}
            <button className="confirm-save-btn" onClick={convertPhotosToItems}>
              <Check size={18} />
              确认并继续（共 {totalMarkers} 个物品）
            </button>

            <button className="reset-btn danger" onClick={handleReset}>
              <RotateCcw size={14} />
              清空重新开始
            </button>
          </>
        )}

        {/* ====== 待保存物品列表 ====== */}
        {showItemsMode && (
          <>
            <div className="result-summary">
              <Check size={16} />
              <span>{pendingItems.length} 个物品，输入代码后保存到图鉴</span>
            </div>

            <div className="pending-list">
              {pendingItems.map((pi, idx) => (
                <div className="pending-card" key={pi.id}>
                  <div className="pending-card-top">
                    <span className="pending-index">#{idx + 1}</span>
                    {pi.clarity === 'unclear' && <span className="tag unclear">需手动填代码</span>}
                    <button className="small-btn danger" onClick={() => handleRemoveItem(pi.id)}>
                      <Trash2 size={12} />删除
                    </button>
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

        {/* ====== 空状态 ====== */}
        {!showMarkMode && !showItemsMode && (
          <div className="empty-state scan-empty">
            <Sparkles size={56} className="empty-icon" />
            <h2>还没有上传图片</h2>
            <p>上传照片，然后在图片上点击每个物品进行标记</p>
            <p className="small-hint">（比自动识别更准确，点击一下就好）</p>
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
            {front ? <img src={front} alt="正面" className="heart-img" /> : <div className="heart-placeholder"><span className="placeholder-text">正面暂缺</span></div>}
          </div>
        </div>
        <div className="flip-face flip-back">
          <div className="heart-container">
            {back ? <img src={back} alt="背面" className="heart-img" /> : <div className="heart-placeholder"><span className="placeholder-text">背面暂缺</span></div>}
          </div>
        </div>
      </div>
      <div className="flip-hint small">点击翻转查看{flipped ? '正面' : '背面'}</div>
    </div>
  );
}
