import { useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router';
import { cn } from '@/utils/cn';
import { LayoutDashboardIcon, UsersIcon, PackageIcon, ShoppingCartIcon, FileTextIcon, SettingsIcon, LogOutIcon, MenuIcon, XIcon, ChevronDownIcon, BoxIcon, CreditCardIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Avatar, AvatarFallback } from '@/components/ui/Avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import { useAuthStore } from '@/stores/authStore';

import type { Role } from '@/types/api';

const formatRoles = (roles?: Role[]): string => {
  if (!roles || roles.length === 0) return '—';
  return roles.join(' • ');
};

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboardIcon, roles: ['OWNER'] as Role[] },
  { name: 'Người dùng', href: '/users', icon: UsersIcon, roles: ['OWNER'] as Role[] },
  { name: 'Danh mục', href: '/categories', icon: PackageIcon, roles: ['OWNER'] as Role[] },
  { name: 'Sản phẩm', href: '/skus', icon: BoxIcon, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] as Role[] },
  { name: 'Bán hàng (POS)', href: '/pos', icon: CreditCardIcon, roles: ['OWNER', 'CASHIER'] as Role[] },
  { name: 'Nhập kho', href: '/goods-receipts', icon: ShoppingCartIcon, roles: ['OWNER', 'WAREHOUSE'] as Role[] },
  { name: 'Tồn kho', href: '/inventory', icon: PackageIcon, roles: ['OWNER', 'CASHIER', 'WAREHOUSE'] as Role[] },
  { name: 'Ca làm việc', href: '/shifts', icon: FileTextIcon, roles: ['OWNER', 'CASHIER'] as Role[] },
  { name: 'Phê duyệt ca', href: '/shifts/pending', icon: SettingsIcon, roles: ['OWNER'] as Role[] },
];

export const MainLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const filteredNav = navigation.filter((item) =>
    item.roles.some((role) => user?.roles.includes(role))
  );

  return (
    <div className="min-h-screen bg-surface-50">
      {/* Mobile sidebar overlay */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden',
          sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 border-r border-border-color bg-white transform transition-transform duration-200 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-label="Sidebar"
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-border-color">
          <h1 className="text-lg font-bold text-primary-600">TapHoa</h1>
          <button
            className="lg:hidden p-2 rounded-md hover:bg-surface-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1" aria-label="Main navigation">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.href || location.pathname.startsWith(item.href + '/');
            return (
              <NavLink
                key={item.href}
                to={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-surface-600 hover:bg-surface-100 hover:text-surface-900'
                )}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {item.name}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border-color">
          <div className="flex items-center gap-3 px-1 py-2">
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
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border-color bg-white px-4 lg:px-6">
          <button
            className="lg:hidden p-2 rounded-md hover:bg-surface-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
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
            <Button
              variant="outline"
              size="sm"
              className="text-danger-600 border-danger-200 hover:bg-danger-50"
              onClick={handleLogout}
            >
              <LogOutIcon className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </Button>
          </div>
        </header>

        {/* Page content */}
        <main className="p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};