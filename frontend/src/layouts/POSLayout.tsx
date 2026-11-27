import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { cn } from '@/utils/cn';
import { MenuIcon, XIcon, LogOutIcon, ChevronDownIcon, ScanBarcodeIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Avatar, AvatarFallback } from '@/components/ui/Avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/DropdownMenu';
import { useAuthStore } from '@/stores/authStore';
import { useShiftStore } from '@/stores/shiftStore';

export const POSLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { currentShift } = useShiftStore();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleCloseShift = () => {
    if (currentShift) {
      navigate(`/shifts/${currentShift.id}`);
    }
  };

  return (
    <div className="min-h-screen bg-surface-50 flex flex-col">
      {/* Topbar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border-color bg-white px-4">
        <div className="flex items-center gap-4">
          <button
            className="lg:hidden p-2 rounded-md hover:bg-surface-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <MenuIcon className="h-6 w-6" />
          </button>
          <h1 className="text-lg font-bold text-primary-600">TapHoa POS</h1>
          {currentShift && (
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-success-50 px-2.5 py-0.5 text-xs font-medium text-success-700">
              <span className="h-1.5 w-1.5 rounded-full bg-success-500" />
              Ca đang mở: {currentShift.cashierName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu open={userMenuOpen} onOpenChange={setUserMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="relative h-9 w-9 rounded-full p-0">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="text-sm font-medium">
                    {user?.fullName?.charAt(0) || 'U'}
                  </AvatarFallback>
                </Avatar>
                <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-4 py-2 border-b border-border-color">
                <p className="text-sm font-medium">{user?.fullName}</p>
                <p className="text-xs text-surface-500 capitalize">{user?.roles[0]?.toLowerCase()}</p>
              </div>
              {currentShift && (
                <>
                  <DropdownMenuItem onClick={handleCloseShift}>
                    <XIcon className="mr-2 h-4 w-4" />
                    Đóng ca
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onClick={handleLogout}>
                <LogOutIcon className="mr-2 h-4 w-4" />
                Đăng xuất
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Mobile sidebar overlay */}
        <div
          className={cn(
            'fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden',
            sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
          )}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />

        {/* Sidebar - Quick actions */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-50 w-72 border-r border-border-color bg-white transform transition-transform duration-200 overflow-y-auto lg:translate-x-0',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          )}
          aria-label="Quick actions"
        >
          <div className="p-4 border-b border-border-color">
            <h2 className="text-sm font-semibold text-surface-500 uppercase tracking-wider">
              Thao tác nhanh
            </h2>
          </div>
          <nav className="p-4 space-y-2" aria-label="Quick actions">
            <Button
              variant="outline"
              className="w-full justify-start gap-3"
              onClick={() => setSidebarOpen(false)}
            >
              <ScanBarcodeIcon className="h-5 w-5" />
              Quét mã vạch
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start gap-3"
              onClick={() => { navigate('/pos'); setSidebarOpen(false); }}
            >
              <MenuIcon className="h-5 w-5" />
              Trang chủ POS
            </Button>
          </nav>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-auto lg:pl-0">
          <div className="p-4 lg:p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};