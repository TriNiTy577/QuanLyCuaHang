import { useEffect, useRef, useState, useCallback } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  XIcon,
  CameraIcon,
  ZapIcon,
  UploadIcon,
  ImageIcon,
  CheckCircle2Icon,
  AlertCircleIcon,
  Loader2Icon,
  ScanLineIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

export type ScanResult = { ok: boolean; message?: string } | void;

interface BarcodeScannerProps {
  onScan: (code: string) => Promise<ScanResult> | ScanResult;
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  initialMode?: 'image' | 'camera';
}

const SUPPORTED_FORMATS = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
  BarcodeFormat.RSS_14,
  BarcodeFormat.RSS_EXPANDED,
];

function createReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_FORMATS],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  return new BrowserMultiFormatReader(hints);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc tệp ảnh này'));
    img.src = url;
  });
}

function renderToWhiteCanvas(
  source: HTMLImageElement | HTMLVideoElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  scale: number,
  maxDim: number,
  mode: 'normal' | 'adaptive' | 'threshold',
  thresholdVal = 155
): HTMLCanvasElement {
  const padding = 48;
  let dw = Math.max(1, Math.round(sw * scale));
  let dh = Math.max(1, Math.round(sh * scale));
  if (Math.max(dw, dh) > maxDim) {
    const ratio = maxDim / Math.max(dw, dh);
    dw = Math.max(1, Math.round(dw * ratio));
    dh = Math.max(1, Math.round(dh * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = dw + padding * 2;
  canvas.height = dh + padding * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.drawImage(source, sx, sy, sw, sh, padding, padding, dw, dh);

  if (mode === 'adaptive' || mode === 'threshold') {
    const imageData = ctx.getImageData(padding, padding, dw, dh);
    const d = imageData.data;

    if (mode === 'adaptive') {
      // Kéo giãn tương phản cục bộ (khắc phục lóa màn hình điện thoại & viền tối)
      let minLum = 255;
      let maxLum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
      }
      const range = Math.max(1, maxLum - minLum);
      // Ngưỡng động đặt cao hơn trung bình một chút vì màn hình điện thoại thường sáng lóa
      const dynThreshold = minLum + range * 0.58;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const v = lum < dynThreshold ? 0 : 255;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
    } else {
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const v = lum < thresholdVal ? 0 : 255;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(imageData, padding, padding);
  }

  return canvas;
}

async function tryNativeBarcodeDetector(
  source: CanvasImageSource
): Promise<string | null> {
  const DetectorCtor = (window as unknown as {
    BarcodeDetector?: new (opts: { formats: string[] }) => {
      detect: (src: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
    };
  }).BarcodeDetector;
  if (!DetectorCtor) return null;
  try {
    const detector = new DetectorCtor({
      formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'code_93', 'upc_a', 'upc_e', 'itf', 'codabar'],
    });
    const results = await detector.detect(source);
    const val = results?.[0]?.rawValue?.trim();
    return val || null;
  } catch {
    return null;
  }
}

async function decodeBarcodeFromImageUrl(url: string): Promise<string> {
  const img = await loadImage(url);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const nativeCode = await tryNativeBarcodeDetector(img);
  if (nativeCode) return nativeCode;

  const reader = createReader();
  const attempts: Array<() => HTMLCanvasElement> = [
    () => renderToWhiteCanvas(img, 0, 0, w, h, 1, 1400, 'normal'),
    () => renderToWhiteCanvas(img, 0, 0, w, h, 2, 1800, 'normal'),
    () => renderToWhiteCanvas(img, 0, 0, w, h, 1, 1400, 'adaptive'),
    () => renderToWhiteCanvas(img, 0, 0, w, h, 1, 1400, 'threshold', 160),
    () => renderToWhiteCanvas(img, 0, 0, w, h, 2, 1800, 'threshold', 140),
  ];

  for (const makeCanvas of attempts) {
    try {
      const canvas = makeCanvas();
      const result = reader.decodeFromCanvas(canvas);
      const text = result.getText().trim();
      if (text) return text;
    } catch {
      // thử phương án kế tiếp
    }
  }

  const direct = await reader.decodeFromImageUrl(url);
  return direct.getText().trim();
}

async function decodeBarcodeFromVideoFrame(
  video: HTMLVideoElement,
  reader: BrowserMultiFormatReader,
  thorough: boolean
): Promise<string | null> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  // 1. Thử BarcodeDetector phần cứng của trình duyệt (nếu có)
  const nativeCode = await tryNativeBarcodeDetector(video);
  if (nativeCode) return nativeCode;

  // Vùng khung xanh ở giữa (chiếm 66% rộng x 52% cao)
  const cw = Math.round(vw * 0.66);
  const ch = Math.round(vh * 0.52);
  const cx = Math.round((vw - cw) / 2);
  const cy = Math.round((vh - ch) / 2);

  const passes: Array<() => HTMLCanvasElement> = thorough
    ? [
        () => renderToWhiteCanvas(video, cx, cy, cw, ch, 1.5, 1280, 'adaptive'),
        () => renderToWhiteCanvas(video, cx, cy, cw, ch, 1.2, 1280, 'normal'),
        () => renderToWhiteCanvas(video, cx, cy, cw, ch, 1.5, 1280, 'threshold', 170),
        () => renderToWhiteCanvas(video, cx, cy, cw, ch, 1.5, 1280, 'threshold', 135),
        () => renderToWhiteCanvas(video, 0, 0, vw, vh, 1, 1280, 'adaptive'),
        () => renderToWhiteCanvas(video, 0, 0, vw, vh, 1, 1280, 'normal'),
      ]
    : [
        () => renderToWhiteCanvas(video, cx, cy, cw, ch, 1.3, 1100, 'adaptive'),
        () => renderToWhiteCanvas(video, cx, cy, cw, ch, 1, 1100, 'normal'),
        () => renderToWhiteCanvas(video, 0, 0, vw, vh, 1, 1100, 'normal'),
      ];

  for (const makeCanvas of passes) {
    try {
      const canvas = makeCanvas();
      const result = reader.decodeFromCanvas(canvas);
      const text = result.getText().trim();
      if (text) return text;
    } catch {
      // tiếp tục lượt kế tiếp
    }
  }
  return null;
}

export const BarcodeScanner = ({
  onScan,
  isOpen,
  onClose,
  title = 'Quét mã vạch',
  initialMode = 'image',
}: BarcodeScannerProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isFrameBusyRef = useRef(false);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastScannedRef = useRef<string>('');

  const [mode, setMode] = useState<'image' | 'camera'>(initialMode);
  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStatus, setCameraStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodedCode, setDecodedCode] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    isFrameBusyRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  }, []);

  const handleDetectedFromCamera = useCallback(
    async (code: string) => {
      if (!code || code === lastScannedRef.current) return;
      lastScannedRef.current = code;
      setTimeout(() => {
        lastScannedRef.current = '';
      }, 2000);

      const res = await onScan(code);
      if (res && res.ok === false) {
        setCameraStatus({
          type: 'err',
          text: `Đã đọc mã "${code}", nhưng POS báo lỗi: ${res.message || 'Không tìm thấy mã vạch'}.`,
        });
      } else {
        setCameraStatus({ type: 'ok', text: `Đã thêm mã "${code}" vào giỏ hàng!` });
        setTimeout(() => {
          onClose();
        }, 450);
      }
    },
    [onScan, onClose]
  );

  const startCamera = useCallback(async () => {
    if (!videoRef.current) return;
    stopCamera();
    setCameraError(null);
    setCameraStatus(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ mở camera. Hãy dùng tab "Tải ảnh từ máy tính".');
      return;
    }

    try {
      // Yêu cầu độ phân giải HD 720p để vạch mảnh không bị nhòe
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      if (!readerRef.current) {
        readerRef.current = createReader();
      }

      setIsScanning(true);

      // Vòng lặp quét tự động mỗi 260ms với chuẩn hóa tương phản vùng giữa
      scanTimerRef.current = window.setInterval(async () => {
        if (isFrameBusyRef.current || !videoRef.current || !readerRef.current) return;
        if (videoRef.current.readyState < 2) return;
        isFrameBusyRef.current = true;
        try {
          const code = await decodeBarcodeFromVideoFrame(videoRef.current, readerRef.current, false);
          if (code) {
            await handleDetectedFromCamera(code);
          }
        } finally {
          isFrameBusyRef.current = false;
        }
      }, 260);
    } catch (err) {
      console.error('Failed to start barcode scanner:', err);
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setCameraError('Quyền truy cập camera bị từ chối. Vui lòng cấp quyền hoặc dùng tab "Tải ảnh từ máy tính".');
      } else if (err instanceof Error && err.name === 'NotFoundError') {
        setCameraError('Không tìm thấy webcam trên máy tính. Hãy chuyển sang tab "Tải ảnh từ máy tính".');
      } else {
        setCameraError('Không thể khởi động camera. Bạn có thể chuyển sang tab "Tải ảnh từ máy tính".');
      }
    }
  }, [stopCamera, handleDetectedFromCamera]);

  const handleManualCapture = async () => {
    if (!videoRef.current || !readerRef.current || isCapturing) return;
    setIsCapturing(true);
    setCameraStatus(null);
    try {
      const code = await decodeBarcodeFromVideoFrame(videoRef.current, readerRef.current, true);
      if (code) {
        lastScannedRef.current = '';
        await handleDetectedFromCamera(code);
      } else {
        setCameraStatus({
          type: 'err',
          text: 'Chưa đọc được mã vạch. Hãy giảm độ sáng màn hình điện thoại xuống ~40%, giữ cách webcam 15–20cm và thử lại.',
        });
      }
    } finally {
      setIsCapturing(false);
    }
  };

  const handleImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        setImageError('Vui lòng chọn tệp hình ảnh (.png, .jpg, .webp, .bmp, .svg).');
        return;
      }

      setImageError(null);
      setDecodedCode(null);
      setIsDecoding(true);

      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });

      try {
        const code = await decodeBarcodeFromImageUrl(objectUrl);
        const res = await onScan(code);
        if (res && res.ok === false) {
          setDecodedCode(null);
          setImageError(
            `Đã đọc được mã "${code}", nhưng không thêm được vào đơn: ${res.message || 'Mã chưa có trong danh mục SKU'}.`
          );
        } else {
          setDecodedCode(code);
          setTimeout(() => {
            onClose();
          }, 500);
        }
      } catch {
        setImageError(
          'Không đọc được mã vạch trong ảnh. Hãy dùng ảnh mã vạch 1D (EAN-13 / Code 128) nền trắng, vạch đen rõ nét.'
        );
      } finally {
        setIsDecoding(false);
      }
    },
    [onScan, onClose]
  );

  // Reset state when opening / closing
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setDecodedCode(null);
      setImageError(null);
      setCameraError(null);
      setCameraStatus(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    setMode(initialMode);
  }, [isOpen, initialMode, stopCamera]);

  // Start or stop camera based on active tab
  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      if (mode === 'camera') stopCamera();
    };
  }, [isOpen, mode, startCamera, stopCamera]);

  // Support Ctrl+V paste barcode image directly on PC
  useEffect(() => {
    if (!isOpen || mode !== 'image') return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleImageFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, mode, handleImageFile]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-title"
    >
      <div className="relative w-full max-w-lg bg-white rounded-xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-200">
          <h2 id="scanner-title" className="text-lg font-semibold text-gray-900">
            {title}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng quét mã vạch"
            className="text-gray-500 hover:text-gray-700"
          >
            <XIcon className="h-5 w-5" />
          </Button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-2 bg-gray-100 border-b border-gray-200">
          <button
            type="button"
            onClick={() => setMode('image')}
            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
              mode === 'image'
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <UploadIcon className="h-4 w-4" />
            Tải ảnh từ máy tính
          </button>
          <button
            type="button"
            onClick={() => setMode('camera')}
            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
              mode === 'camera'
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <CameraIcon className="h-4 w-4" />
            Quét bằng Camera
          </button>
        </div>

        {/* Body */}
        {mode === 'image' ? (
          <div className="p-4 space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImageFile(f);
                e.target.value = '';
              }}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleImageFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-300 bg-gray-50 hover:border-primary-400 hover:bg-primary-50/40'
              }`}
            >
              {previewUrl ? (
                <div className="space-y-3">
                  <div className="bg-white rounded-lg p-3 border border-gray-200 inline-flex items-center justify-center max-h-44 overflow-hidden">
                    <img
                      src={previewUrl}
                      alt="Ảnh mã vạch đã chọn"
                      className="max-h-36 object-contain"
                    />
                  </div>
                  <p className="text-xs text-gray-500">
                    Bấm vào đây để chọn ảnh khác, kéo thả ảnh mới hoặc nhấn <kbd className="px-1.5 py-0.5 bg-white border rounded font-mono">Ctrl+V</kbd> để dán ảnh
                  </p>
                </div>
              ) : (
                <div className="space-y-2 py-2">
                  <div className="mx-auto w-12 h-12 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-medium text-gray-800">
                    Bấm để chọn ảnh mã vạch từ máy tính hoặc kéo thả vào đây
                  </p>
                  <p className="text-xs text-gray-500">
                    Hỗ trợ PNG, JPG, WebP, SVG (EAN-13, Code 128...). Mẹo: có thể sao chép ảnh mã vạch rồi nhấn{' '}
                    <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded font-mono text-gray-700">Ctrl+V</kbd> trực tiếp!
                  </p>
                </div>
              )}
            </div>

            {isDecoding && (
              <div className="flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2.5 text-sm text-blue-700">
                <Loader2Icon className="h-4 w-4 animate-spin shrink-0" />
                Đang đọc mã vạch từ ảnh...
              </div>
            )}

            {decodedCode && !isDecoding && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2Icon className="h-5 w-5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-emerald-700 font-medium">Đã thêm sản phẩm vào giỏ hàng!</p>
                    <p className="text-base font-bold font-mono text-emerald-900 truncate">{decodedCode}</p>
                  </div>
                </div>
              </div>
            )}

            {imageError && !isDecoding && (
              <div className="flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 px-3.5 py-3 text-sm text-red-700">
                <AlertCircleIcon className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <span>{imageError}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 pb-3">
            <div className="relative aspect-video bg-gray-900 overflow-hidden">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                playsInline
                muted
                autoPlay
              />
              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white bg-black/85">
                  <ZapIcon className="h-10 w-10 text-amber-400 mb-3" />
                  <p className="text-base font-medium mb-1.5">Không thể mở Camera</p>
                  <p className="text-sm text-gray-300 mb-4 max-w-sm">{cameraError}</p>
                  <div className="flex items-center gap-2">
                    <Button variant="default" size="sm" onClick={() => setMode('image')}>
                      <UploadIcon className="h-4 w-4 mr-1.5" />
                      Tải ảnh từ máy tính
                    </Button>
                    <Button variant="outline" size="sm" className="text-white border-white/40 hover:bg-white/10" onClick={startCamera}>
                      Thử lại
                    </Button>
                  </div>
                </div>
              )}
              {!cameraError && !isScanning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white bg-black/80">
                  <CameraIcon className="h-10 w-10 text-gray-400 mb-3" />
                  <p className="text-base font-medium">Đang khởi động camera HD...</p>
                </div>
              )}
              {isScanning && !cameraError && (
                <>
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="relative w-2/3 h-1/2">
                      <div className="absolute inset-0 border-2 border-primary-500/90 rounded-lg" />
                      <div className="absolute top-1/2 left-2 right-2 h-0.5 bg-red-500/70" />
                    </div>
                  </div>
                  <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 text-center text-white text-xs bg-black/65 px-3 py-1 rounded-full whitespace-nowrap">
                    Đặt mã vạch nằm ngang vào khung xanh (giảm sáng điện thoại nếu bị lóa)
                  </div>
                </>
              )}
            </div>

            {isScanning && !cameraError && (
              <div className="px-4 flex items-center justify-between gap-2">
                <p className="text-xs text-gray-500">
                  Đang tự quét liên tục… hoặc bấm chụp để đọc kỹ hơn:
                </p>
                <Button size="sm" variant="outline" onClick={handleManualCapture} disabled={isCapturing}>
                  {isCapturing ? (
                    <Loader2Icon className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <ScanLineIcon className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Chụp & đọc ngay
                </Button>
              </div>
            )}

            {cameraStatus && (
              <div className="px-4">
                <div
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
                    cameraStatus.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {cameraStatus.type === 'ok' ? (
                    <CheckCircle2Icon className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircleIcon className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <span>{cameraStatus.text}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 bg-gray-50">
          <span className="text-xs text-gray-500">
            Nhấn <kbd className="px-1.5 py-0.5 bg-white rounded border border-gray-200 font-mono">Esc</kbd> để đóng
          </span>
          <Button variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </div>
  );
};
