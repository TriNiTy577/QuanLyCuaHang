import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { cn } from '@/utils/cn';
import {
  LayoutDashboardIcon,
  UsersIcon,
  PackageIcon,
  PackagePlusIcon,
  FileTextIcon,
  ClipboardCheckIcon,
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
  LayersIcon,
  StoreIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Avatar, AvatarFallback } from '@/components/ui/Avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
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
  return roles.map((r) => ROLE_LABELS[r] || r).join(' · ');
};

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  badgeKey?: 'alerts' | 'qrExceptions' | 'adjustments' | 'labels' | 'pendingShifts';
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Vận hành',
    items: [
      { name: 'Tổng quan', href: '/dashboard', icon: LayoutDashboardIcon, roles: ['OWNER'] },
      { name: 'Bán hàng (POS)', href: '/pos', icon: CreditCardIcon, roles: ['CASHIER', 'OWNER'] },
      { name: 'Ca làm việc', href: '/shifts', icon: FileTextIcon, roles: ['OWNER', 'CASHIER'] },
      { name: 'Phê duyệt ca', href: '/shifts/pending', icon: ClipboardCheckIcon, roles: ['OWNER'], badgeKey: 'pendingShifts' },
      { name: 'Ngoại lệ QR', href: '/qr-exceptions', icon: AlertTriangleIcon, roles: ['OWNER'], badgeKey: 'qrExceptions' },
    ],
  },
  {
    label: 'Hàng hóa và kho',
    items: [
      { name: 'Danh mục', href: '/categories', icon: LayersIcon, roles: ['OWNER'] },
      { name: 'Sản phẩm', href: '/skus', icon: BoxIcon, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] },
      { name: 'Tem đổi giá', href: '/label-reprints', icon: TagIcon, roles: ['OWNER', 'WAREHOUSE'], badgeKey: 'labels' },
      { name: 'Nhập kho', href: '/goods-receipts', icon: PackagePlusIcon, roles: ['OWNER', 'WAREHOUSE'] },
      { name: 'Tồn kho và lô', href: '/inventory', icon: PackageIcon, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] },
      { name: 'Điều chỉnh tồn', href: '/stock-adjustments', icon: SlidersHorizontalIcon, roles: ['OWNER', 'WAREHOUSE'], badgeKey: 'adjustments' },
      { name: 'Cảnh báo kho', href: '/alerts', icon: BellIcon, roles: ['OWNER', 'WAREHOUSE'], badgeKey: 'alerts' },
    ],
  },
  {
    label: 'Quản trị',
    items: [
      { name: 'Báo cáo', href: '/reports', icon: BarChart3Icon, roles: ['OWNER'] },
      { name: 'Nhật ký thao tác', href: '/audit-logs', icon: ShieldCheckIcon, roles: ['OWNER'] },
      { name: 'Người dùng', href: '/users', icon: UsersIcon, roles: ['OWNER'] },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export const MainLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!sidebarOpen) return;
    closeButton.current?.focus();
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        menuButton.current?.focus();
      }
    };
    const desktop = window.matchMedia?.('(min-width: 1024px)');
    const reset = () => setSidebarOpen(false);
    desktop?.addEventListener?.('change', reset);
    window.addEventListener('keydown', dismiss);
    return () => {
      window.removeEventListener('keydown', dismiss);
      desktop?.removeEventListener?.('change', reset);
    };
  }, [sidebarOpen]);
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
    // Xóa sạch React Query cache để tránh rò rỉ dữ liệu giữa các ca/tài khoản dùng chung máy POS
    queryClient.clear();
    logout();
    navigate('/login', { replace: true, state: null });
  };

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.some((role) => user?.roles.includes(role))),
  })).filter((group) => group.items.length > 0);

  const currentNav = ALL_NAV_ITEMS.find(
    (item) =>
      location.pathname === item.href ||
      (item.href !== '/shifts' && location.pathname.startsWith(item.href + '/'))
  );

  return (
    <div className="min-h-screen bg-surface-50 text-surface-900">
      {/* Mobile overlay */}
      <div
        className={cn(
          'no-print fixed inset-0 z-40 bg-surface-900/40 transition-opacity lg:hidden',
          sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar */}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 shop-nav flex flex-col w-[216px] border-r border-surface-200 bg-white transform transition-transform duration-200 lg:translate-x-0 lg:visible',
          sidebarOpen ? 'translate-x-0' : 'invisible -translate-x-full'
        )}
        id="shop-navigation" aria-label="Menu cửa hàng"
      >
        <div className="flex h-[52px] shrink-0 items-center justify-between px-4 border-b border-surface-200">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-600 text-white">
              <StoreIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-surface-900">TapHoa</span>
              <span className="block text-[11px] font-medium text-surface-500">Quản lý cửa hàng</span>
            </div>
          </div>
          <button
            className="lg:hidden p-1.5 rounded-md text-surface-500 hover:bg-surface-100"
            onClick={() => setSidebarOpen(false)}
            ref={closeButton} aria-label="Đóng menu"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-3" aria-label="Điều hướng chính">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 mb-1 text-[11px] font-semibold uppercase tracking-wider text-surface-500">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    location.pathname === item.href ||
                    (item.href !== '/shifts' && location.pathname.startsWith(item.href + '/'));
                  const count = item.badgeKey ? (badgeCounts[item.badgeKey] ?? 0) : 0;

                  return (
                    <NavLink
                      key={item.href}
                      end={item.href === '/shifts'}
                      to={item.href}
                      className={cn(
                        'relative flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-primary-50 text-primary-700 font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-1 before:rounded-r before:bg-primary-600'
                          : 'text-surface-600 hover:bg-surface-100 hover:text-surface-900'
                      )}
                      onClick={() => setSidebarOpen(false)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary-600' : 'text-surface-400')}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {count > 0 && (
                        <span className="ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-danger-600 px-1.5 text-[11px] font-semibold text-white tabular-nums">
                          {count > 99 ? '99+' : count}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 px-2 py-1.5 border-t border-surface-200">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-surface-600 hover:text-danger-600 hover:bg-danger-50"
            onClick={handleLogout}
          >
            <LogOutIcon className="h-4 w-4 mr-2" />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-[216px]" inert={sidebarOpen || undefined}>
        <header className="no-print sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-surface-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden p-1.5 rounded-md text-surface-600 hover:bg-surface-100"
              onClick={() => setSidebarOpen(true)}
              ref={menuButton} aria-controls="shop-navigation" aria-expanded={sidebarOpen} aria-label="Mở menu"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <span className="hidden lg:block text-sm text-surface-500">
              {visibleGroups.find(group => group.items.some(item => item.href === currentNav?.href))?.label || 'TapHoa'}
              <span aria-hidden="true" className="ml-3 text-surface-300">/</span>
            </span>
            <span className="text-sm font-semibold text-surface-800 truncate">
              {currentNav?.name ?? 'TapHoa'}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <DropdownMenu open={userMenuOpen} onOpenChange={setUserMenuOpen}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-9 gap-2 px-2 rounded-md">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-primary-50 text-primary-700 text-xs font-semibold">
                      {user?.fullName?.charAt(0) || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden sm:flex flex-col items-start leading-tight">
                    <span className="text-xs font-semibold text-surface-900 truncate max-w-[150px]">
                      {user?.fullName || user?.username}
                    </span>
                    <span className="text-[11px] text-surface-500 truncate max-w-[150px]">
                      {formatRoles(user?.roles)}
                    </span>
                  </span>
                  <ChevronDownIcon className="h-3.5 w-3.5 text-surface-400" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-3 py-2 border-b border-surface-200">
                  <p className="text-sm font-semibold text-surface-900">{user?.fullName}</p>
                  <p className="text-xs text-surface-500">@{user?.username}</p>
                  <p className="text-xs font-medium text-primary-700 mt-1">{formatRoles(user?.roles)}</p>
                </div>
                <DropdownMenuItem onClick={handleLogout} className="text-danger-600 focus:text-danger-600">
                  <LogOutIcon className="mr-2 h-4 w-4" />
                  Đăng xuất
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="page-body p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};