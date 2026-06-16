import { useState } from 'react';
import { Trash2, Gem, CreditCard, RotateCcw, FlipVertical } from 'lucide-react';
import { CollectionItem } from '../types';
import { formatDate, getPrimaryImage, getBackImage } from '../utils/helpers';

interface ItemCardProps {
  item: CollectionItem;
  onDelete: (id: string) => void;
  onSwapSide?: (itemId: string, imageId: string) => void;
}

export function ItemCard({ item, onDelete, onSwapSide }: ItemCardProps) {
  const isPrism = item.type === 'prism';
  const [showBack, setShowBack] = useState(false);
  const hasBothSides = item.images.length > 1;
  const frontImage = getPrimaryImage(item.images);
  const backImage = getBackImage(item.images);
  const currentImage = showBack && backImage ? backImage : frontImage;
  const currentSide = showBack && backImage ? 'back' : 'front';

  return (
    <div className="item-card">
      <div className="item-image-container">
        <div
          className={`flipper ${hasBothSides ? 'can-flip' : ''} ${showBack ? 'flipped' : ''}`}
          onClick={() => hasBothSides && setShowBack(!showBack)}
        >
          {frontImage ? (
            <img src={frontImage} alt={`${item.name} 正面`} className="item-image front" />
          ) : null}
          {backImage ? (
            <img src={backImage} alt={`${item.name} 背面`} className="item-image back" />
          ) : null}
        </div>

        <div className={`item-type-badge ${isPrism ? 'prism' : 'card'}`}>
          {isPrism ? <Gem size={14} /> : <CreditCard size={14} />}
          {isPrism ? '棱石' : '卡片'}
        </div>

        {hasBothSides ? (
          <button
            className="flip-indicator"
            onClick={() => setShowBack(!showBack)}
            title={`点击查看${currentSide === 'front' ? '背面' : '正面'}`}
          >
            <FlipVertical size={14} />
            {currentSide === 'front' ? '正面' : '背面'}
          </button>
        ) : null}
      </div>

      <div className="item-info">
        <h3 className="item-name">{item.name}</h3>
        <p className="item-date">
          {formatDate(item.dateAdded)}
          {hasBothSides ? <span className="two-sided-tag">正反面</span> : <span className="one-sided-tag">单面</span>}
        </p>
      </div>

      <button
        className="delete-btn"
        onClick={() => onDelete(item.id)}
        aria-label="删除"
      >
        <Trash2 size={18} />
      </button>
    </div>
  );
}
