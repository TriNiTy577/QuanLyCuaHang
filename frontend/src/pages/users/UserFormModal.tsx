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

const userSchema = z.object({
  username: z.string().min(3, 'Tên đăng nhập ít nhất 3 ký tự').max(50, 'Tên đăng nhập tối đa 50 ký tự'),
  password: z.string().min(6, 'Mật khẩu ít nhất 6 ký tự').optional().or(z.literal('')),
  fullName: z.string().min(2, 'Họ tên ít nhất 2 ký tự').max(100, 'Họ tên tối đa 100 ký tự'),
  roles: z.array(z.enum(['OWNER', 'CASHIER', 'WAREHOUSE'])).min(1, 'Phải chọn ít nhất một vai trò'),
});

type UserFormValues = z.infer<typeof userSchema>;

interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User;
  onSuccess: () => void;
}

export const UserFormModal = ({ isOpen, onClose, user, onSuccess }: UserFormModalProps) => {
  const { toast } = useToast();
  const isEdit = !!user;

  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    defaultValues: user ? {
      username: user.username,
      fullName: user.fullName,
      roles: user.roles,
      password: '',
    } : {
      username: '',
      fullName: '',
      roles: [],
      password: '',
    },
  });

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
      // Only add password to payload if it was provided (not supported by current PATCH /users/{id} API according to CLAUDE.md,
      // but included for completeness if API expanded. Actually CLAUDE.md says PATCH {full_name?, roles?, status?}.
      // Password reset is a separate endpoint.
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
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
                placeholder="ví dụ: nv01"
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
              <Input
                id="password"
                type="password"
                {...register('password')}
                error={!!errors.password}
                placeholder="Nhập mật khẩu"
              />
              {errors.password && <p className="text-xs text-danger-600">{errors.password.message}</p>}
            </div>
          )}

          <div className="space-y-2">
            <Label>Vai trò</Label>
            <div className="grid grid-cols-3 gap-2">
              {(['OWNER', 'CASHIER', 'WAREHOUSE'] as Role[]).map((role) => (
                <div key={role} className="flex items-center space-x-2">
                  <Checkbox
                    id={role}
                    checked={watch('roles').includes(role)}
                    onCheckedChange={(checked) => {
                      const currentRoles = watch('roles');
                      const newRoles = checked
                        ? [...currentRoles, role]
                        : currentRoles.filter(r => r !== role);
                      setValue('roles', newRoles);
                    }}
                  />
                  <Label htmlFor={role} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    {role === 'OWNER' ? 'Chủ cửa hàng' : role === 'CASHIER' ? 'Thu ngân' : 'Kho'}
                  </Label>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={onClose}>Hủy</Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEdit ? 'Lưu thay đổi' : 'Tạo người dùng'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
