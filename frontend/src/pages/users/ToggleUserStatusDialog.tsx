import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { useUpdateUser } from '@/api/users';
import type { User } from '@/types/api';
import { useToast } from '@/hooks/useToast';

interface ToggleUserStatusDialogProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ToggleUserStatusDialog = ({ user, isOpen, onClose, onSuccess }: ToggleUserStatusDialogProps) => {
  const { toast } = useToast();
  const mutation = useUpdateUser({
    onSuccess: () => {
      toast({ title: 'Thành công', description: `Tài khoản đã ${user?.status === 'ACTIVE' ? 'khóa' : 'mở khóa'}`, variant: 'success' });
      onSuccess();
      onClose();
    },
    onError: async (err) => {
      const { getUserErrorMessage } = await import('@/api/users');
      const message = await getUserErrorMessage(err);
      toast({ title: 'Lỗi', description: message, variant: 'error' });
    },
  });

  const handleToggle = async () => {
    if (user) {
      // Prevent last owner from being locked (preserve at least one owner)
      // Check if current user is trying to lock the last owner - need to compare with current session user
      const newStatus = user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
      // Temporarily allow status update, the backend will handle last owner validation
      await mutation.mutateAsync({ id: user.id, payload: { status: newStatus } });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xác nhận thay đổi trạng thái</DialogTitle>
          <DialogDescription>
            Bạn có chắc chắn muốn {user?.status === 'ACTIVE' ? 'khóa' : 'mở khóa'} tài khoản <strong>{user?.username}</strong>?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Hủy</Button>
          <Button variant={user?.status === 'ACTIVE' ? 'danger' : 'success'} onClick={handleToggle} disabled={mutation.isPending}>
            {mutation.isPending ? 'Đang xử lý...' : user?.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};