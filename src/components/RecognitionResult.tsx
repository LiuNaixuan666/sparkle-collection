import { useState, useRef } from 'react';
import { RotateCcw, Plus, X, Sparkles, RefreshCw, Loader2, Upload } from 'lucide-react';
import { ItemType } from '../types';

interface PendingImage {
  id: string;
  imageData: string;
  side: 'front' | 'back';
  autoDetected: boolean;
  analyzing: boolean;
}

interface RecognitionResultProps {
  images: PendingImage[];
  isLoading: boolean;
  detectingSide: boolean;
  onAddToCollection: (name: string, type: ItemType) => void;
  onClear: () => void;
  onSwapSide: (imageId: string) => void;
  onRemoveImage: (imageId: string) => void;
  onImageSelected: (imageData: string) => void;
  collectionSize: number;
}

export function RecognitionResult({
  images,
  isLoading,
  detectingSide,
  onAddToCollection,
  onClear,
  onSwapSide,
  onRemoveImage,
  onImageSelected,
  collectionSize,
}: RecognitionResultProps) {
  const [name, setName] = useState('');
  const [selectedType, setSelectedType] = useState<ItemType | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasFront = images.some((i) => i.side === 'front');
  const hasBack = images.some((i) => i.side === 'back');
  const frontImage = images.find((i) => i.side === 'front');
  const backImage = images.find((i) => i.side === 'back');
  const canSubmit = images.length > 0 && name.trim() && selectedType;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('图片大小不能超过5MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 800;
        let width = img.width;
        let height = img.height;

        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.8);
          onImageSelected(compressed);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (isLoading && images.length === 0) {
    return (
      <div className="recognition-result loading">
        <Loader2 size={48} className="spin" />
        <p>正在分析图片...</p>
      </div>
    );
  }

  const handleSubmit = () => {
    if (!canSubmit) return;
    onAddToCollection(name.trim(), selectedType!);
    setName('');
    setSelectedType(null);
  };

  return (
    <div className="recognition-result">
      <div className="result-summary">
        <div className="summary-icon">
          <Sparkles size={20} />
        </div>
        <div>
          <strong>已上传 {images.length} 张图片</strong>
          {hasFront && hasBack ? (
            <span className="summary-badge complete">正反面完整 ✓</span>
          ) : hasFront ? (
            <span className="summary-badge partial">缺少反面</span>
          ) : hasBack ? (
            <span className="summary-badge partial">缺少正面</span>
          ) : null}
        </div>
      </div>

      <div className="images-preview">
        {images.map((img) => (
          <div key={img.id} className="preview-card">
            <div className="preview-image-wrap">
              <img src={img.imageData} alt={img.side === 'front' ? '正面' : '背面'} />
              {img.analyzing ? (
                <div className="preview-overlay analyzing">
                  <Loader2 size={24} className="spin" />
                  <span>分析中...</span>
                </div>
              ) : null}
            </div>

            <div className="preview-info">
              <div className="side-label">
                {img.side === 'front' ? '正面' : '背面'}
                {img.autoDetected && !img.analyzing ? (
                  <span className="auto-tag">自动</span>
                ) : null}
              </div>
              <div className="preview-actions">
                <button className="swap-btn" onClick={() => onSwapSide(img.id)} title="切换正反面">
                  <RefreshCw size={14} />
                  切换
                </button>
                <button className="remove-btn" onClick={() => onRemoveImage(img.id)} title="删除">
                  <X size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}

        <div className="preview-card add-more">
          <label className="add-more-label" htmlFor="add-more-input">
            <Plus size={32} />
            <span>添加{!hasFront ? '正面' : !hasBack ? '反面' : '更多图片'}</span>
          </label>
          <input
            id="add-more-input"
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="file-input-hidden"
          />
        </div>
      </div>

      <div className="result-actions">
        <p className="result-hint">请选择类型并输入名称</p>

        <div className="input-group">
          <input
            type="text"
            placeholder="输入名称（如：春音艾菈 03-05）"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="name-input"
          />
        </div>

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

        <div className="action-buttons">
          <button className="clear-btn" onClick={onClear}>
            <RotateCcw size={16} />
            重新开始
          </button>
          <button
            className="submit-btn"
            onClick={handleSubmit}
            disabled={!canSubmit}
          >
            添加到收藏
          </button>
        </div>
      </div>

      <div className="collection-tip">
        当前收藏：{collectionSize} 件
      </div>
    </div>
  );
}
