import { useState } from 'react';
import { Camera, Heart, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { generateId, recognizePrismCode, makeThumbnail, readImageFile } from '../utils/helpers';
import { CollectionItem, ItemType } from '../types';

export function CameraPage() {
  const { addItem } = useAppStore();
  const [type, setType] = useState<ItemType>('prism');
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [clarity, setClarity] = useState<'clear' | 'unclear'>('clear');
  const [owned, setOwned] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'front' | 'back'
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setProcessing(true);
    try {
      const originalData = await readImageFile(files[0]);
      if (side === 'front') {
        setFrontImage(originalData);
        const detected = await recognizePrismCode(originalData);
        if (detected && !code) {
          setCode(detected);
        }
        if (type === 'prism' && detected === '') {
          setClarity('unclear');
        }
      } else {
        setBackImage(originalData);
      }
    } catch (err) {
      alert('图片处理失败，请重试');
    } finally {
      setProcessing(false);
    }
    e.target.value = '';
  };

  const handleSave = () => {
    if (!frontImage && !backImage && !code.trim()) {
      alert('请至少上传一张图片或填写代码');
      return;
    }
    const images = [];
    if (frontImage) {
      images.push({
        id: generateId(),
        imageData: frontImage,
        side: 'front' as const,
      });
    }
    if (backImage) {
      images.push({
        id: generateId(),
        imageData: backImage,
        side: 'back' as const,
      });
    }
    if (!frontImage) {
      images.push({
        id: generateId(),
        imageData: null,
        side: 'front' as const,
      });
    }
    if (!backImage) {
      images.push({
        id: generateId(),
        imageData: null,
        side: 'back' as const,
      });
    }

    const newItem: CollectionItem = {
      id: generateId(),
      type,
      name: name.trim(),
      code: code.trim() || '',
      images,
      clarity,
      owned,
      dateAdded: Date.now(),
    };
    addItem(newItem);
    setFrontImage(null);
    setBackImage(null);
    setCode('');
    setName('');
    setClarity('clear');
    setOwned(true);
    setSuccessMessage('已加入图鉴！');
    setTimeout(() => setSuccessMessage(''), 2000);
  };

  return (
    <div className="camera-page">
      <header className="page-header">
        <h1>
          <Camera size={24} />
          单个物品添加
        </h1>
        <p>上传一个物品的正反面照片</p>
      </header>

      <div className="type-switcher">
        <button className={`type-btn prism ${type === 'prism' ? 'selected' : ''}`} onClick={() => setType('prism')}>棱石</button>
        <button className={`type-btn card ${type === 'card' ? 'selected' : ''}`} onClick={() => setType('card')}>卡片</button>
      </div>

      <div className="single-upload-zone">
        <div className="upload-slot front-slot">
          <label className="upload-slot-label">
            <div className="slot-preview">
              {frontImage ? (
                <img src={frontImage} alt="正面" />
              ) : (
                <div className="slot-placeholder">
                  <Sparkles size={32} />
                  <span>正面</span>
                </div>
              )}
            </div>
            <span className="slot-text">点击上传正面</span>
            <input
              type="file"
              accept="image/*"
              className="file-input-hidden"
              onChange={(e) => handleFileChange(e, 'front')}
            />
          </label>
        </div>
        <div className="upload-slot back-slot">
          <label className="upload-slot-label">
            <div className="slot-preview">
              {backImage ? (
                <img src={backImage} alt="背面" />
              ) : (
                <div className="slot-placeholder">
                  <Sparkles size={32} />
                  <span>背面（可空）</span>
                </div>
              )}
            </div>
            <span className="slot-text">点击上传背面</span>
            <input
              type="file"
              accept="image/*"
              className="file-input-hidden"
              onChange={(e) => handleFileChange(e, 'back')}
            />
          </label>
        </div>
      </div>

      <div className="single-form-area">
        <div className="form-group">
          <label className="form-label">代码（棱石编号）</label>
          <input
            type="text"
            className="form-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="例如 11-045（可自动识别）"
          />
        </div>

        <div className="form-group">
          <label className="form-label">名称（可选）</label>
          <input
            type="text"
            className="form-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="给它起个名字"
          />
        </div>

        <div className="form-group">
          <label className="form-label">清晰度</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`small-btn ${clarity === 'clear' ? 'primary' : ''}`}
              onClick={() => setClarity('clear')}
            >
              清晰
            </button>
            <button
              className={`small-btn ${clarity === 'unclear' ? 'primary' : ''}`}
              onClick={() => setClarity('unclear')}
            >
              不明确
            </button>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">状态</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`small-btn ${owned ? 'primary' : ''}`}
              onClick={() => setOwned(true)}
            >
              已拥有（收藏）
            </button>
            <button
              className={`small-btn ${!owned ? 'primary' : ''}`}
              onClick={() => setOwned(false)}
            >
              想要（仅图鉴）
            </button>
          </div>
        </div>

        <button className="confirm-save-btn" onClick={handleSave} disabled={processing}>
          {processing ? '处理中...' : '加入图鉴'}
        </button>

        {successMessage && <p className="success-message">{successMessage}</p>}
      </div>
    </div>
  );
}
