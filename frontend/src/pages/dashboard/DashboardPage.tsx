import { Card, CardContent } from '@/components/ui/Card';
import { UsersIcon, PackageIcon, ShoppingCartIcon, FileTextIcon } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/utils/cn';
import { PendingApprovalsCard } from '@/components/features/shifts/PendingApprovalsCard';

export const DashboardPage = () => {
  const stats = [
    { name: 'Người dùng', icon: UsersIcon, href: '/users', color: 'text-primary-600 bg-primary-50' },
    { name: 'Danh mục', icon: PackageIcon, href: '/categories', color: 'text-success-600 bg-success-50' },
    { name: 'Nhập kho', icon: ShoppingCartIcon, href: '/goods-receipts', color: 'text-warning-600 bg-warning-50' },
    { name: 'Ca làm việc', icon: FileTextIcon, href: '/shifts', color: 'text-danger-600 bg-danger-50' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-surface-900">Bảng điều khiển</h1>
        <p className="text-surface-500">Tổng quan cửa hàng TapHoa</p>
      </div>

      {/* Pending Approvals Card - shown at top if there are pending shifts */}
      <PendingApprovalsCard />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.name} to={stat.href} className="block">
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-surface-500">{stat.name}</p>
                      <p className="text-2xl font-bold text-surface-900 mt-1">—</p>
                    </div>
                    <div className={cn('p-3 rounded-lg', stat.color)}>
                      <Icon className="h-6 w-6" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
};