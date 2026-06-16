import { useState } from 'react';
import { Heart, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { HeartCard } from '../components/HeartCard';

export function CollectionPage() {
  const { items, removeItem, toggleOwned } = useAppStore();
  const [filter, setFilter] = useState<'all' | 'prism' | 'card'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingItem, setEditingItem] = useState<typeof items[0] | null>(null);

  const ownedItems = items.filter((item) => item.owned);
  const filteredItems = ownedItems.filter((item) => {
    if (filter === 'prism' && item.type !== 'prism') return false;
    if (filter === 'card' && item.type !== 'card') return false;
    if (searchQuery) {
      const q = searchQuery.trim().toLowerCase();
      return item.code.toLowerCase().includes(q) || item.name.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="collection-page">
      <header className="page-header">
        <h1>
          <Heart size={24} />
          我的收藏
        </h1>
        <p>已拥有 {ownedItems.length} 件物品</p>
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
        </div>
      </div>

      {ownedItems.length === 0 ? (
        <div className="empty-state">
          <Heart size={64} className="empty-icon" />
          <h2>还没有收藏</h2>
          <p>从扫描页或图鉴添加已拥有的物品</p>
        </div>
      ) : (
        <div className="gallery-grid">
          {filteredItems.map((item) => (
            <HeartCard
              key={item.id}
              item={item}
              onEdit={() => setEditingItem(item)}
              onDelete={(id) => { if (confirm('确认从收藏中移除？')) toggleOwned(id); }}
              onToggleOwned={toggleOwned}
            />
          ))}
        </div>
      )}

      {editingItem && (
        <div className="modal-overlay" onClick={() => setEditingItem(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>编辑物品</h2>
              <button className="close-btn" onClick={() => setEditingItem(null)}>×</button>
            </div>
            <div className="modal-body">
              <p>请前往"图鉴"页面编辑此物品。</p>
              <button className="confirm-save-btn" onClick={() => setEditingItem(null)}>知道了</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
