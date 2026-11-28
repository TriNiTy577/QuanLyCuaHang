import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Checkbox } from '@/components/ui/Checkbox';
import { useCreateUser, useUpdateUser, type CreateUserPayload, type UpdateUserPayload } from '@/api/users';
import type { User, Role } from '@/types/api';
import { useToast } from '@/hooks/useToast';
import { EyeIcon, EyeOffIcon, ShieldIcon, CreditCardIcon, PackageIcon } from 'lucide-react';

const userSchema = z.object({
  username: z.string().min(3, 'Tên đăng nhập ít nhất 3 ký tự').max(50, 'Tên đăng nhập tối đa 50 ký tự'),
  password: z.string().min(6, 'Mật khẩu ít nhất 6 ký tự').optional().or(z.literal('')),
  fullName: z.string().min(2, 'Họ tên ít nhất 2 ký tự').max(100, 'Họ tên tối đa 100 ký tự'),
  roles: z.array(z.enum(['OWNER', 'CASHIER', 'WAREHOUSE'])).min(1, 'Phải chọn ít nhất một vai trò'),
});

type UserFormValues = z.infer<typeof userSchema>;

const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Chủ cửa hàng',
  CASHIER: 'Thu ngân',
  WAREHOUSE: 'Kho',
};

const ROLE_BADGES: Record<Role, string> = {
  OWNER: 'Toàn quyền',
  CASHIER: 'Bán hàng & Ca',
  WAREHOUSE: 'Nhập & Tồn kho',
};

const ROLE_ICONS: Record<Role, React.ComponentType<{ className?: string }>> = {
  OWNER: ShieldIcon,
  CASHIER: CreditCardIcon,
  WAREHOUSE: PackageIcon,
};

interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User;
  onSuccess: () => void;
}

export const UserFormModal = ({ isOpen, onClose, user, onSuccess }: UserFormModalProps) => {
  const { toast } = useToast();
  const isEdit = !!user;
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      username: '',
      fullName: '',
      roles: [] as Role[],
      password: '',
    },
  });

  // Sync form with user data when modal opens or user prop changes
  useEffect(() => {
    if (isOpen) {
      if (user) {
        reset({
          username: user.username,
          fullName: user.fullName,
          roles: user.roles,
          password: '',
        });
      } else {
        reset({
          username: '',
          fullName: '',
          roles: [] as Role[],
          password: '',
        });
      }
      setShowPassword(false);
    }
  }, [isOpen, user, reset]);

  const createUserMutation = useCreateUser({
    onSuccess: () => {
      toast({ title: 'Thành công', description: 'Tạo người dùng thành công', variant: 'success' });
      onSuccess();
      onClose();
    },
    onError: (err) => {
      toast({ title: 'Lỗi', description: err.message, variant: 'error' });
    },
  });

  const updateUserMutation = useUpdateUser({
    onSuccess: () => {
      toast({ title: 'Thành công', description: 'Cập nhật người dùng thành công', variant: 'success' });
      onSuccess();
      onClose();
    },
    onError: (err) => {
      toast({ title: 'Lỗi', description: err.message, variant: 'error' });
    },
  });

  const onSubmit = async (values: UserFormValues) => {
    if (isEdit && user) {
      const payload: UpdateUserPayload = {
        full_name: values.fullName,
        roles: values.roles,
      };
      await updateUserMutation.mutateAsync({ id: user.id, payload });
    } else {
      const payload: CreateUserPayload = {
        username: values.username,
        password: values.password ?? '',
        full_name: values.fullName,
        roles: values.roles,
      };
      await createUserMutation.mutateAsync(payload);
    }
  };

  const watchedRoles = watch('roles');

  const toggleRole = (role: Role) => {
    const currentRoles = watchedRoles;
    const newRoles = currentRoles.includes(role)
      ? currentRoles.filter((r) => r !== role)
      : [...currentRoles, role];
    setValue('roles', newRoles, { shouldValidate: true });
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Chỉnh sửa người dùng' : 'Thêm người dùng mới'}</DialogTitle>
          <DialogDescription>
            Nhập thông tin chi tiết cho tài khoản người dùng.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="username">Tên đăng nhập</Label>
              <Input
                id="username"
                {...register('username')}
                disabled={isEdit}
                error={!!errors.username}
                placeholder="VD: nv01"
              />
              {errors.username && <p className="text-xs text-danger-600">{errors.username.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="fullName">Họ và tên</Label>
              <Input
                id="fullName"
                {...register('fullName')}
                error={!!errors.fullName}
                placeholder="Nguyễn Văn A"
              />
              {errors.fullName && <p className="text-xs text-danger-600">{errors.fullName.message}</p>}
            </div>
          </div>

          {!isEdit && (
            <div className="space-y-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  error={!!errors.password}
                  placeholder="Nhập mật khẩu"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-surface-400 hover:text-surface-600 transition-colors"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-danger-600">{errors.password.message}</p>}
            </div>
          )}

          <div className="space-y-2">
            <Label>Vai trò</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="group" aria-label="Chọn vai trò">
              {(['OWNER', 'CASHIER', 'WAREHOUSE'] as Role[]).map((role) => {
                const isChecked = watchedRoles.includes(role);
                const RoleIcon = ROLE_ICONS[role];

                return (
                  <label
                    key={role}
                    className={`
                      flex flex-col gap-2 p-3.5 rounded-xl border cursor-pointer transition-all duration-150
                      ${isChecked
                        ? 'border-primary-600 bg-primary-50/50'
                        : 'border-gray-200 bg-white hover:bg-gray-50'}
                    `}
                  >
                    <div className="flex items-center justify-between">
                      <RoleIcon className="h-4 w-4 text-primary-600" aria-hidden="true" />
                      <Checkbox
                        id={role}
                        checked={isChecked}
                        onCheckedChange={() => toggleRole(role)}
                        className="flex-shrink-0"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 whitespace-nowrap truncate">
                        {ROLE_LABELS[role]}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5 truncate">
                        {ROLE_BADGES[role]}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
            {errors.roles && (
              <p className="text-xs text-danger-600" role="alert">{errors.roles[0]?.message}</p>
            )}
          </div>

          <DialogFooter className="border-t border-gray-100 pt-4 mt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Đang lưu...'
                : isEdit
                ? 'Lưu thay đổi'
                : 'Tạo người dùng'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};