import { Upload, Camera } from 'lucide-react';
import { readImageFile } from '../utils/helpers';

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8MB

interface ImageUploaderProps {
  onImagesSelected: (images: string[]) => void;
  allowMultiple?: boolean;
  label?: string;
  hint?: string;
}

export function ImageUploader({
  onImagesSelected,
  allowMultiple = false,
  label = '上传图片',
  hint,
}: ImageUploaderProps) {
  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const fileArray = Array.from(files);
    const valid: File[] = [];

    for (const f of fileArray) {
      if (f.size > MAX_FILE_SIZE) {
        alert(`${f.name || '图片'}大小不能超过 8MB`);
        continue;
      }
      valid.push(f);
    }

    if (valid.length === 0) return;

    try {
      const images = await Promise.all(valid.map((f) => readImageFile(f)));
      onImagesSelected(images);
    } catch (err) {
      console.error('图片读取失败', err);
    }
  };

  return (
    <div className="image-uploader w-full">
      <div className="mb-6 text-center">
        <h2 className="text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mb-2">
          {label}
        </h2>
        {hint && <p className="text-sm text-purple-300">{hint}</p>}
      </div>

      <div className="flex flex-col gap-4">
        <label className="upload-btn primary upload-label">
          <Upload size={20} />
          {allowMultiple ? '从相册选择（可多选）' : '从相册选择'}
          <input
            type="file"
            accept="image/*"
            multiple={allowMultiple}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="file-input-hidden"
          />
        </label>

        <label className="upload-btn secondary upload-label">
          <Camera size={20} />
          拍照上传
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="file-input-hidden"
          />
        </label>
      </div>

      <div className="camera-info mt-6">
        <h3>上传说明</h3>
        <ul>
          <li>• 单张图片大小不超过 8MB</li>
          <li>• 支持 JPG / PNG / WEBP 等常见图片格式</li>
          <li>• 原始图片用于识别与保存，不做压缩</li>
          <li>
            • {allowMultiple
              ? '可以一次选择多张图片（正反面可同时上传）'
              : '一次上传一张图片，可多次上传添加正反面'}
          </li>
          <li>• 拍照时请保持光线充足、对焦清晰</li>
        </ul>
      </div>
    </div>
  );
}
