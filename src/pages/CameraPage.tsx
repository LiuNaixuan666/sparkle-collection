import { useState, useRef, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { ImageUploader } from '../components/ImageUploader';
import { RecognitionResult } from '../components/RecognitionResult';
import { useAppStore } from '../store/useAppStore';
import { generateId, assignSideToImage } from '../utils/helpers';
import { ItemType, ItemImage } from '../types';

interface PendingImage {
  id: string;
  imageData: string;
  side: 'front' | 'back';
  autoDetected: boolean;
  analyzing: boolean;
}

export function CameraPage() {
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [detectingSide, setDetectingSide] = useState(false);
  const { addToCollection, collection } = useAppStore();
  const uploaderRef = useRef<{ trigger: () => void } | null>(null);

  const handleImageSelected = async (data: string) => {
    setIsLoading(true);
    setDetectingSide(true);

    const newImageId = generateId();
    const newImage: PendingImage = {
      id: newImageId,
      imageData: data,
      side: 'front',
      autoDetected: false,
      analyzing: true,
    };

    setPendingImages((prev) => [...prev, newImage]);

    const { side, autoDetected } = await assignSideToImage(data, pendingImages.map(p => ({
      id: p.id,
      imageData: p.imageData,
      side: p.side,
    })));

    setPendingImages((prev) =>
      prev.map((img) =>
        img.id === newImageId
          ? { ...img, side, autoDetected, analyzing: false }
          : img
      )
    );

    setDetectingSide(false);
    setIsLoading(false);
  };

  const handleAddToCollection = (name: string, type: ItemType) => {
    if (pendingImages.length === 0) return;

    const images: ItemImage[] = pendingImages.map((p) => ({
      id: p.id,
      imageData: p.imageData,
      side: p.side,
      autoDetected: p.autoDetected,
    }));

    addToCollection({
      id: generateId(),
      type,
      name,
      images,
      dateAdded: Date.now(),
    });

    setPendingImages([]);
    alert(`已添加 "${name}" ${images.length > 1 ? '(含正反面)' : ''}到你的收藏！`);
  };

  const handleSwapSide = (imageId: string) => {
    setPendingImages((prev) =>
      prev.map((img) =>
        img.id === imageId
          ? { ...img, side: img.side === 'front' ? 'back' : 'front', autoDetected: false }
          : img
      )
    );
  };

  const handleRemoveImage = (imageId: string) => {
    setPendingImages((prev) => prev.filter((img) => img.id !== imageId));
  };

  const handleClear = () => {
    setPendingImages([]);
    setIsLoading(false);
  };

  const handleContinueUpload = () => {
    uploaderRef.current?.trigger();
  };

  return (
    <div className="camera-page">
      <header className="page-header">
        <h1>
          <Sparkles size={24} />
          识别
        </h1>
        <p>上传棱石或卡片照片，支持正反面识别</p>
      </header>

      <div className="camera-content">
        {pendingImages.length === 0 ? (
          <ImageUploader
            ref={uploaderRef}
            onImageSelected={handleImageSelected}
            isLoading={isLoading}
          />
        ) : (
          <RecognitionResult
            images={pendingImages}
            isLoading={isLoading}
            detectingSide={detectingSide}
            onAddToCollection={handleAddToCollection}
            onClear={handleClear}
            onSwapSide={handleSwapSide}
            onRemoveImage={handleRemoveImage}
            onContinueUpload={handleContinueUpload}
            collectionSize={collection.length}
          />
        )}
      </div>

      <div className="camera-info">
        <h3>温馨提示</h3>
        <ul>
          <li>• 请确保光线充足，图片清晰</li>
          <li>• 系统会自动尝试识别正反面</li>
          <li>• 可以上传多张图片（正反面）</li>
          <li>• 如果识别错误，可以手动切换正反面</li>
        </ul>
      </div>
    </div>
  );
}
