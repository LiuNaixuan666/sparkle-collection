import { useState } from 'react';
import { BookOpen, Plus, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { generateId } from '../utils/helpers';
import { GalleryItem, ItemType } from '../types';

export function GalleryPage() {
  const { gallery, collection, addToGallery } = useAppStore();
  const [filter, setFilter] = useState<'all' | 'prism' | 'card'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const collectionIds = new Set(collection.map((c) => c.name.toLowerCase()));

  const filteredGallery = gallery.filter((item) => {
    if (filter !== 'all' && item.type !== filter) return false;
    if (searchQuery && !item.name.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    return true;
  });

  const handleAddToGallery = () => {
    const type = prompt('类型 (棱石/卡片)：') as ItemType;
    if (type !== 'prism' && type !== 'card') {
      alert('请输入正确的类型');
      return;
    }

    const name = prompt('名称：');
    if (!name) return;

    const category = prompt('系列/套装（可选）：') || '';
    const description = prompt('描述（可选）：') || '';
    const rarity = prompt('稀有度（可选）：') || '';

    addToGallery({
      id: generateId(),
      type,
      name,
      category,
      description,
      rarity,
      dateAdded: Date.now(),
      source: 'gallery',
    });
  };

  return (
    <div className="gallery-page">
      <header className="page-header">
        <h1>
          <BookOpen size={24} />
          图鉴
        </h1>
        <p>浏览所有棱石和卡片</p>
      </header>

      <div className="gallery-controls">
        <div className="search-box">
          <Search size={18} />
          <input
            type="text"
            placeholder="搜索图鉴..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-tabs">
          <button
            className={`filter-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部
          </button>
          <button
            className={`filter-tab ${filter === 'prism' ? 'active' : ''}`}
            onClick={() => setFilter('prism')}
          >
            棱石
          </button>
          <button
            className={`filter-tab ${filter === 'card' ? 'active' : ''}`}
            onClick={() => setFilter('card')}
          >
            卡片
          </button>
        </div>
      </div>

      {gallery.length === 0 ? (
        <div className="empty-state">
          <BookOpen size={64} className="empty-icon" />
          <h2>图鉴为空</h2>
          <p>点击下方按钮添加第一个图鉴条目</p>
          <button className="add-gallery-btn" onClick={handleAddToGallery}>
            <Plus size={20} />
            添加图鉴
          </button>
        </div>
      ) : (
        <>
          <div className="gallery-grid">
            {filteredGallery.map((item) => (
              <div key={item.id} className="gallery-card">
                <div className="gallery-placeholder">
                  <span>{item.name[0]}</span>
                </div>
                <div className="gallery-info">
                  <h3>{item.name}</h3>
                  <span className={`gallery-type ${item.type}`}>
                    {item.type === 'prism' ? '棱石' : '卡片'}
                  </span>
                  {collectionIds.has(item.name.toLowerCase()) && (
                    <span className="owned-badge">已拥有</span>
                  )}
                </div>
                {item.category && <p className="gallery-category">{item.category}</p>}
                {item.rarity && <p className="gallery-rarity">{item.rarity}</p>}
              </div>
            ))}
          </div>

          <button className="fab" onClick={handleAddToGallery}>
            <Plus size={24} />
          </button>
        </>
      )}
    </div>
  );
}
