import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient, { getBasePath } from '@/api/client';

// ============================================================================
// TYPES (matching PHP /api/v1 Sprint 3–5 responses)
// ============================================================================

export interface QrPaymentInitResponse {
  payment_id: number;
  order_id: number;
  ref_code: string;
  amount: number;
  qr_content: string;
  expires_at: string;
  status: string;
  order_status: string;
}

export interface PendingReviewOrder {
  order_id: number;
  ref_code: string;
  shift_id: number;
  status: 'PENDING_REVIEW' | 'AWAITING_QR';
  total_amount: number;
  received_amount: number | null;
  webhook_bank_txn_id: string | null;
  payment_id: number | null;
  cashier_name: string;
  created_at: string;
  expires_at: string | null;
}

export interface UnmatchedWebhookEvent {
  event_id: number;
  bank_txn_id: string;
  qr_payment_id: number | null;
  order_ref_received: string | null;
  amount: number;
  received_at: string;
  match_status: 'LATE' | 'UNMATCHED' | 'AMOUNT_MISMATCH';
  resolved_by: number | null;
  resolved_by_name: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
}

export interface QrExceptionsResponse {
  pending_review_orders: PendingReviewOrder[];
  unmatched_events: UnmatchedWebhookEvent[];
  unresolved_count: number;
}

export interface StockAdjustmentItem {
  adjustment_id: number;
  batch_id: number;
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  expiry_date: string | null;
  batch_qty_on_hand: number;
  qty_diff: number;
  reason_type: 'STOCKTAKE' | 'EXPIRED' | 'DAMAGED';
  reason_note: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  proposed_by: number;
  proposed_by_name: string;
  proposed_at: string;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_note: string | null;
}

export interface LabelReprintItem {
  price_change_id: number;
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  old_price: number;
  new_price: number;
  changed_by: number;
  changed_by_name: string;
  changed_at: string;
  label_status: 'PENDING' | 'EXPORTED' | 'CONFIRMED';
  exported_at: string | null;
  confirmed_by: number | null;
  confirmed_by_name: string | null;
  confirmed_at: string | null;
}

export interface LowStockAlert {
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  category_name: string;
  available_qty: number;
  min_stock_threshold: number;
  shortage: number;
}

export interface NearExpiryAlert {
  batch_id: number;
  sku_id: number;
  sku_name: string;
  barcode: string | null;
  internal_code: string;
  unit: string;
  category_name: string;
  expiry_date: string;
  qty_on_hand: number;
  days_left: number;
  near_expiry_days: number;
  severity: 'EXPIRED' | 'NEAR_EXPIRY';
}

export interface AlertsResponse {
  low_stock: LowStockAlert[];
  near_expiry: NearExpiryAlert[];
  low_stock_count: number;
  near_expiry_count: number;
  total_alerts: number;
}

export interface DashboardSummary {
  today_revenue: number;
  today_cash_revenue: number;
  today_qr_revenue: number;
  today_orders_count: number;
  pending_shifts_count: number;
  pending_adjustments_count: number;
  pending_labels_count: number;
  qr_exceptions_count: number;
  low_stock_count: number;
  near_expiry_count: number;
  total_alerts_count: number;
  active_skus_count: number;
}

export interface StockMovementRow {
  movement_id: number;
  batch_id: number;
  expiry_date: string | null;
  movement_type: 'RECEIPT' | 'SALE' | 'ADJUST';
  qty_change: number;
  balance_after: number;
  document_ref: string;
  note: string | null;
  actor_name: string;
  created_at: string;
}

export interface StockMovementsResponse {
  sku: { sku_id: number; sku_name: string; barcode: string | null; internal_code: string; unit: string };
  current_total_on_hand: number;
  available_qty: number;
  sum_of_movements: number;
  items: StockMovementRow[];
  total: number;
}

export interface RevenueReportResponse {
  from: string;
  to: string;
  group: 'day' | 'shift';
  summary: { order_count: number; cash_total: number; qr_total: number; grand_total: number };
  items: Array<{
    period: string;
    order_count: number;
    cash_total: number;
    qr_total: number;
    grand_total: number;
  }>;
}

