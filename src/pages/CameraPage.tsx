import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { ImageUploader } from '../components/ImageUploader';
import { RecognitionResult } from '../components/RecognitionResult';
import { useAppStore } from '../store/useAppStore';
import { generateId } from '../utils/helpers';
import { ItemType } from '../types';

export function CameraPage() {
  const [imageData, setImageData] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { addToCollection } = useAppStore();

  const handleImageSelected = (data: string) => {
    setIsLoading(true);
    setImageData(data);

    setTimeout(() => {
      setIsLoading(false);
    }, 1500);
  };

  const handleAddToCollection = (name: string, type: ItemType) => {
    if (!imageData) return;

    addToCollection({
      id: generateId(),
      type,
      name,
      imageData,
      dateAdded: Date.now(),
    });

    setImageData(null);
    alert(`已添加 "${name}" 到你的收藏！`);
  };

  const handleClear = () => {
    setImageData(null);
    setIsLoading(false);
  };

  return (
    <div className="camera-page">
      <header className="page-header">
        <h1>
          <Sparkles size={24} />
          识别
        </h1>
        <p>上传棱石或卡片照片进行识别</p>
      </header>

      <div className="camera-content">
        {!imageData ? (
          <ImageUploader onImageSelected={handleImageSelected} isLoading={isLoading} />
        ) : (
          <RecognitionResult
            imageData={imageData}
            isLoading={isLoading}
            onAddToCollection={handleAddToCollection}
            onClear={handleClear}
          />
        )}
      </div>

      <div className="camera-info">
        <h3>温馨提示</h3>
        <ul>
          <li>• 请确保光线充足，图片清晰</li>
          <li>• 上传后请手动选择类型并输入名称</li>
          <li>• AI会尝试识别，但结果仅供参考</li>
        </ul>
      </div>
    </div>
  );
}
