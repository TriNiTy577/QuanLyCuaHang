import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { HomeIcon, RotateCcwIcon } from 'lucide-react';

export const NotFoundPage = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4">
      <div className="text-center space-y-6 max-w-md">
        <div className="text-9xl font-bold text-surface-200">404</div>
        <h1 className="text-3xl font-bold text-surface-900">Không tìm thấy trang</h1>
        <p className="text-surface-500">
          Trang bạn đang tìm kiếm không tồn tại hoặc đã bị di chuyển.
        </p>
        <div className="flex gap-3 justify-center">
          <Link to="/dashboard">
            <Button>
              <HomeIcon className="h-4 w-4 mr-2" />
              Về trang chủ
            </Button>
          </Link>
          <Button variant="outline" onClick={() => window.history.back()}>
            <RotateCcwIcon className="h-4 w-4 mr-2" />
            Quay lại
          </Button>
        </div>
      </div>
    </div>
  );
};