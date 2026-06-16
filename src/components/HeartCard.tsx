import { useState } from 'react';
import { Pencil, Trash2, Heart as HeartIcon, Check } from 'lucide-react';
import { CollectionItem } from '../types';

interface HeartCardProps {
  item: CollectionItem;
  compact?: boolean;
  onEdit?: () => void;
  onDelete?: (id: string) => void;
  onToggleOwned?: (id: string) => void;
}

export function HeartCard({ item, compact, onEdit, onDelete, onToggleOwned }: HeartCardProps) {
  const [flipped, setFlipped] = useState(false);
  const frontImage = item.images.find((i) => i.side === 'front')?.imageData;
  const backImage = item.images.find((i) => i.side === 'back')?.imageData;

  const currentImage = flipped ? backImage : frontImage;
  const hasCurrent = currentImage !== null && currentImage !== undefined;

  return (
    <div className={`heart-card ${compact ? 'compact' : ''} ${item.type}`}>
      <div className="heart-card-inner">
        <div className={`heart-flipper ${flipped ? 'flipped' : ''}`}>
          <div className="heart-face front">
            <div className="heart-container">
              {frontImage ? (
                <img src={frontImage} alt="正面" className="heart-img" />
              ) : (
                <div className="heart-placeholder"><span className="placeholder-text">正面暂缺</span></div>
              )}
            </div>
          </div>
          <div className="heart-face back">
            <div className="heart-container">
              {backImage ? (
                <img src={backImage} alt="背面" className="heart-img" />
              ) : (
                <div className="heart-placeholder"><span className="placeholder-text">背面暂缺</span></div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="heart-card-info">
        <div className="heart-card-top">
          {item.code && <span className="item-code">{item.code}</span>}
          {item.clarity === 'unclear' && <span className="tag unclear">不清晰</span>}
          {item.type === 'card' && <span className="tag card-tag">卡片</span>}
        </div>
        {item.name && <p className="item-name">{item.name}</p>}
        <button className="flip-hint-btn" onClick={() => setFlipped(!flipped)}>
          点击翻转（{flipped ? '背面' : '正面'}）
        </button>
        <div className="heart-card-actions">
          {onToggleOwned && (
            <button
              className={`action-btn ${item.owned ? 'owned' : 'want'}`}
              onClick={() => onToggleOwned(item.id)}
              title={item.owned ? '已拥有' : '想要'}
            >
              {item.owned ? <Check size={14} /> : <HeartIcon size={14} />}
              <span>{item.owned ? '已拥有' : '想要'}</span>
            </button>
          )}
          {onEdit && (
            <button className="action-btn edit" onClick={onEdit} title="编辑">
              <Pencil size={14} />
            </button>
          )}
          {onDelete && (
            <button className="action-btn delete" onClick={() => onDelete(item.id)} title="删除">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
