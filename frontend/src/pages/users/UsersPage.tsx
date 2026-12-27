import { useState, useCallback, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PlusIcon, SearchIcon, XIcon, FilterIcon, ChevronLeftIcon, ChevronRightIcon, RotateCcwIcon } from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/Table';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/DropdownMenu';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/Select';
import { useUsers } from '@/api/users';
import type { User, Role, UserStatus } from '@/types/api';
import { formatDate } from '@/utils/format';
import { UserFormModal } from './UserFormModal';
import { RoleAssignmentModal } from './RoleAssignmentModal';
import { ResetPasswordModal } from './ResetPasswordModal';
import { ToggleUserStatusDialog } from './ToggleUserStatusDialog';
import { cn } from '@/utils/cn';

const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Chủ cửa hàng',
  CASHIER: 'Thu ngân',
  WAREHOUSE: 'Kho',
};

const STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: 'Hoạt động',
  LOCKED: 'Đã khóa',
};

const STATUS_VARIANTS: Record<UserStatus, 'success' | 'danger' | 'default'> = {
  ACTIVE: 'success',
  LOCKED: 'danger',
};

const ALL_ROLES: Role[] = ['OWNER', 'CASHIER', 'WAREHOUSE'];
const ALL_STATUSES: UserStatus[] = ['ACTIVE', 'LOCKED'];

const normalizeText = (str: string): string =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

