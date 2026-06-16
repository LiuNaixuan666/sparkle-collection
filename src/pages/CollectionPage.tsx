import { useState } from 'react';
import { FolderOpen, Grid, List, Download, Upload } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ItemCard } from '../components/ItemCard';

type ViewMode = 'grid' | 'list';

export function CollectionPage() {
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [filter, setFilter] = useState<'all' | 'prism' | 'card'>('all');
  const { collection, removeFromCollection, exportData, importData } = useAppStore();

  const filteredCollection = collection.filter((item) => {
    if (filter === 'all') return true;
    return item.type === filter;
  });

  const handleExport = () => {
    const data = exportData();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sparkle-collection-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        const success = importData(content);
        if (success) {
          alert('导入成功！');
        } else {
          alert('导入失败，请检查文件格式。');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  return (
    <div className="collection-page">
      <header className="page-header">
        <h1>
          <FolderOpen size={24} />
          我的收藏
        </h1>
        <p>共 {collection.length} 件收藏品</p>
      </header>

      <div className="collection-controls">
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

        <div className="view-controls">
          <button
            className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
            onClick={() => setViewMode('grid')}
          >
            <Grid size={20} />
          </button>
          <button
            className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <List size={20} />
          </button>
        </div>
      </div>

      <div className="io-buttons">
        <button className="io-btn" onClick={handleExport}>
          <Download size={16} />
          导出
        </button>
        <button className="io-btn" onClick={handleImport}>
          <Upload size={16} />
          导入
        </button>
      </div>

      {filteredCollection.length === 0 ? (
        <div className="empty-state">
          <FolderOpen size={64} className="empty-icon" />
          <h2>暂无收藏</h2>
          <p>去识别页面添加你的第一件收藏品吧！</p>
        </div>
      ) : (
        <div className={`collection-grid ${viewMode}`}>
          {filteredCollection.map((item) => (
            <ItemCard key={item.id} item={item} onDelete={removeFromCollection} />
          ))}
        </div>
      )}
    </div>
  );
}
