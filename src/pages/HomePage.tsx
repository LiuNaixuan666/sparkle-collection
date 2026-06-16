import { Sparkles, ArrowRight } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ItemCard } from '../components/ItemCard';

export function HomePage() {
  const { collection, setCurrentView, removeFromCollection } = useAppStore();

  const recentItems = [...collection]
    .sort((a, b) => b.dateAdded - a.dateAdded)
    .slice(0, 4);

  const prismCount = collection.filter((i) => i.type === 'prism').length;
  const cardCount = collection.filter((i) => i.type === 'card').length;

  return (
    <div className="home-page">
      <header className="home-header">
        <div className="logo">
          <Sparkles size={32} className="logo-icon" />
          <h1>Sparkle Collection</h1>
        </div>
        <p className="subtitle">棱石与卡片收藏管理器</p>
      </header>

      <div className="stats-cards">
        <div className="stat-card prism" onClick={() => setCurrentView('collection')}>
          <span className="stat-number">{prismCount}</span>
          <span className="stat-label">棱石</span>
        </div>
        <div className="stat-card card" onClick={() => setCurrentView('collection')}>
          <span className="stat-number">{cardCount}</span>
          <span className="stat-label">卡片</span>
        </div>
      </div>

      <div className="quick-action">
        <button className="scan-btn" onClick={() => setCurrentView('camera')}>
          <Sparkles size={24} />
          开始识别
          <ArrowRight size={20} />
        </button>
      </div>

      {recentItems.length > 0 && (
        <section className="recent-section">
          <h2>最近添加</h2>
          <div className="recent-grid">
            {recentItems.map((item) => (
              <ItemCard key={item.id} item={item} onDelete={removeFromCollection} />
            ))}
          </div>
        </section>
      )}

      {collection.length === 0 && (
        <div className="empty-state">
          <Sparkles size={64} className="empty-icon" />
          <h2>还没有收藏品</h2>
          <p>点击上方按钮开始添加你的棱石和卡片吧！</p>
        </div>
      )}
    </div>
  );
}
