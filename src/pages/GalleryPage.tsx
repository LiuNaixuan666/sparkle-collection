import { useState } from 'react';
import { BookOpen, Plus, Search, Filter } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { HeartCard } from '../components/HeartCard';
import { CollectionItem, ItemType } from '../types';
import { generateId } from '../utils/helpers';

type FilterType = 'all' | 'prism' | 'card' | 'unclear';

export function GalleryPage() {
  const { items, addItem, removeItem, toggleOwned } = useAppStore();
  const [filter, setFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingItem, setEditingItem] = useState<CollectionItem | null>(null);

  const filteredItems = items.filter((item) => {
    if (filter === 'prism' && item.type !== 'prism') return false;
    if (filter === 'card' && item.type !== 'card') return false;
    if (filter === 'unclear' && item.clarity !== 'unclear') return false;
    if (searchQuery) {
      const q = searchQuery.trim().toLowerCase();
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAddEmpty = () => {
    const type = filter === 'card' ? 'card' : 'prism';
    const newItem: CollectionItem = {
      id: generateId(),
      type,
      name: '',
      code: '',
      images: [
        { id: generateId(), imageData: null, side: 'front' },
        { id: generateId(), imageData: null, side: 'back' },
      ],
      clarity: 'unclear',
      owned: false,
      dateAdded: Date.now(),
    };
    addItem(newItem);
    setEditingItem(newItem);
  };

  return (
    <div className="gallery-page">
      <header className="page-header">
        <h1>
          <BookOpen size={24} />
          图鉴
        </h1>
        <p>共 {items.length} 件物品</p>
      </header>

      <div className="gallery-controls">
        <div className="search-box">
          <Search size={18} />
          <input
            type="text"
            placeholder="搜索代码或名称..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-tabs">
          <button className={`filter-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>全部</button>
          <button className={`filter-tab ${filter === 'prism' ? 'active' : ''}`} onClick={() => setFilter('prism')}>棱石</button>
          <button className={`filter-tab ${filter === 'card' ? 'active' : ''}`} onClick={() => setFilter('card')}>卡片</button>
          <button className={`filter-tab ${filter === 'unclear' ? 'active' : ''}`} onClick={() => setFilter('unclear')}>
            <Filter size={12} />不清晰
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <BookOpen size={64} className="empty-icon" />
          <h2>图鉴是空的</h2>
          <p>从首页扫描或手动添加物品</p>
          <button className="add-gallery-btn" onClick={handleAddEmpty}>
            <Plus size={18} />手动添加一个
          </button>
        </div>
      ) : (
        <>
          <div className="gallery-grid">
            {filteredItems.map((item) => (
              <HeartCard
                key={item.id}
                item={item}
                onEdit={() => setEditingItem(item)}
                onDelete={(id) => {
                  if (confirm('确认删除这个物品？')) removeItem(id);
                }}
                onToggleOwned={toggleOwned}
              />
            ))}
          </div>
          {filteredItems.length === 0 && items.length > 0 && (
            <div className="empty-state small">
              <p>没有匹配的物品</p>
            </div>
          )}
          <button className="fab" onClick={handleAddEmpty}>
            <Plus size={24} />
          </button>
        </>
      )}

      {editingItem && (
        <EditModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
        />
      )}
    </div>
  );
}

function EditModal({ item, onClose }: { item: CollectionItem; onClose: () => void }) {
  const { updateItem, setItemImage, toggleOwned, editCode, editName, removeItem } = useAppStore();
  const [localCode, setLocalCode] = useState(item.code);
  const [localName, setLocalName] = useState(item.name);
  const [flipped, setFlipped] = useState(false);

  const handleSave = () => {
    if (localCode !== item.code) editCode(item.id, localCode);
    if (localName !== item.name) editName(item.id, localName);
    onClose();
  };

  const handleImageUpdate = async (e: React.ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 8 * 1024 * 1024) {
      alert('图片太大，请选择小于 8MB 的图片');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result as string;
      setItemImage(item.id, {
        id: generateId(),
        imageData: data,
        side,
        autoDetected: true,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const currentFront = item.images.find((i) => i.side === 'front')?.imageData;
  const currentBack = item.images.find((i) => i.side === 'back')?.imageData;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>编辑物品</h2>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          <div className="heart-image-area">
            <div className={`heart-flipper ${flipped ? 'flipped' : ''}`}>
              <div className="heart-face front-side">
                {currentFront ? (
                  <img src={currentFront} alt="正面" className="heart-img" />
                ) : (
                  <div className="heart-placeholder"><span className="placeholder-text">正面 暂缺</span></div>
                )}
              </div>
              <div className="heart-face back-side">
                {currentBack ? (
                  <img src={currentBack} alt="背面" className="heart-img" />
                ) : (
                  <div className="heart-placeholder"><span className="placeholder-text">背面 暂缺</span></div>
                )}
              </div>
            </div>
            <div className="flip-hint" onClick={() => setFlipped(!flipped)}>
              点击翻转（当前{flipped ? '背面' : '正面'}）
            </div>
          </div>

          <div className="image-update-buttons">
            <label className="small-btn-label">
              更新正面图
              <input type="file" accept="image/*" onChange={(e) => handleImageUpdate(e, 'front')} className="file-input-hidden" />
            </label>
            <label className="small-btn-label">
              更新背面图
              <input type="file" accept="image/*" onChange={(e) => handleImageUpdate(e, 'back')} className="file-input-hidden" />
            </label>
            <button className="small-btn" onClick={() => updateItem(item.id, { clarity: item.clarity === 'clear' ? 'unclear' : 'clear' })}>
              标记{item.clarity === 'clear' ? '不清晰' : '清晰'}
            </button>
            <button onClick={() => toggleOwned(item.id)} className={`small-btn ${item.owned ? '' : 'primary'}`}>
              {item.owned ? '取消已拥有' : '标记为已拥有'}
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">代码（棱石编号）</label>
            <input type="text" className="form-input" value={localCode} onChange={(e) => setLocalCode(e.target.value)} placeholder="例如 11-045" />
          </div>

          <div className="form-group">
            <label className="form-label">名称（可选）</label>
            <input type="text" className="form-input" value={localName} onChange={(e) => setLocalName(e.target.value)} placeholder="给它起个名字" />
          </div>

          <div className="form-group">
            <label className="form-label">类型</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className={`type-btn prism ${item.type === 'prism' ? 'selected' : ''}`} onClick={() => updateItem(item.id, { type: 'prism' })}>棱石</button>
              <button className={`type-btn card ${item.type === 'card' ? 'selected' : ''}`} onClick={() => updateItem(item.id, { type: 'card' })}>卡片</button>
            </div>
          </div>

          <button className="confirm-save-btn" onClick={handleSave}>保存</button>
          <button className="reset-btn danger" onClick={() => { if (confirm('确认删除？')) { removeItem(item.id); onClose(); } }}>删除此物品</button>
        </div>
      </div>
    </div>
  );
}
