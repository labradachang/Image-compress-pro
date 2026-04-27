import React, { useState, useCallback, useRef } from 'react';
import { UploadCloud, Image as ImageIcon, Download, Settings2, ShieldCheck, Zap, Trash2, ArrowRight, Loader2, AlertCircle, Expand, X, Check, Crop as CropIcon, Lock, Unlock } from 'lucide-react';
import imageCompression from 'browser-image-compression';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';

type CompressionLevel = 'lossless' | 'balanced' | 'strong';

interface ImageItem {
  id: string;
  file: File;
  compressedFile?: File;
  originalSize: number;
  compressedSize?: number;
  status: 'pending' | 'compressing' | 'done' | 'error';
  previewUrl: string;
  errorMsg?: string;
  blobUrl?: string;
}

function formatBytes(bytes: number, decimals = 2) {
    if (!+bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export default function App() {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [level, setLevel] = useState<CompressionLevel>('lossless');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [editingItem, setEditingItem] = useState<ImageItem | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [resizeWidth, setResizeWidth] = useState<number | ''>('');
  const [resizeHeight, setResizeHeight] = useState<number | ''>('');
  const [isAspectLocked, setIsAspectLocked] = useState(true);
  const [aspectRatio, setAspectRatio] = useState<number>(1);

  const getCompressionOptions = (lvl: CompressionLevel) => {
    switch (lvl) {
      case 'lossless':
        // High quality, suitable for web retaining visual lossless
        return { maxSizeMB: 2, maxWidthOrHeight: 2560, useWebWorker: true, initialQuality: 0.85 };
      case 'balanced':
        return { maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true, initialQuality: 0.70 };
      case 'strong':
        return { maxSizeMB: 0.5, maxWidthOrHeight: 1280, useWebWorker: true, initialQuality: 0.50 };
    }
  };

  const processFile = async (item: ImageItem, currentLevel: CompressionLevel) => {
    setImages(prev => prev.map(img => img.id === item.id ? { ...img, status: 'compressing' } : img));
    try {
      const options = getCompressionOptions(currentLevel);
      
      const finalOptions = { ...options, fileType: item.file.type as string };

      let compressedFile = await imageCompression(item.file, finalOptions);
      
      // If compressed is somehow larger than original, use original
      if (compressedFile.size > item.originalSize) {
        compressedFile = item.file;
      }

      const blobUrl = URL.createObjectURL(compressedFile);
      
      setImages(prev => prev.map(img => img.id === item.id ? { 
        ...img, 
        status: 'done', 
        compressedFile,
        compressedSize: compressedFile.size,
        blobUrl
      } : img));
    } catch (error: any) {
      setImages(prev => prev.map(img => img.id === item.id ? { 
        ...img, 
        status: 'error',
        errorMsg: error.message || '壓縮失敗'
      } : img));
    }
  };

  const handleFiles = useCallback((files: FileList | File[]) => {
    const validFiles = Array.from(files).filter(f => 
      f.type === 'image/jpeg' || f.type === 'image/png' || f.type === 'image/webp'
    );
    
    if (validFiles.length === 0) return;

    if (images.length >= 20) {
      alert('已達上限：列表最多只能放 20 個圖檔。');
      return;
    }

    let filesToAdd = validFiles;
    if (images.length + validFiles.length > 20) {
      alert(`已達上限：列表最多只能放 20 個圖檔，僅為您加入前 ${20 - images.length} 個。`);
      filesToAdd = validFiles.slice(0, 20 - images.length);
    }

    const newItems: ImageItem[] = filesToAdd.map(file => ({
      id: Math.random().toString(36).substring(7) + Date.now(),
      file,
      originalSize: file.size,
      status: 'pending',
      previewUrl: URL.createObjectURL(file)
    }));

    setImages(prev => [...prev, ...newItems]);

    // process immediately
    newItems.forEach(item => {
      processFile(item, level);
    });
  }, [level, images.length]);

  const handleLevelChange = (newLevel: CompressionLevel) => {
    setLevel(newLevel);
    // Reprocess all existing images
    images.forEach(img => {
      processFile(img, newLevel);
    });
  };

  const removeImage = (id: string) => {
    setImages(prev => {
      const existing = prev.find(i => i.id === id);
      if (existing) {
        URL.revokeObjectURL(existing.previewUrl);
        if (existing.blobUrl) URL.revokeObjectURL(existing.blobUrl);
      }
      return prev.filter(i => i.id !== id);
    });
  };

  const clearAll = () => {
    images.forEach(existing => {
      URL.revokeObjectURL(existing.previewUrl);
      if (existing.blobUrl) URL.revokeObjectURL(existing.blobUrl);
    });
    setImages([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const downloadAll = async () => {
    const imagesToDownload = images.filter(img => img.status === 'done' && img.blobUrl).slice(0, 20);
    
    if (imagesToDownload.length > 0 && images.filter(img => img.status === 'done' && img.blobUrl).length > 20) {
      alert('為了避免瀏覽器阻擋，每次最多同時下載 20 個圖檔。');
    }

    for (let i = 0; i < imagesToDownload.length; i++) {
       const img = imagesToDownload[i];
       const a = document.createElement('a');
       a.href = img.blobUrl!;
       const nameParts = img.file.name.split('.');
       const ext = nameParts.pop();
       a.download = `${nameParts.join('.')}-min.${ext}`;
       document.body.appendChild(a);
       a.click();
       document.body.removeChild(a);
       
       await new Promise(resolve => setTimeout(resolve, 300));
    }
  };

  const handleApplyCrop = () => {
    if (!editingItem || !imgRef.current) return;
    
    const image = imgRef.current;
    
    if (!completedCrop || completedCrop.width === 0 || completedCrop.height === 0) {
       setEditingItem(null);
       return;
    }

    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;

    const outWidth = typeof resizeWidth === 'number' && resizeWidth > 0 ? resizeWidth : Math.round(completedCrop.width * scaleX);
    const outHeight = typeof resizeHeight === 'number' && resizeHeight > 0 ? resizeHeight : Math.round(completedCrop.height * scaleY);
    
    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingQuality = 'high';
    
    ctx.drawImage(
      image,
      completedCrop.x * scaleX,
      completedCrop.y * scaleY,
      completedCrop.width * scaleX,
      completedCrop.height * scaleY,
      0,
      0,
      outWidth,
      outHeight
    );

    canvas.toBlob((blob) => {
      if (!blob) return;
      const newFile = new File([blob], editingItem.file.name, { type: blob.type });
      
      const newItem: ImageItem = {
          ...editingItem,
          file: newFile,
          originalSize: newFile.size,
          previewUrl: URL.createObjectURL(newFile),
          status: 'pending',
          blobUrl: undefined,
          compressedFile: undefined,
          compressedSize: undefined,
      };
      
      setImages(prev => prev.map(img => img.id === editingItem.id ? newItem : img));
      setEditingItem(null);
      
      setTimeout(() => {
        processFile(newItem, level);
      }, 0);
    }, editingItem.file.type);
  };

  const syncDimensions = (c: PixelCrop, img: HTMLImageElement) => {
      const scaleX = img.naturalWidth / img.width;
      const scaleY = img.naturalHeight / img.height;
      const newW = Math.round(c.width * scaleX);
      const newH = Math.round(c.height * scaleY);
      setResizeWidth(newW);
      setResizeHeight(newH);
      if (!isAspectLocked && newH > 0 && newW > 0) {
         setAspectRatio(newW / newH);
      }
  };

  const handleWidthChange = (val: string) => {
    const num = val ? parseInt(val, 10) : '';
    setResizeWidth(num);
    if (isAspectLocked && typeof num === 'number' && aspectRatio > 0) {
      setResizeHeight(Math.round(num / aspectRatio));
    }
  };

  const handleHeightChange = (val: string) => {
    const num = val ? parseInt(val, 10) : '';
    setResizeHeight(num);
    if (isAspectLocked && typeof num === 'number' && aspectRatio > 0) {
      setResizeWidth(Math.round(num * aspectRatio));
    }
  };

  const toggleAspectLock = () => {
    if (!isAspectLocked) {
      if (typeof resizeWidth === 'number' && typeof resizeHeight === 'number' && resizeHeight > 0) {
        setAspectRatio(resizeWidth / resizeHeight);
      }
    }
    setIsAspectLocked(!isAspectLocked);
  };

  // Drag & Drop
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  // Compute total savings
  const totalOriginal = images.reduce((acc, img) => acc + img.originalSize, 0);
  const totalCompressed = images.reduce((acc, img) => acc + (img.compressedSize || img.originalSize), 0);
  const savedBytes = totalOriginal - totalCompressed;
  const savedPercent = totalOriginal > 0 ? Math.round((savedBytes / totalOriginal) * 100) : 0;

  return (
    <div className="bg-slate-50 min-h-screen flex flex-col font-sans text-slate-900 overflow-x-hidden">
      <header className="bg-white border-b border-slate-200 px-4 md:px-8 py-4 flex items-center justify-between shrink-0 sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Zap className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800">
            圖片壓縮 <span className="text-indigo-600 font-medium">Pro</span>
          </h1>
        </div>
        <nav className="hidden md:flex gap-6 text-sm font-medium text-slate-500">
          <span className="text-indigo-600 cursor-default">壓縮工具</span>
          <span className="hover:text-slate-800 cursor-pointer">隱私聲明</span>
        </nav>
      </header>

      <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Col */}
        <section className="lg:col-span-8 flex flex-col gap-6">
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            className={`relative border-2 border-dashed rounded-2xl p-8 md:p-12 flex flex-col items-center justify-center text-center gap-4 transition-colors ${
              isDragging 
                ? 'border-indigo-500 bg-indigo-100/50 scale-[1.01]' 
                : 'border-indigo-200 bg-indigo-50/30 hover:border-indigo-400'
            }`}
          >
            <input
              type="file"
              multiple
              accept="image/jpeg, image/png, image/webp"
              ref={fileInputRef}
              onChange={(e) => e.target.files && handleFiles(e.target.files)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              title="點擊或拖曳圖片至此"
            />
            <div className="w-16 h-16 bg-white rounded-full shadow-md flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
              <UploadCloud className="w-8 h-8 text-indigo-500" />
            </div>
            <div>
              <p className="text-lg font-semibold text-slate-800">點擊選擇，或拖曳圖片至此</p>
              <p className="text-sm text-slate-500 mt-1">支援 JPG, PNG, WebP 格式，每次最多上傳 20 個圖檔</p>
            </div>
            <button className="mt-2 bg-indigo-600 text-white px-6 py-2.5 rounded-lg font-medium shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-colors pointer-events-none">
              選擇檔案
            </button>
          </div>

          {images.length > 0 && (
            <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-slate-50 border-b border-slate-200 px-4 md:px-6 py-3 flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <span className="flex items-center gap-2">
                  處理列表 ({images.length} / 20)
                  {images.length >= 20 && (
                    <span className="text-amber-600 normal-case font-medium flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> 已達上限
                    </span>
                  )}
                </span>
                <button onClick={clearAll} className="hover:text-slate-800 transition-colors flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> 清空
                </button>
              </div>
              
              <div className="divide-y divide-slate-100 overflow-y-auto max-h-[500px]">
                {images.map(img => (
                  <div key={img.id} className="px-4 md:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-slate-100 rounded flex items-center justify-center shrink-0 overflow-hidden border border-slate-200/60">
                        <img src={img.previewUrl} alt={img.file.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 pr-2 md:pr-4">
                        <p className="text-sm font-semibold text-slate-800 truncate w-40 sm:w-48 lg:w-56" title={img.file.name}>{img.file.name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                           {img.status === 'pending' || img.status === 'compressing' ? (
                             <span className="text-xs text-indigo-500 flex items-center gap-1 font-medium">
                                <Loader2 className="w-3 h-3 animate-spin" /> 處理中...
                             </span>
                           ) : img.status === 'error' ? (
                             <span className="text-xs text-red-500 flex items-center gap-1 font-medium" title={img.errorMsg}>
                                <AlertCircle className="w-3 h-3" /> {img.errorMsg}
                             </span>
                           ) : img.compressedSize && img.compressedSize < img.originalSize ? (
                             <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100/80 px-1.5 py-0.5 rounded">
                                -{Math.round((1 - img.compressedSize / img.originalSize) * 100)}%
                             </span>
                           ) : (
                             <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                已最佳化
                             </span>
                           )}
                           <p className="text-[11px] text-slate-400 hidden sm:block">{(img.file.type || 'IMAGE').split('/')[1]?.toUpperCase()}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2 md:gap-6 text-sm font-medium w-full sm:w-auto mt-2 sm:mt-0 pl-13 sm:pl-0">
                      <span className="w-16 sm:w-20 text-slate-500 text-left sm:text-right">{formatBytes(img.originalSize)}</span>
                      <ArrowRight className="w-4 h-4 text-slate-300 hidden sm:block shrink-0" />
                      <span className={`w-16 sm:w-20 text-left sm:text-right ${img.status === 'done' ? (img.compressedSize && img.compressedSize < img.originalSize ? 'text-emerald-600 font-bold' : 'text-slate-900') : 'text-slate-300 italic text-xs'}`}>
                        {img.status === 'done' ? formatBytes(img.compressedSize!) : '-'}
                      </span>
                      <div className="flex items-center justify-end w-16 sm:w-20 gap-1 md:gap-2">
                        {img.status === 'done' && img.blobUrl && (
                          <a
                            href={img.blobUrl}
                            download={`${img.file.name.split('.').slice(0, -1).join('.')}-min.${img.file.name.split('.').pop()}`}
                            className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors bg-white shadow-sm border border-slate-200 hover:border-indigo-200"
                            title="下載單張"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          onClick={() => setEditingItem(img)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors bg-white shadow-sm border border-slate-200 hover:border-indigo-200"
                          title="裁切與調整尺寸"
                        >
                          <CropIcon className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => removeImage(img.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                          title="移除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right Col */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl flex flex-col gap-5">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-indigo-400" /> 壓縮設定
            </h2>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">壓縮模式</label>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    onClick={() => handleLevelChange('lossless')}
                    className={`py-2.5 px-4 flex items-center gap-3 rounded-lg text-sm font-medium transition-all ${
                      level === 'lossless' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/50' : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <ShieldCheck className={`w-4 h-4 ${level === 'lossless' ? 'text-indigo-200' : ''}`} /> 
                    <div className="flex flex-col items-start leading-none gap-1">
                      <span>畫質優先</span>
                      <span className="text-[10px] opacity-70 font-normal">肉眼無損，適合高解析度</span>
                    </div>
                  </button>
                  <button
                    onClick={() => handleLevelChange('balanced')}
                    className={`py-2.5 px-4 flex items-center gap-3 rounded-lg text-sm font-medium transition-all ${
                      level === 'balanced' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/50' : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <ImageIcon className={`w-4 h-4 ${level === 'balanced' ? 'text-indigo-200' : ''}`} /> 
                    <div className="flex flex-col items-start leading-none gap-1">
                      <span>平衡模式</span>
                      <span className="text-[10px] opacity-70 font-normal">最佳的畫質與體積平衡</span>
                    </div>
                  </button>
                  <button
                    onClick={() => handleLevelChange('strong')}
                    className={`py-2.5 px-4 flex items-center gap-3 rounded-lg text-sm font-medium transition-all ${
                      level === 'strong' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/50' : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <Zap className={`w-4 h-4 ${level === 'strong' ? 'text-indigo-200' : ''}`} /> 
                    <div className="flex flex-col items-start leading-none gap-1">
                      <span>極限壓縮</span>
                      <span className="text-[10px] opacity-70 font-normal">最小體積，適合一般網頁</span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
            <button
              onClick={downloadAll}
              disabled={images.filter(i => i.status === 'done' && i.blobUrl).length === 0}
              className="mt-2 w-full bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-indigo-900/40 flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" /> 全部下載至電腦
            </button>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 flex-1 flex flex-col gap-4">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              整體壓縮成效
            </h3>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-black text-slate-900">{savedPercent}</span>
              <span className="text-lg font-bold text-emerald-500 text-opacity-80">% 節省</span>
            </div>
            
            <div className="space-y-3 mt-2">
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-500">原始總大小</span>
                <span className="text-slate-800 font-semibold bg-slate-100 px-2 py-1 rounded">{formatBytes(totalOriginal)}</span>
              </div>
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-500">壓縮後總大小</span>
                <span className="text-slate-800 font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded">{formatBytes(totalCompressed)}</span>
              </div>
              <div className="h-px bg-slate-100 my-1"></div>
              <div className="flex justify-between text-xs items-center text-indigo-700">
                <span className="font-medium">節省總流量</span>
                <span className="font-bold">{formatBytes(savedBytes)}</span>
              </div>
            </div>
            
            <div className="mt-auto p-4 bg-amber-50 rounded-xl border border-amber-100 mt-6">
              <p className="text-[11px] leading-relaxed text-amber-800 font-medium italic">
                "所有圖片的壓縮運算皆於您的瀏覽器本地端執行。您的圖片不會上傳至任何雲端伺服器，100% 保障您的隱私與資料安全。"
              </p>
            </div>
          </div>
        </aside>
      </main>
      
      <footer className="bg-white border-t border-slate-200 px-4 md:px-8 py-3 flex justify-between items-center shrink-0 mt-auto">
        <div className="flex items-center gap-4">
           <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
             <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div> 系統運作正常
           </span>
        </div>
        <div className="flex gap-4 text-[11px] font-bold text-slate-400 uppercase tracking-tighter">
           <span className="cursor-default">純前端工具</span>
        </div>
      </footer>

      {/* Crop/Resize Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <CropIcon className="w-5 h-5 text-indigo-600" />
                裁切與調整尺寸
              </h3>
              <button onClick={() => setEditingItem(null)} className="p-2 -mr-2 text-slate-400 hover:bg-slate-200 hover:text-slate-600 rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            {/* Modal Body */}
            <div className="flex-1 overflow-auto flex flex-col md:flex-row bg-slate-100 min-h-0">
              <div className="flex-1 p-4 md:p-6 sm:min-h-[400px] flex items-center justify-center">
                <div className="w-full max-h-full rounded-xl overflow-auto shadow-sm border border-slate-200/50 flex justify-center bg-black/5">
                  <ReactCrop
                    crop={crop}
                    aspect={isAspectLocked ? aspectRatio : undefined}
                    onChange={(c) => setCrop(c)}
                    onComplete={(c) => {
                      setCompletedCrop(c);
                      if (imgRef.current) {
                        syncDimensions(c, imgRef.current);
                      }
                    }}
                  >
                    <img 
                      ref={imgRef} 
                      alt="Crop me" 
                      src={editingItem.blobUrl || editingItem.previewUrl} 
                      className="max-h-[60vh] object-contain"
                      onLoad={(e) => {
                        const { naturalWidth, naturalHeight } = e.currentTarget;
                        setAspectRatio(naturalWidth / naturalHeight);
                        setCrop({
                          unit: '%',
                          x: 10,
                          y: 10,
                          width: 80,
                          height: 80
                        });
                      }}
                    />
                  </ReactCrop>
                </div>
              </div>
              
              {/* Settings Panel */}
              <div className="w-full md:w-72 bg-white border-l border-slate-200 p-6 flex flex-col gap-6 shrink-0 overflow-y-auto">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h4 className="text-sm font-bold text-slate-800">輸出尺寸 (畫素)</h4>
                    <button
                      onClick={toggleAspectLock}
                      className={`p-1.5 rounded-lg transition-colors flex items-center gap-1 text-xs ${isAspectLocked ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                      title="等比鎖定"
                    >
                      {isAspectLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-slate-500">寬度 (Width)</label>
                      <div className="relative">
                        <input
                          type="number"
                          value={resizeWidth}
                          onChange={(e) => handleWidthChange(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 pl-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                        />
                        <span className="absolute right-3 top-2 text-xs text-slate-400">px</span>
                      </div>
                    </div>
                    
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-slate-500">高度 (Height)</label>
                      <div className="relative">
                        <input
                          type="number"
                          value={resizeHeight}
                          onChange={(e) => handleHeightChange(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 pl-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                        />
                        <span className="absolute right-3 top-2 text-xs text-slate-400">px</span>
                      </div>
                    </div>
                  </div>
                  
                  <p className="text-[11px] text-slate-400 leading-relaxed bg-slate-50 p-3 rounded-lg mt-4">
                    提示：拖拉左側裁切框可調整顯示範圍。修改上方數值可強制指定輸出的「確切像素」尺寸來縮放結果。
                  </p>
                </div>
              </div>
            </div>
            
            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-white flex justify-end gap-3 shrink-0">
              <button 
                onClick={() => setEditingItem(null)}
                className="px-5 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                取消
              </button>
              <button 
                onClick={handleApplyCrop}
                className="px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-sm shadow-indigo-600/20 flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                套用並重新壓縮
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

