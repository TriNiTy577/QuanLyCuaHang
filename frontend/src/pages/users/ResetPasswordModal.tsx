import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { useResetPassword } from '@/api/users';
import type { User } from '@/types/api';
import { useToast } from '@/hooks/useToast';

interface ResetPasswordModalProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ResetPasswordModal = ({ user, isOpen, onClose, onSuccess }: ResetPasswordModalProps) => {
  const { toast } = useToast();
  const mutation = useResetPassword({
    onSuccess: (data) => {
      toast({ title: 'Thành công', description: `Mật khẩu mới: ${data.temp_password}`, variant: 'success' });
      onSuccess();
      onClose();
    },
    onError: async (err) => {
      const { getUserErrorMessage } = await import('@/api/users');
      const message = await getUserErrorMessage(err);
      toast({ title: 'Lỗi', description: message, variant: 'error' });
    },
  });

  const handleReset = async () => {
    if (user) {
      await mutation.mutateAsync(user.id);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đặt lại mật khẩu</DialogTitle>
          <DialogDescription>
            Bạn có chắc chắn muốn đặt lại mật khẩu cho người dùng <strong>{user?.username}</strong>? Hệ thống sẽ tạo một mật khẩu tạm thời.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Hủy</Button>
          <Button variant="danger" onClick={handleReset} disabled={mutation.isPending}>
            {mutation.isPending ? 'Đang xử lý...' : 'Xác nhận'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
