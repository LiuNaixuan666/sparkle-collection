import { Trash2, Gem, CreditCard } from 'lucide-react';
import { CollectionItem } from '../types';
import { formatDate } from '../utils/helpers';

interface ItemCardProps {
  item: CollectionItem;
  onDelete: (id: string) => void;
}

export function ItemCard({ item, onDelete }: ItemCardProps) {
  const isPrism = item.type === 'prism';

  return (
    <div className="item-card">
      <div className="item-image-container">
        <img src={item.imageData} alt={item.name} className="item-image" />
        <div className={`item-type-badge ${isPrism ? 'prism' : 'card'}`}>
          {isPrism ? <Gem size={14} /> : <CreditCard size={14} />}
          {isPrism ? '棱石' : '卡片'}
        </div>
      </div>
      <div className="item-info">
        <h3 className="item-name">{item.name}</h3>
        <p className="item-date">{formatDate(item.dateAdded)}</p>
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
