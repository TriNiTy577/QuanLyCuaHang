import { ChevronRightIcon, PauseIcon, PrinterIcon, TagIcon, SearchIcon, ShoppingBasketIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useCategories } from '@/api/categories';

export interface ProductGroup { id?: number; name: string }
export interface SoldProduct { id: number; name: string; units: number }
interface Props {
  enabled: boolean;
  busy: boolean;
  empty: boolean;
  canPark: boolean;
  onDiscount: () => void;
  canPrint: boolean;
  mobileOpen: boolean;
  group: ProductGroup | null;
  sold: SoldProduct[];
  onGroup: (group: ProductGroup) => void;
  onAdd: (id: number) => void;
  onSearch: () => void;
  onCancel: () => void;
  onPark: () => void;
  onDrafts: () => void;
}

export function TillTools(props: Props) {
  const categories = useCategories({ enabled: props.enabled });
  const locked = !props.enabled || props.busy;
  const groups: ProductGroup[] = [
    { name: 'Tất cả sản phẩm' },
    ...(categories.data ?? []).map(({ id, name }) => ({ id, name })),
  ];

  return (
    <aside id="till-tools" aria-label="Thao tác bán hàng" className={(props.mobileOpen ? 'grid' : 'hidden') + ' min-w-0 content-start gap-3 lg:grid'}>
      <Card className="p-3">
        <h2 className="mb-3 text-sm font-semibold">Thao tác nhanh</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Button variant="outline" className="px-1 text-xs" disabled={locked} onClick={props.onSearch}>
            <SearchIcon size={15} /> Tìm hàng <kbd>F2</kbd>
          </Button>
          <Button variant="outline" className="px-1 text-xs" disabled={locked || !props.canPark} onClick={props.onPark}>
            <PauseIcon size={15} /> Treo giỏ
          </Button>
          <Button variant="outline" className="px-1 text-xs" disabled={locked || !props.empty} onClick={props.onDrafts}
            title={props.empty ? 'Xem giỏ chưa thanh toán' : 'Treo giỏ hiện tại trước khi mở giỏ khác'}>
            <ShoppingBasketIcon size={15} /> Giỏ treo
          </Button>
          <Button variant="outline" className="px-1 text-xs text-danger-700" onClick={props.onCancel} disabled={locked || props.empty}>
            <XIcon size={15} /> Hủy đơn <kbd>Esc</kbd>
          </Button>
          <Button variant="outline" className="px-1 text-xs" size="sm" disabled={locked || !props.canPark} onClick={props.onDiscount}>
            <TagIcon size={15} /> Giảm giá
          </Button>
          <Button variant="ghost" className="px-1 text-xs" size="sm" disabled={!props.canPrint} onClick={() => window.print()}>
            <PrinterIcon size={15} /> In lại hóa đơn
          </Button>
        </div>
      </Card>

      {!!props.sold.length && <Card className="p-3">
        <h2 className="mb-2 text-sm font-semibold">Bán nhiều trong phiên này</h2>
        {props.sold.map(item => <button key={item.id} disabled={locked} onClick={() => props.onAdd(item.id)}
          className="flex w-full items-center justify-between gap-2 border-t border-surface-100 py-2 text-left text-sm hover:text-primary-700">
          <span className="truncate">{item.name}</span>
          <span className="whitespace-nowrap text-xs text-surface-500">{item.units} đã bán</span>
        </button>)}
      </Card>}

      <Card className="till-categories px-3">
        <h2 className="py-3 text-sm font-semibold">Danh mục</h2>
        {categories.isError && <button className="mb-2 text-sm text-primary-700" onClick={() => void categories.refetch()}>Tải lại danh mục</button>}
        <div className="max-h-80 overflow-y-auto">
          {groups.map(group => {
            const selected = !!props.group && props.group.id === group.id;
            return (
              <button key={group.id ?? 'all'} type="button" disabled={locked} aria-pressed={selected}
                onClick={() => props.onGroup(group)}
                className="flex min-h-10 w-full items-center justify-between gap-2 border-t border-surface-100 px-2 py-2 text-left text-sm text-surface-700 hover:bg-surface-50 aria-pressed:bg-primary-50 aria-pressed:font-medium aria-pressed:text-primary-700 disabled:opacity-60">
                {group.name}<ChevronRightIcon size={14} className="shrink-0" />
              </button>
            );
          })}
        </div>
      </Card>
    </aside>
  );
}
