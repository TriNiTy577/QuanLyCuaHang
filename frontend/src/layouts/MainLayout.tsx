import { useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { cn } from '@/utils/cn';
import {
  LayoutDashboardIcon,
  UsersIcon,
  PackageIcon,
  ShoppingCartIcon,
  FileTextIcon,
  SettingsIcon,
  LogOutIcon,
  MenuIcon,
  XIcon,
  ChevronDownIcon,
  BoxIcon,
  CreditCardIcon,
  AlertTriangleIcon,
  SlidersHorizontalIcon,
  TagIcon,
  BellIcon,
  BarChart3Icon,
  ShieldCheckIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Avatar, AvatarFallback } from '@/components/ui/Avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import { useAuthStore } from '@/stores/authStore';
import { apiClient } from '@/api/client';
import { useAlerts, useDashboardSummary } from '@/api/sprint3to5';
import type { Role } from '@/types/api';

const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Chủ cửa hàng',
  CASHIER: 'Thu ngân',
  WAREHOUSE: 'Nhân viên kho',
};

const formatRoles = (roles?: Role[]): string => {
  if (!roles || roles.length === 0) return '—';
  return roles.map((r) => ROLE_LABELS[r] || r).join(' • ');
};

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  badgeKey?: 'alerts' | 'qrExceptions' | 'adjustments' | 'labels' | 'pendingShifts';
}

const navigation: NavItem[] = [
  { name: 'Bảng điều khiển', href: '/dashboard', icon: LayoutDashboardIcon, roles: ['OWNER'] },
  { name: 'Bán hàng (POS)', href: '/pos', icon: CreditCardIcon, roles: ['CASHIER'] },
  { name: 'Ca làm việc', href: '/shifts', icon: FileTextIcon, roles: ['OWNER', 'CASHIER'] },
  { name: 'Phê duyệt ca', href: '/shifts/pending', icon: SettingsIcon, roles: ['OWNER'], badgeKey: 'pendingShifts' },
  { name: 'Ngoại lệ QR', href: '/qr-exceptions', icon: AlertTriangleIcon, roles: ['OWNER'], badgeKey: 'qrExceptions' },
  { name: 'Danh mục', href: '/categories', icon: PackageIcon, roles: ['OWNER'] },
  { name: 'Sản phẩm (SKU)', href: '/skus', icon: BoxIcon, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] },
  { name: 'Tem đổi giá', href: '/label-reprints', icon: TagIcon, roles: ['OWNER', 'WAREHOUSE'], badgeKey: 'labels' },
  { name: 'Nhập kho', href: '/goods-receipts', icon: ShoppingCartIcon, roles: ['OWNER', 'WAREHOUSE'] },
  { name: 'Tồn kho & Lô', href: '/inventory', icon: PackageIcon, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] },
  { name: 'Điều chỉnh tồn', href: '/stock-adjustments', icon: SlidersHorizontalIcon, roles: ['OWNER', 'WAREHOUSE'], badgeKey: 'adjustments' },
  { name: 'Cảnh báo kho', href: '/alerts', icon: BellIcon, roles: ['OWNER', 'WAREHOUSE'], badgeKey: 'alerts' },
  { name: 'Báo cáo', href: '/reports', icon: BarChart3Icon, roles: ['OWNER'] },
  { name: 'Nhật ký thao tác', href: '/audit-logs', icon: ShieldCheckIcon, roles: ['OWNER'] },
  { name: 'Người dùng', href: '/users', icon: UsersIcon, roles: ['OWNER'] },
];

export const MainLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, logout } = useAuthStore();

  const isOwner = !!user?.roles.includes('OWNER');
  const isWarehouse = !!user?.roles.includes('WAREHOUSE');

  const { data: summary } = useDashboardSummary(isOwner);
  const { data: alerts } = useAlerts(isWarehouse && !isOwner);

  const badgeCounts: Record<string, number> = {
    alerts: isOwner ? (summary?.total_alerts_count ?? 0) : (alerts?.total_alerts ?? 0),
    qrExceptions: summary?.qr_exceptions_count ?? 0,
    adjustments: summary?.pending_adjustments_count ?? 0,
    labels: summary?.pending_labels_count ?? 0,
    pendingShifts: summary?.pending_shifts_count ?? 0,
  };

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // ignore if session already expired
    }
    queryClient.clear();
    logout();
    navigate('/login', { replace: true, state: null });
  };

  const filteredNav = navigation.filter((item) =>
    item.roles.some((role) => user?.roles.includes(role))
  );

  return (
    <div className="min-h-screen bg-surface-50">
      {/* Mobile overlay */}
      <div
        className={cn(
          'no-print fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden',
          sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar */}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 flex flex-col w-64 border-r border-border-color bg-white transform transition-transform duration-200 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-label="Sidebar"
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-4 border-b border-border-color">
          <h1 className="text-lg font-bold text-primary-600">TapHoa POS</h1>
          <button
            className="lg:hidden p-2 rounded-md hover:bg-surface-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Đóng menu"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5" aria-label="Điều hướng chính">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            const isActive =
              location.pathname === item.href ||
              (item.href !== '/shifts' && location.pathname.startsWith(item.href + '/'));
            const count = item.badgeKey ? (badgeCounts[item.badgeKey] ?? 0) : 0;

            return (
              <NavLink
                key={item.href}
                to={item.href}
                className={cn(
                  'flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-surface-600 hover:bg-surface-100 hover:text-surface-900'
                )}
                onClick={() => setSidebarOpen(false)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.name}</span>
                </span>
                {count > 0 && (
                  <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-danger-600 px-1.5 text-[11px] font-bold text-white tabular-nums">
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="shrink-0 p-3 border-t border-border-color">
          <div className="flex items-center gap-3 px-1 py-1.5">
            <Avatar className="h-9 w-9">
              <AvatarFallback className="text-sm font-medium">
                {user?.fullName?.charAt(0) || 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.fullName}</p>
              <p className="text-xs text-surface-500 truncate">{formatRoles(user?.roles)}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="mt-2 w-full justify-start text-danger-600 border-danger-200 hover:bg-danger-50"
            onClick={handleLogout}
          >
            <LogOutIcon className="h-4 w-4 mr-2" />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border-color bg-white px-4 lg:px-6">
          <button
            className="lg:hidden p-2 rounded-md hover:bg-surface-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Mở menu"
          >
            <MenuIcon className="h-6 w-6" />
          </button>

          <div className="flex-1 lg:flex-none" />

          <div className="flex items-center gap-2 sm:gap-4">
            <DropdownMenu open={userMenuOpen} onOpenChange={setUserMenuOpen}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-auto gap-2 px-2 py-1 rounded-lg">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="text-sm font-medium">
                      {user?.fullName?.charAt(0) || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden sm:flex flex-col items-start leading-tight">
                    <span className="text-sm font-medium text-surface-900 truncate max-w-[160px]">
                      {user?.fullName || user?.username}
                    </span>
                    <span className="text-xs text-surface-500 truncate max-w-[160px]">
                      {formatRoles(user?.roles)}
                    </span>
                  </span>
                  <ChevronDownIcon className="h-4 w-4 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-4 py-2 border-b border-border-color">
                  <p className="text-sm font-medium">{user?.fullName}</p>
                  <p className="text-xs text-surface-500">{user?.username}</p>
                  <p className="text-xs text-primary-700 mt-1">{formatRoles(user?.roles)}</p>
                </div>
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOutIcon className="mr-2 h-4 w-4" />
                  Đăng xuất
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
