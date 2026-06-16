import { useRef, forwardRef, useImperativeHandle } from 'react';
import { Upload, Camera } from 'lucide-react';

interface ImageUploaderProps {
  onImageSelected: (imageData: string) => void;
  isLoading: boolean;
}

interface ImageUploaderHandle {
  trigger: () => void;
}

export const ImageUploader = forwardRef<ImageUploaderHandle, ImageUploaderProps>(
  function ImageUploader({ onImageSelected, isLoading }, ref) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);

    useImperativeHandle(ref, () => ({
      trigger: () => fileInputRef.current?.click(),
    }));

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 5 * 1024 * 1024) {
        alert('图片大小不能超过5MB');
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxSize = 800;
          let width = img.width;
          let height = img.height;

          if (width > height && width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.8);
            onImageSelected(compressed);
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);

      e.target.value = '';
    };

    return (
      <div className="image-uploader">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />

        <div className="upload-buttons">
          <button
            className="upload-btn primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
          >
            <Upload size={20} />
            从相册选择
          </button>
          <button
            className="upload-btn secondary"
            onClick={() => cameraInputRef.current?.click()}
            disabled={isLoading}
          >
            <Camera size={20} />
            拍照上传
          </button>
        </div>
      </div>
    );
  }
);
