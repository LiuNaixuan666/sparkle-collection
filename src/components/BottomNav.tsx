import { Home, ScanLine, Camera, FolderOpen, BookOpen } from 'lucide-react';
import { ViewType } from '../types';

interface BottomNavProps {
  currentView: ViewType;
  onNavigate: (view: ViewType) => void;
}

const navItems: { view: ViewType; icon: typeof Home; label: string }[] = [
  { view: 'home', icon: Home, label: '首页' },
  { view: 'scan', icon: ScanLine, label: '扫描' },
  { view: 'camera', icon: Camera, label: '拍照' },
  { view: 'collection', icon: FolderOpen, label: '收藏' },
  { view: 'gallery', icon: BookOpen, label: '图鉴' },
];

export function BottomNav({ currentView, onNavigate }: BottomNavProps) {
  return (
    <nav className="bottom-nav">
      {navItems.map(({ view, icon: Icon, label }) => (
        <button
          key={view}
          className={`nav-item ${currentView === view ? 'active' : ''}`}
          onClick={() => onNavigate(view)}
        >
          <Icon size={22} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
