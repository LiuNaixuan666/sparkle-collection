import { useState, useRef } from 'react';
import { ScanLine, Camera, Upload, Plus, Check, X, Sparkles, ArrowRight } from 'lucide-react';
import { ImageUploader } from '../components/ImageUploader';
import { GridCutter } from '../components/GridCutter';
import { useAppStore } from '../store/useAppStore';
import { generateId, assignSideToImage } from '../utils/helpers';
import { ItemType, ItemImage, ExtractedItem, MatchResult } from '../types';

type ScanStep = 'upload' | 'crop' | 'match' | 'review';

interface PendingCrop {
  id: string;
  imageData: string;
  side: 'front' | 'back';
  autoDetected: boolean;
}

export function ScanPage() {
  const [step, setStep] = useState<ScanStep>('upload');
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [crops, setCrops] = useState<string[]>([]);
  const [pendingCrops, setPendingCrops] = useState<PendingCrop[]>([]);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedType, setSelectedType] = useState<ItemType>('prism');

  const { collection, gallery, addToGallery, addToCollection } = useAppStore();
  const uploaderRef = useRef<{ trigger: () => void } | null>(null);

  const handleImageSelected = (data: string) => {
    setOriginalImage(data);
    setStep('crop');
  };

  const handleCropsComplete = async (cropImages: string[]) => {
    setCrops(cropImages);
    setIsLoading(true);

    const processed: PendingCrop[] = [];
    for (let i = 0; i < cropImages.length; i++) {
      const { side, autoDetected } = await assignSideToImage(cropImages[i], []);
      processed.push({
        id: generateId(),
        imageData: cropImages[i],
        side,
        autoDetected,
      });
    }

    setPendingCrops(processed);
    performMatching(processed);
    setStep('match');
    setIsLoading(false);
  };

  const performMatching = (items: PendingCrop[]) => {
    const results: MatchResult[] = items.map((item, index) => {
      const matchedCollection = collection.find((c) =>
        c.images.some((img) => {
          return simpleImageCompare(img.imageData, item.imageData);
        })
      );

      const matchedGallery = matchedCollection
        ? null
        : gallery.find((g) => g.imageUrl && simpleImageCompare(g.imageUrl, item.imageData));

      let status: 'owned' | 'in_gallery' | 'new' = 'new';
      let confidence = 0;

      if (matchedCollection) {
        status = 'owned';
        confidence = 0.9;
      } else if (matchedGallery) {
        status = 'in_gallery';
        confidence = 0.7;
      }

      const result: MatchResult = {
        extractedItem: {
          id: item.id,
          imageData: item.imageData,
          originalIndex: index,
        },
        matchedCollectionItem: matchedCollection || null,
        matchedGalleryItem: matchedGallery,
        status,
        confidence,
      };

      return result;
    });

    setMatchResults(results);
    setStep('review');
  };

  const simpleImageCompare = (img1: string, img2: string): boolean => {
    if (!img1 || !img2) return false;
    const data1 = img1.slice(-50);
    const data2 = img2.slice(-50);
    return data1 === data2;
  };

  const handleToggleOwned = (index: number) => {
    setMatchResults((prev) =>
      prev.map((r, i) => {
        if (i !== index) return r;
        const newStatus = r.status === 'owned' ? 'new' : 'owned';
        return { ...r, status: newStatus, matchedCollectionItem: newStatus === 'owned' ? r.matchedCollectionItem : null };
      })
    );
  };

  const handleAddToGallery = (result: MatchResult) => {
    const name = prompt('请输入这个棱石/卡片的名称：');
    if (!name) return;

    addToGallery({
      id: generateId(),
      type: selectedType,
      name,
      category: '',
      description: '',
      rarity: '',
      imageUrl: result.extractedItem.imageData,
      dateAdded: Date.now(),
      source: 'gallery',
    });

    setMatchResults((prev) =>
      prev.map((r) =>
        r.extractedItem.id === result.extractedItem.id
          ? { ...r, status: 'in_gallery' as const }
          : r
      )
    );
  };

  const handleAddAllNewToGallery = () => {
    const newItems = matchResults.filter((r) => r.status === 'new');
    if (newItems.length === 0) return;

    const allNames = prompt(
      `为 ${newItems.length} 个新物品输入名称（用逗号分隔）：\n格式：名称1, 名称2, 名称3`
    );

    if (!allNames) return;

    const names = allNames.split(',').map((n) => n.trim()).filter(Boolean);
    if (names.length < newItems.length) {
      alert('名称数量不足，将只添加前 ' + names.length + ' 个');
    }

    newItems.forEach((result, idx) => {
      const name = names[idx] || `未命名${idx + 1}`;
      addToGallery({
        id: generateId(),
        type: selectedType,
        name,
        category: '',
        description: '',
        rarity: '',
        imageUrl: result.extractedItem.imageData,
        dateAdded: Date.now(),
        source: 'gallery',
      });

      setMatchResults((prev) =>
        prev.map((r) =>
          r.extractedItem.id === result.extractedItem.id
            ? { ...r, status: 'in_gallery' as const }
            : r
        )
      );
    });
  };

  const handleConfirmAndSave = () => {
    const ownedItems = matchResults.filter((r) => r.status === 'owned');

    if (ownedItems.length > 0) {
      const baseName = prompt('这组物品的名称（如：春音艾菈套装）：');
      if (!baseName) return;

      ownedItems.forEach((result, idx) => {
        const name = ownedItems.length === 1 ? baseName : `${baseName} #${idx + 1}`;
        const images: ItemImage[] = [
          {
            id: generateId(),
            imageData: result.extractedItem.imageData,
            side: pendingCrops.find((p) => p.id === result.extractedItem.id)?.side || 'front',
          },
        ];

        addToCollection({
          id: generateId(),
          type: selectedType,
          name,
          images,
          dateAdded: Date.now(),
        });
      });
    }

    alert('已保存！');
    handleReset();
  };

  const handleReset = () => {
    setStep('upload');
    setOriginalImage(null);
    setCrops([]);
    setPendingCrops([]);
    setMatchResults([]);
  };

  const ownedCount = matchResults.filter((r) => r.status === 'owned').length;
  const newCount = matchResults.filter((r) => r.status === 'new').length;
  const galleryCount = matchResults.filter((r) => r.status === 'in_gallery').length;

  return (
    <div className="scan-page">
      <header className="page-header">
        <h1>
          <ScanLine size={24} />
          扫描识别
        </h1>
        <p>上传商品图，识别哪些你有、哪些你没有</p>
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
            ref={uploaderRef}
            onImageSelected={handleImageSelected}
            isLoading={isLoading}
          />

          <div className="scan-info">
            <h3>使用方法</h3>
            <ul>
              <li>1. 选择要扫描的物品类型（棱石/卡片）</li>
              <li>2. 上传包含多个物品的图片</li>
              <li>3. 设置网格分割（几行几列）</li>
              <li>4. 系统会自动识别你已有的物品</li>
              <li>5. 确认后，未有的物品可一键加入图鉴</li>
            </ul>
          </div>
        </div>
      )}

      {step === 'crop' && originalImage && (
        <div className="scan-content">
          <GridCutter
            imageData={originalImage}
            onComplete={handleCropsComplete}
            onCancel={handleReset}
          />
        </div>
      )}

      {(step === 'match' || (step === 'review' && isLoading)) && (
        <div className="scan-content">
          <div className="matching-progress">
            <div className="matching-spinner" />
            <p>正在分析 {crops.length} 个物品...</p>
          </div>
        </div>
      )}

      {step === 'review' && !isLoading && (
        <div className="scan-content">
          <div className="match-summary">
            <div className="summary-stat owned">
              <Check size={18} />
              <span>已有 {ownedCount}</span>
            </div>
            <div className="summary-stat new">
              <Sparkles size={18} />
              <span>新物品 {newCount}</span>
            </div>
            <div className="summary-stat gallery">
              <ArrowRight size={18} />
              <span>图鉴 {galleryCount}</span>
            </div>
          </div>

          <div className="match-results">
            {matchResults.map((result, index) => (
              <div key={result.extractedItem.id} className={`match-card ${result.status}`}>
                <div className="match-image">
                  <img src={result.extractedItem.imageData} alt={`物品 ${index + 1}`} />
                  {result.status === 'owned' && (
                    <div className="match-badge owned-badge">
                      <Check size={14} />
                      已拥有
                    </div>
                  )}
                  {result.status === 'new' && (
                    <div className="match-badge new-badge">
                      <Sparkles size={14} />
                      新物品
                    </div>
                  )}
                  {result.status === 'in_gallery' && (
                    <div className="match-badge gallery-badge">
                      <ArrowRight size={14} />
                      已在图鉴
                    </div>
                  )}
                </div>

                <div className="match-actions">
                  {result.status !== 'owned' && (
                    <button
                      className="mark-owned-btn"
                      onClick={() => handleToggleOwned(index)}
                    >
                      <Check size={14} />
                      标记为已有
                    </button>
                  )}
                  {result.status === 'owned' && (
                    <button
                      className="unmark-owned-btn"
                      onClick={() => handleToggleOwned(index)}
                    >
                      <X size={14} />
                      取消已有
                    </button>
                  )}
                  {result.status === 'new' && (
                    <button
                      className="add-gallery-btn"
                      onClick={() => handleAddToGallery(result)}
                    >
                      <Plus size={14} />
                      加入图鉴
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {newCount > 0 && (
            <button className="add-all-btn" onClick={handleAddAllNewToGallery}>
              <Sparkles size={18} />
              一键将 {newCount} 个新物品加入图鉴
            </button>
          )}

          <button className="confirm-save-btn" onClick={handleConfirmAndSave}>
            <Check size={18} />
            确认并保存已有的 {ownedCount} 件物品
          </button>

          <button className="reset-btn" onClick={handleReset}>
            重新扫描
          </button>
        </div>
      )}
    </div>
  );
}