export interface QrReconciliationReportResponse {
  from: string;
  to: string;
  summary: {
    matched_auto_count: number;
    matched_auto_amount: number;
    manual_count: number;
    manual_amount: number;
    pending_review_count: number;
    pending_review_amount: number;
    unmatched_late_count: number;
    unmatched_late_amount: number;
  };
  items: Array<{
    payment_id: number;
    order_id: number;
    ref_code: string;
    amount: number;
    payment_status: string;
    order_status: string;
    confirm_method: string | null;
    bank_txn_id: string | null;
    created_at: string;
    paid_at: string | null;
  }>;
}

export interface InventoryLossReportResponse {
  from: string;
  to: string;
  summary: {
    total_active_skus: number;
    total_valid_qty: number;
    total_expired_qty: number;
    total_loss_qty: number;
    loss_stocktake: number;
    loss_expired: number;
    loss_damaged: number;
  };
  items: Array<{
    adjustment_id: number;
    sku_id: number;
    sku_name: string;
    internal_code: string;
    unit: string;
    expiry_date: string | null;
    reason_type: 'STOCKTAKE' | 'EXPIRED' | 'DAMAGED';
    loss_qty: number;
    reason_note: string;
    approved_by_name: string | null;
    decided_at: string | null;
  }>;
}

export interface AuditLogRow {
  log_id: number;
  user_id: number | null;
  username: string | null;
  full_name: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
}

// ============================================================================
// HOOKS — SPRINT 3 (QR & EXCEPTIONS)
// ============================================================================

export function useCreateQrPayment() {
  return useMutation({
    mutationFn: async ({ orderId, expected }: { orderId: number; expected: number }) => {
      const { data } = await apiClient.post<QrPaymentInitResponse>(`/orders/${orderId}/payments/qr`, { expected_total: expected });
      return data;
    },
  });
}

export function useCancelQrPayment() {
  return useMutation({
    mutationFn: async (paymentId: number) => {
      const { data } = await apiClient.post(`/payments/${paymentId}/cancel`, {});
      return data;
    },
  });
}

export function useQrExceptions(enabled = true) {
  return useQuery({
    queryKey: ['qr-exceptions'],
    queryFn: async () => {
      const { data } = await apiClient.get<QrExceptionsResponse>('/qr-exceptions');
      return data;
    },
    enabled,
    refetchInterval: 15000,
  });
}

export function useManualConfirmQr() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ paymentId, bank_txn_id, note }: { paymentId: number; bank_txn_id: string; note?: string }) => {
      const { data } = await apiClient.post(`/payments/${paymentId}/manual-confirm`, { bank_txn_id, note });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['qr-exceptions'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
}

export function useResolveWebhookEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ eventId, note }: { eventId: number; note: string }) => {
      const { data } = await apiClient.post(`/webhook-events/${eventId}/resolve`, { note });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['qr-exceptions'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useCancelPendingOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ orderId, reason }: { orderId: number; reason: string }) => {
      const { data } = await apiClient.post(`/orders/${orderId}/cancel`, { reason });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['qr-exceptions'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
    },
  });
}

// ============================================================================
// HOOKS — SPRINT 4 (ADJUSTMENTS, PRICE CHANGES, LABELS, ALERTS, DASHBOARD)
// ============================================================================

export function useStockAdjustments(status = '') {
  return useQuery({
    queryKey: ['stock-adjustments', status],
    queryFn: async () => {
      const { data } = await apiClient.get<{ items: StockAdjustmentItem[]; total: number }>(
        `/stock-adjustments${status ? `?status=${status}` : ''}`
      );
      return data;
    },
  });
}

