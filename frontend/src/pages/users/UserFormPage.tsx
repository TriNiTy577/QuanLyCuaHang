import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { ArrowLeftIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useParams } from 'react-router';

export const UserFormPage = () => {
  const { id } = useParams();
  const isEdit = !!id;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/users">
          <Button variant="ghost" size="icon">
            <ArrowLeftIcon className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-surface-900">
            {isEdit ? 'Chỉnh sửa người dùng' : 'Thêm người dùng mới'}
          </h1>
          <p className="text-surface-500">
            {isEdit ? 'Cập nhật thông tin tài khoản' : 'Tạo tài khoản nhân viên mới'}
          </p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Thông tin tài khoản</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4 max-w-md">
            <div className="space-y-2">
              <Label htmlFor="username">Tên đăng nhập</Label>
              <Input id="username" placeholder="Nhập tên đăng nhập" disabled={isEdit} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fullName">Họ tên</Label>
              <Input id="fullName" placeholder="Nhập họ tên" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <Input id="password" type="password" placeholder={isEdit ? 'Để trống nếu không đổi' : 'Nhập mật khẩu'} />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Vai trò</legend>
              <div className="flex flex-wrap gap-4">
                {(['OWNER', 'CASHIER', 'WAREHOUSE'] as const).map((role) => (
                  <label key={role} className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" className="rounded border-border-color text-primary-600 focus:ring-primary-500" />
                    <span className="text-sm">{role}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex justify-end gap-2 pt-4">
              <Link to="/users">
                <Button variant="outline">Hủy</Button>
              </Link>
              <Button type="submit">{isEdit ? 'Cập nhật' : 'Tạo mới'}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};