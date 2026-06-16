import { useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { HomePage } from './pages/HomePage';
import { CameraPage } from './pages/CameraPage';
import { ScanPage } from './pages/ScanPage';
import { CollectionPage } from './pages/CollectionPage';
import { GalleryPage } from './pages/GalleryPage';
import { loadModel } from './utils/tfClassifier';
import { ViewType } from './types';

function App() {
  const [currentView, setCurrentView] = useState<ViewType>('home');
  const [modelReady, setModelReady] = useState(false);

  useEffect(() => {
    loadModel()
      .then(() => setModelReady(true))
      .catch(console.error);
  }, []);

  const renderPage = () => {
    switch (currentView) {
      case 'home':
        return <HomePage setCurrentView={setCurrentView} />;
      case 'camera':
        return <CameraPage />;
      case 'scan':
        return <ScanPage />;
      case 'collection':
        return <CollectionPage />;
      case 'gallery':
        return <GalleryPage />;
      default:
        return <HomePage setCurrentView={setCurrentView} />;
    }
  };

  return (
    <div className="app">
      <main className="main-content">{renderPage()}</main>
      <BottomNav currentView={currentView} onNavigate={setCurrentView} />
      {!modelReady && (
        <div className="model-loading">
          <p>AI模型加载中...</p>
        </div>
      )}
    </div>
  );
}

export default App;