export function useProposeStockAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { batch_id: number; qty_diff: number; reason_type: string; reason_note: string }) => {
      const { data } = await apiClient.post<StockAdjustmentItem>('/stock-adjustments', payload);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stock-adjustments'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useApproveStockAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, decision_note }: { id: number; decision_note?: string }) => {
      const { data } = await apiClient.post<StockAdjustmentItem>(`/stock-adjustments/${id}/approve`, { decision_note });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stock-adjustments'] });
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useRejectStockAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, decision_note }: { id: number; decision_note: string }) => {
      const { data } = await apiClient.post<StockAdjustmentItem>(`/stock-adjustments/${id}/reject`, { decision_note });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stock-adjustments'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useChangePrice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ skuId, new_price, reason }: { skuId: number; new_price: number; reason?: string }) => {
      const { data } = await apiClient.post<LabelReprintItem>(`/skus/${skuId}/price-changes`, { new_price, reason });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['skus'] });
      qc.invalidateQueries({ queryKey: ['label-reprints'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useLabelReprints(status = '') {
  return useQuery({
    queryKey: ['label-reprints', status],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        items: LabelReprintItem[];
        total: number;
        pending_count: number;
        unconfirmed_count: number;
      }>(`/label-reprints${status ? `?status=${status}` : ''}`);
      return data;
    },
  });
}

export function useExportLabels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids?: number[]) => {
      const { data } = await apiClient.post<{ exported_count: number; items: LabelReprintItem[] }>(
        '/label-reprints/export',
        ids ? { ids } : {}
      );
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['label-reprints'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useConfirmLabelReplaced() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await apiClient.post<LabelReprintItem>(`/label-reprints/${id}/confirm`, {});
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['label-reprints'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
}

export function useAlerts(enabled = true) {
  return useQuery({
    queryKey: ['alerts'],
    queryFn: async () => {
      const { data } = await apiClient.get<AlertsResponse>('/alerts');
      return data;
    },
    enabled,
    refetchInterval: 30000,
  });
}

export function useDashboardSummary(enabled = true) {
  return useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => {
      const { data } = await apiClient.get<DashboardSummary>('/dashboard/summary');
      return data;
    },
    enabled,
    refetchInterval: 20000,
  });
}

// ============================================================================
// HOOKS — SPRINT 5 (STOCK MOVEMENTS, REPORTS, CSV, AUDIT LOGS)
// ============================================================================

export function useStockMovements(skuId: number | null) {
  return useQuery({
    queryKey: ['stock-movements', skuId],
    queryFn: async () => {
      const { data } = await apiClient.get<StockMovementsResponse>(`/skus/${skuId}/stock-movements`);
      return data;
    },
    enabled: !!skuId && skuId > 0,
  });
}

export function useRevenueReport(from: string, to: string, group: 'day' | 'shift') {
  return useQuery({
    queryKey: ['report-revenue', from, to, group],
    queryFn: async () => {
      const { data } = await apiClient.get<RevenueReportResponse>('/reports/revenue', {
        params: { from, to, group },
      });
      return data;
    },
  });
}

export function useQrReconciliationReport(from: string, to: string) {
  return useQuery({
    queryKey: ['report-qr', from, to],
    queryFn: async () => {
      const { data } = await apiClient.get<QrReconciliationReportResponse>('/reports/qr-reconciliation', {
        params: { from, to },
      });
      return data;
    },
  });
}

export function useInventoryLossReport(from: string, to: string) {
  return useQuery({
    queryKey: ['report-inventory', from, to],
    queryFn: async () => {
      const { data } = await apiClient.get<InventoryLossReportResponse>('/reports/inventory', {
        params: { from, to },
      });
      return data;
    },
  });
}

export function buildReportCsvUrl(
  type: 'revenue' | 'qr-reconciliation' | 'inventory',
  params: Record<string, string>
): string {
  const qs = new URLSearchParams({ ...params, format: 'csv' }).toString();
  return `${getBasePath()}/api/v1/reports/${type}?${qs}`;
}

export function useAuditLogs(params: { user_id?: string; action?: string; from?: string; to?: string; page: number; size: number }) {
  return useQuery({
    queryKey: ['audit-logs', params],
    queryFn: async () => {
      const { data } = await apiClient.get<{ items: AuditLogRow[]; total: number }>('/audit-logs', {
        params: {
          user_id: params.user_id || undefined,
          action: params.action || undefined,
          from: params.from || undefined,
          to: params.to || undefined,
          page: params.page,
          size: params.size,
        },
      });
      return data;
    },
  });
}
