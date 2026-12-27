import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { useUpdateUserRoles, useUsers } from '@/api/users';
import type { User, Role } from '@/types/api';
import { useToast } from '@/hooks/useToast';
import { AlertCircleIcon, AlertTriangleIcon, ShieldIcon, CreditCardIcon, PackageIcon } from 'lucide-react';

interface RoleAssignmentModalProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const ALL_ROLES: Role[] = ['OWNER', 'CASHIER', 'WAREHOUSE'];

const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Chủ cửa hàng',
  CASHIER: 'Thu ngân',
  WAREHOUSE: 'Kho',
};

const ROLE_BADGES: Record<Role, string> = {
  OWNER: 'OWNER',
  CASHIER: 'CASHIER',
  WAREHOUSE: 'WAREHOUSE',
};

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  OWNER: 'Toàn quyền quản lý: người dùng, danh mục, nhập kho, tồn kho, ca làm việc, báo cáo, phân quyền',
  CASHIER: 'Bán hàng POS, mở/đóng ca, xem tồn kho, xem danh mục sản phẩm',
  WAREHOUSE: 'Nhập kho, xác nhận phiếu nhập, xem tồn kho chi tiết lô hàng, xem danh mục sản phẩm',
};

const ROLE_ICONS: Record<Role, React.ComponentType<{ className?: string }>> = {
  OWNER: ShieldIcon,
  CASHIER: CreditCardIcon,
  WAREHOUSE: PackageIcon,
};

export const RoleAssignmentModal = ({ user, isOpen, onClose, onSuccess }: RoleAssignmentModalProps) => {
  const { toast } = useToast();
  const [selectedRoles, setSelectedRoles] = useState<Role[]>([]);
  const [error, setError] = useState<string>('');
  const [isLastActiveOwner, setIsLastActiveOwner] = useState(false);

  // Fetch all users to check if this is the last active owner
  const { data: usersData } = useUsers({ size: 1000 }, { enabled: isOpen && !!user });

  // Check if current user is the last active OWNER
  useEffect(() => {
    if (usersData?.data && user?.roles.includes('OWNER')) {
      const activeOwners = usersData.data.filter(
        (u) => u.roles.includes('OWNER') && u.status === 'ACTIVE'
      );
      setIsLastActiveOwner(activeOwners.length === 1 && activeOwners[0].id === user.id);
    } else {
      setIsLastActiveOwner(false);
    }
  }, [usersData, user]);

  // Sync selectedRoles when modal opens or user changes
  useEffect(() => {
    if (isOpen && user) {
      setSelectedRoles(user.roles ?? []);
      setError('');
    }
  }, [isOpen, user]);

  const mutation = useUpdateUserRoles({
    onSuccess: () => {
      toast({ title: 'Thành công', description: 'Đã cập nhật vai trò', variant: 'success' });
      onSuccess();
      onClose();
    },
    onError: async (err) => {
      const { getUserErrorMessage } = await import('@/api/users');
      const message = await getUserErrorMessage(err);
      toast({ title: 'Lỗi', description: message, variant: 'error' });
    },
  });

  const toggleRole = (role: Role) => {
    // Prevent unchecking OWNER if this is the last active owner
    if (role === 'OWNER' && isLastActiveOwner && selectedRoles.includes('OWNER')) {
      setError('Không thể gỡ quyền Chủ cửa hàng: đây là chủ cửa hàng duy nhất đang hoạt động');
      return;
    }
    setError('');
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (selectedRoles.length === 0) {
      setError('Phải chọn ít nhất 1 vai trò');
      return;
    }

    await mutation.mutateAsync({ id: user.id, roles: selectedRoles });
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Phân quyền người dùng: {user?.username}</DialogTitle>
          <DialogDescription>Chọn các vai trò cho tài khoản này.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          {/* Warning banner for last active owner */}
          {isLastActiveOwner && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-warning-50 border border-warning-200">
              <AlertTriangleIcon className="h-5 w-5 flex-shrink-0 text-warning-600 mt-0.5" />
              <div className="text-sm text-warning-700">
                <span className="font-medium">Cảnh báo: </span>
                Đây là <strong>Chủ cửa hàng hoạt động duy nhất</strong> trong hệ thống.
                Cửa hàng cần có ít nhất một tài khoản chủ cửa hàng đang hoạt động.
              </div>
            </div>
          )}

          {/* Role Cards */}
          <div className="space-y-3" role="group" aria-label="Danh sách vai trò">
            {ALL_ROLES.map((role) => {
              const isChecked = selectedRoles.includes(role);
              const isOwnerDisabled = role === 'OWNER' && isLastActiveOwner && isChecked;
              const RoleIcon = ROLE_ICONS[role];

              return (
                <label
                  key={role}
                  className={`
                    flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all duration-150
                    ${isChecked
                      ? 'border-primary-600 bg-primary-50/50'
                      : 'border-gray-200 bg-white hover:bg-gray-50'}
                    ${isOwnerDisabled ? 'opacity-60 cursor-not-allowed bg-gray-50' : ''}
                  `}
                >
                  <Checkbox
                    id={role}
                    checked={isChecked}
                    onCheckedChange={() => toggleRole(role)}
                    disabled={isOwnerDisabled}
                    className="mt-0.5 flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <RoleIcon className="h-4 w-4 flex-shrink-0 text-primary-600" aria-hidden="true" />
                      <span className="font-semibold text-gray-900">{ROLE_LABELS[role]}</span>
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-primary-100 text-primary-700">
                        {ROLE_BADGES[role]}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5 ml-6">{ROLE_DESCRIPTIONS[role]}</p>
                  </div>
                </label>
              );
            })}
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-danger-600 bg-danger-50 rounded-lg p-3" role="alert">
              <AlertCircleIcon className="h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending || selectedRoles.length === 0}>
              {mutation.isPending ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};