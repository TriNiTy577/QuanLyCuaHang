import { useEffect, useRef, useState, useCallback } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { XIcon, CameraIcon, ZapIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface BarcodeScannerProps {
  onScan: (code: string) => void;
  isOpen: boolean;
  onClose: () => void;
  title?: string;
}

export const BarcodeScanner = ({
  onScan,
  isOpen,
  onClose,
  title = 'Quét mã vạch',
}: BarcodeScannerProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastScannedRef = useRef<string>('');

  const stopScanning = useCallback(() => {
    if (readerRef.current) {
      readerRef.current = null;
    }
    if (videoRef.current?.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach((track: MediaStreamTrack) => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  }, []);


  const startScanning = useCallback(async () => {
    if (isScanning || !videoRef.current) return;

    try {
      setError(null);
      const reader = new BrowserMultiFormatReader();
      // Configure supported formats for retail barcodes via hints
      const formats = [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39,
        BarcodeFormat.CODE_93,
        BarcodeFormat.ITF,
        BarcodeFormat.RSS_14,
        BarcodeFormat.RSS_EXPANDED,
      ];
      reader.setHints(new Map([[DecodeHintType.POSSIBLE_FORMATS, formats]]));
      readerRef.current = reader;

      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      if (devices.length === 0) {
        setError('Không tìm thấy camera. Vui lòng kết nối camera hoặc cấp quyền truy cập.');
        return;
      }

      // Prefer back camera (environment) for mobile
      const preferredDevice = devices.find((d) => d.label.toLowerCase().includes('back')) ?? devices[0];

      await reader.decodeFromVideoDevice(
        preferredDevice.deviceId,
        videoRef.current,
        (result, err) => {
          if (result) {
            const code = result.getText();
            // Prevent duplicate scans within 2 seconds
            if (code !== lastScannedRef.current) {
              lastScannedRef.current = code;
              setTimeout(() => {
                lastScannedRef.current = '';
              }, 2000);
              onScan(code);
            }
          }
          if (err && err.name !== 'NotFoundException') {
            // Ignore NotFoundException - it's normal when no barcode in frame
            console.debug('Barcode scan error:', err);
          }
        }
      );

      setIsScanning(true);
      setHasPermission(true);
    } catch (err) {
      console.error('Failed to start barcode scanner:', err);
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setError('Quyền truy cập camera bị từ chối. Vui lòng cấp quyền trong cài đặt trình duyệt.');
      } else {
        setError('Không thể khởi động camera. Vui lòng thử lại.');
      }
    }
  }, [isScanning, onScan]);

  useEffect(() => {
    if (isOpen) {
      startScanning();
    } else {
      stopScanning();
    }
    return () => stopScanning();
  }, [isOpen, startScanning, stopScanning]);

  // Handle Enter key on result to confirm
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isScanning) {
      onClose();
    }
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
      <div className="relative w-full max-w-md bg-white rounded-xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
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

        {/* Video Preview */}
        <div className="relative aspect-video bg-gray-900 overflow-hidden">
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            playsInline
            muted
            autoPlay
          />
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white bg-black/80">
              <ZapIcon className="h-12 w-12 text-amber-400 mb-3" />
              <p className="text-lg font-medium mb-2">Không thể quét mã vạch</p>
              <p className="text-sm text-gray-300 mb-4 max-w-xs">{error}</p>
              <Button variant="outline" className="w-auto" onClick={startScanning}>
                Thử lại
              </Button>
            </div>
          )}
          {!hasPermission && !error && !isScanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white bg-black/80">
              <CameraIcon className="h-12 w-12 text-gray-400 mb-3" />
              <p className="text-lg font-medium">Đang khởi động camera...</p>
            </div>
          )}
          {/* Scan guide overlay */}
          {isScanning && !error && (
            <>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="relative w-48 h-28">
                  <div className="absolute inset-0 border-2 border-primary-500/80 rounded-lg" />
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-0.5 h-3 bg-primary-500" />
                  <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-0.5 h-3 bg-primary-500" />
                  <div className="absolute -left-3 top-1/2 -translate-y-1/2 w-3 h-0.5 bg-primary-500" />
                  <div className="absolute -right-3 top-1/2 -translate-y-1/2 w-3 h-0.5 bg-primary-500" />
                </div>
              </div>
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center text-white text-sm bg-black/50 px-3 py-1.5 rounded-full">
                Hãy đặt mã vạch vào khung quét
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center justify-center gap-4 text-sm text-gray-600">
            <kbd className="px-2 py-1 bg-gray-100 rounded border border-gray-200 font-mono">Escape</kbd>
            <span>Đóng</span>
          </div>
        </div>
      </div>
    </div>
  );
};