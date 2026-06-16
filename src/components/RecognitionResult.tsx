import { CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { ItemType } from '../types';

interface RecognitionResultProps {
  imageData: string;
  isLoading: boolean;
  onAddToCollection: (name: string, type: ItemType) => void;
  onClear: () => void;
}

export function RecognitionResult({
  imageData,
  isLoading,
  onAddToCollection,
  onClear,
}: RecognitionResultProps) {
  if (isLoading) {
    return (
      <div className="recognition-result loading">
        <Loader2 size={48} className="spin" />
        <p>正在分析图片...</p>
      </div>
    );
  }

  return (
    <div className="recognition-result">
      <div className="result-image-container">
        <img src={imageData} alt="识别图片" className="result-image" />
      </div>

      <div className="result-actions">
        <p className="result-hint">请手动选择这是棱石还是卡片，并输入名称</p>

        <div className="type-selector">
          <button
            className="type-btn prism"
            onClick={() => {
              const name = prompt('请输入棱石名称：');
              if (name) onAddToCollection(name, 'prism');
            }}
          >
            棱石
          </button>
          <button
            className="type-btn card"
            onClick={() => {
              const name = prompt('请输入卡片名称：');
              if (name) onAddToCollection(name, 'card');
            }}
          >
            卡片
          </button>
        </div>

        <button className="clear-btn" onClick={onClear}>
          重新上传
        </button>
      </div>
    </div>
  );
}
