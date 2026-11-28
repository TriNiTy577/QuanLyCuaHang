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
import { Checkbox } from '@/components/ui/Checkbox';
import { Label } from '@/components/ui/Label';
import { useUpdateUserRoles } from '@/api/users';
import type { User, Role } from '@/types/api';
import { useToast } from '@/hooks/useToast';

const schema = z.object({
  roles: z.array(z.enum(['OWNER', 'CASHIER', 'WAREHOUSE'])).min(1, 'Chọn ít nhất 1 vai trò'),
});

interface RoleAssignmentModalProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const RoleAssignmentModal = ({ user, isOpen, onClose, onSuccess }: RoleAssignmentModalProps) => {
  const { toast } = useToast();
  const { handleSubmit, setValue, watch, formState: { isSubmitting } } = useForm<{ roles: Role[] }>({
    resolver: zodResolver(schema),
    defaultValues: { roles: user?.roles || [] },
  });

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

  const onSubmit = async (values: { roles: Role[] }) => {
    if (user) {
      await mutation.mutateAsync({ id: user.id, roles: values.roles });
    }
  };

  const roles = watch('roles');

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Phân quyền người dùng: {user?.username}</DialogTitle>
          <DialogDescription>Chọn các vai trò cho tài khoản này.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-4">
          <div className="space-y-3">
            {(['OWNER', 'CASHIER', 'WAREHOUSE'] as Role[]).map((role) => (
              <div key={role} className="flex items-center space-x-2">
                <Checkbox
                  id={role}
                  checked={roles.includes(role)}
                  onCheckedChange={(checked) => {
                    const newRoles = checked
                      ? [...roles, role]
                      : roles.filter((r) => r !== role);
                    setValue('roles', newRoles);
                  }}
                />
                <Label htmlFor={role} className="text-sm font-medium">
                  {role === 'OWNER' ? 'Chủ cửa hàng' : role === 'CASHIER' ? 'Thu ngân' : 'Kho'}
                </Label>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose}>Hủy</Button>
            <Button type="submit" disabled={isSubmitting}>Lưu</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