export const UsersPage = () => {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<UserStatus | 'ALL'>('ALL');
  const [roleAssignmentUser, setRoleAssignmentUser] = useState<User | null>(null);
  const [resetPasswordUser, setResetPasswordUser] = useState<User | null>(null);
  const [toggleStatusUser, setToggleStatusUser] = useState<User | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Debounce search 300ms với cleanup timer chuẩn
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const handleSearchClear = useCallback(() => {
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
  }, []);

  const handleRoleFilterChange = useCallback((value: Role | 'ALL') => {
    setRoleFilter(value);
    setPage(1);
  }, []);

  const handleStatusFilterChange = useCallback((value: UserStatus | 'ALL') => {
    setStatusFilter(value);
    setPage(1);
  }, []);

  const handleResetAll = useCallback(() => {
    setSearch('');
    setDebouncedSearch('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
    setPage(1);
  }, []);

  // Không truyền q lên backend để tránh backend lọc có dấu làm rỗng dữ liệu trước khi lọc client-side
  const { data, isLoading, isFetching, error, refetch } = useUsers(
    { page, size },
    { retry: 1 }
  );

  const allUsers = useMemo(() => data?.data ?? [], [data?.data]);

  // Tìm kiếm không phân biệt hoa/thường và không phân biệt dấu tiếng Việt
  const filteredUsers = useMemo(() => {
    const keyword = normalizeText(debouncedSearch);
    return allUsers.filter((user) => {
      const matchRole = roleFilter === 'ALL' || user.roles.includes(roleFilter);
      const matchStatus = statusFilter === 'ALL' || user.status === statusFilter;
      const matchSearch =
        keyword === '' ||
        normalizeText(user.username).includes(keyword) ||
        normalizeText(user.fullName).includes(keyword);
      return matchRole && matchStatus && matchSearch;
    });
  }, [allUsers, roleFilter, statusFilter, debouncedSearch]);

  const hasActiveFilters = Boolean(search) || roleFilter !== 'ALL' || statusFilter !== 'ALL';

  const getRoleBadges = (roles: Role[]) => {
    return roles.map((role) => (
      <Badge key={role} variant="default" className="whitespace-nowrap">
        {ROLE_LABELS[role]}
      </Badge>
    ));
  };

  const getStatusBadge = (status: UserStatus) => {
    return (
      <Badge variant={STATUS_VARIANTS[status]} className="whitespace-nowrap">
        {STATUS_LABELS[status]}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Quản lý người dùng</h1>
          <p className="text-surface-500">Danh sách tài khoản nhân viên</p>
        </div>
        <Button onClick={() => setIsCreateModalOpen(true)}>
          <PlusIcon className="h-4 w-4 mr-2" />
          Thêm người dùng
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <CardTitle className="shrink-0">Danh sách người dùng</CardTitle>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative w-full sm:w-72 shrink-0">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-surface-400" />
              <Input
                placeholder="Tìm kiếm tên đăng nhập, họ tên..."
                className="pl-9 pr-9 h-10 bg-white"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  onClick={handleSearchClear}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-surface-400 hover:text-surface-600 transition-colors"
                  aria-label="Xóa tìm kiếm"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Role Filter Dropdown */}
            <Select value={roleFilter} onValueChange={handleRoleFilterChange}>
              <SelectTrigger
                className={cn(
                  'h-10 w-auto min-w-[160px] shrink-0 whitespace-nowrap',
                  roleFilter !== 'ALL' && 'border-primary-300 bg-primary-50 text-primary-600'
                )}
              >
                <SelectValue placeholder="Tất cả vai trò" />
                <FilterIcon
                  className={cn(
                    'h-3.5 w-3.5 ml-2 shrink-0',
                    roleFilter !== 'ALL' ? 'text-primary-600' : 'text-surface-400'
                  )}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả vai trò</SelectItem>
                {ALL_ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Status Filter Dropdown */}
            <Select value={statusFilter} onValueChange={handleStatusFilterChange}>
              <SelectTrigger
                className={cn(
                  'h-10 w-auto min-w-[165px] shrink-0 whitespace-nowrap',
                  statusFilter !== 'ALL' && 'border-primary-300 bg-primary-50 text-primary-600'
                )}
              >
                <SelectValue placeholder="Tất cả trạng thái" />
                <FilterIcon
                  className={cn(
                    'h-3.5 w-3.5 ml-2 shrink-0',
                    statusFilter !== 'ALL' ? 'text-primary-600' : 'text-surface-400'
                  )}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                {ALL_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    <Badge variant={STATUS_VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Reset & Refresh Icon Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                handleResetAll();
                refetch();
              }}
              disabled={isFetching}
              title={hasActiveFilters ? 'Đặt lại bộ lọc & làm mới' : 'Làm mới dữ liệu'}
              aria-label={hasActiveFilters ? 'Đặt lại bộ lọc & làm mới' : 'Làm mới dữ liệu'}
              className={cn(
                'h-10 w-10 p-0 shrink-0 flex items-center justify-center rounded-lg transition-colors',
                hasActiveFilters
                  ? 'border-primary-300 bg-primary-50 text-primary-600 hover:bg-primary-100'
                  : 'text-surface-600 hover:bg-surface-100 border-gray-200 bg-white'
              )}
            >
              <RotateCcwIcon className={cn('h-4 w-4', isFetching && 'animate-spin')} />
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
            </div>
          ) : error ? (
            <div className="text-center py-8 text-danger-600">
              Lỗi tải dữ liệu: {error.message}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">ID</TableHead>
                      <TableHead>Tên đăng nhập</TableHead>
                      <TableHead>Họ tên</TableHead>
                      <TableHead className="min-w-[160px] whitespace-nowrap">Vai trò</TableHead>
                      <TableHead className="w-36 text-center whitespace-nowrap">Trạng thái</TableHead>
                      <TableHead className="w-40 whitespace-nowrap">Ngày tạo</TableHead>
                      <TableHead className="text-right w-24 whitespace-nowrap">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-surface-500 py-8">
                          {hasActiveFilters ? 'Không tìm thấy người dùng phù hợp' : 'Không có người dùng nào'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredUsers.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell className="font-mono text-surface-500">{user.id}</TableCell>
                          <TableCell className="font-medium">{user.username}</TableCell>
                          <TableCell>{user.fullName}</TableCell>
                          <TableCell>
                            <div className="flex flex-nowrap items-center gap-1.5">
                              {getRoleBadges(user.roles)}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">{getStatusBadge(user.status)}</TableCell>
                          <TableCell className="text-surface-500 whitespace-nowrap">
                            {formatDate(user.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Thao tác">
                                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                                  </svg>
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem
                                  onClick={() => setRoleAssignmentUser(user)}
                                  className="flex items-center gap-2"
                                >
                                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                                  </svg>
                                  Phân quyền
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setResetPasswordUser(user)}
                                  className="flex items-center gap-2"
                                >
                                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                                  </svg>
                                  Đặt lại mật khẩu
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => setToggleStatusUser(user)}
                                  className="flex items-center gap-2 text-danger-600"
                                >
                                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                  </svg>
                                  {user.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {data && data.totalPages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 pt-4 border-t border-border-color">
                  <div className="text-sm text-surface-500">
                    Trang {data.page} / {data.totalPages} — Tổng {data.total} người dùng
                    {hasActiveFilters && (
                      <span className="ml-2 text-xs text-primary-600 font-medium">(đã lọc)</span>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <Select value={String(size)} onValueChange={(v) => { setSize(Number(v)); setPage(1); }}>
                      <SelectTrigger className="w-[130px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10 / trang</SelectItem>
                        <SelectItem value="20">20 / trang</SelectItem>
                        <SelectItem value="50">50 / trang</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={data.page === 1}
                        aria-label="Trang trước"
                      >
                        <ChevronLeftIcon className="h-4 w-4" />
                      </Button>
                      <span className="px-3 text-sm text-surface-600">
                        {data.page} / {data.totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                        disabled={data.page === data.totalPages}
                        aria-label="Trang sau"
                      >
                        <ChevronRightIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Modals */}
      <UserFormModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => {
          setIsCreateModalOpen(false);
          refetch();
        }}
      />
      <RoleAssignmentModal
        user={roleAssignmentUser}
        isOpen={!!roleAssignmentUser}
        onClose={() => setRoleAssignmentUser(null)}
        onSuccess={() => refetch()}
      />
      <ResetPasswordModal
        user={resetPasswordUser}
        isOpen={!!resetPasswordUser}
        onClose={() => setResetPasswordUser(null)}
        onSuccess={() => refetch()}
      />
      <ToggleUserStatusDialog
        user={toggleStatusUser}
        isOpen={!!toggleStatusUser}
        onClose={() => setToggleStatusUser(null)}
        onSuccess={() => refetch()}
      />
    </div>
  );
};