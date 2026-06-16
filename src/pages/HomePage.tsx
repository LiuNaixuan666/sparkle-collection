import { useState } from 'react';
import { Sparkles, ArrowRight, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { HeartCard } from '../components/HeartCard';
import { CollectionItem, ViewType } from '../types';

interface HomePageProps {
  setCurrentView: (view: ViewType) => void;
}

export function HomePage({ setCurrentView }: HomePageProps) {
  const { items } = useAppStore();

  const prismCount = items.filter((i) => i.type === 'prism').length;
  const cardCount = items.filter((i) => i.type === 'card').length;
  const ownedCount = items.filter((i) => i.owned).length;

  const recentItems = [...items]
    .sort((a, b) => b.dateAdded - a.dateAdded)
    .slice(0, 4);

  return (
    <div className="home-page">
      <header className="home-header">
        <div className="logo">
          <Sparkles size={32} className="logo-icon" />
          <h1>Sparkle Collection</h1>
        </div>
        <p className="subtitle">我的棱石和卡片图鉴</p>
      </header>

      <div className="stats-cards">
        <div className="stat-card prism" onClick={() => setCurrentView('collection')}>
          <span className="stat-number">{ownedCount}</span>
          <span className="stat-label">已拥有</span>
        </div>
        <div className="stat-card card" onClick={() => setCurrentView('gallery')}>
          <span className="stat-number">{items.length}</span>
          <span className="stat-label">图鉴总数</span>
        </div>
        <div className="stat-card prism" onClick={() => setCurrentView('gallery')}>
          <span className="stat-number">{prismCount}</span>
          <span className="stat-label">棱石</span>
        </div>
        <div className="stat-card card" onClick={() => setCurrentView('gallery')}>
          <span className="stat-number">{cardCount}</span>
          <span className="stat-label">卡片</span>
        </div>
      </div>

      <div className="quick-action">
        <button className="scan-btn" onClick={() => setCurrentView('scan')}>
          <Sparkles size={22} />
          开始扫描
          <ArrowRight size={18} />
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
          <button className="secondary-scan-btn" onClick={() => setCurrentView('camera')}>
            <Search size={16} />
            单个添加
          </button>
          <button className="secondary-scan-btn" onClick={() => setCurrentView('gallery')}>
            <Sparkles size={16} />
            浏览图鉴
          </button>
        </div>
      </div>

      {recentItems.length > 0 && (
        <section className="recent-section">
          <h2>最近添加</h2>
          <div className="recent-grid">
            {recentItems.map((item) => (
              <HeartCard key={item.id} item={item} compact />
            ))}
          </div>
        </section>
      )}

      {items.length === 0 && (
        <div className="empty-state">
          <Sparkles size={64} className="empty-icon" />
          <h2>还没有收藏品</h2>
          <p>点击上方"开始扫描"，上传你的棱石和卡片照片吧！</p>
        </div>
      )}
    </div>
  );
}
