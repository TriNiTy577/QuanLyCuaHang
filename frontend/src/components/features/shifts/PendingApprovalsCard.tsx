import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { AlertTriangleIcon, ArrowRightIcon } from 'lucide-react';
import { Link } from 'react-router';
import { usePendingApprovalsCount } from '@/api/shifts';

export const PendingApprovalsCard = () => {
  const { data: count = 0, isLoading } = usePendingApprovalsCount();

  if (count === 0 && !isLoading) {
    return null;
  }

  return (
    <Card className="border-warning-200 bg-warning-50">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-warning-900">
          <AlertTriangleIcon className="h-5 w-5 text-warning-600" />
          Ca chờ duyệt
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-surface-600">
            Có <strong className="text-warning-800 text-xl">{count}</strong> ca làm việc có chênh lệch quỹ
            vượt ngưỡng ±50.000 ₫ cần Chủ cửa hàng phê duyệt.
          </p>
          {isLoading && <span className="text-xs text-warning-600">Đang tải...</span>}
        </div>
        <Link to="/shifts/pending">
          <Button variant="default" className="w-full">
            Xem & phê duyệt
            <ArrowRightIcon className="h-4 w-4 ml-2" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
};