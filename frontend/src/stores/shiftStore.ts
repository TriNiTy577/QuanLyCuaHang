import { create } from 'zustand';
import type { Shift } from '@/types/enums';

interface ShiftState {
  currentShift: Shift | null;
  isShiftOpen: boolean;
  setCurrentShift: (shift: Shift | null) => void;
  openShift: (shift: Shift) => void;
  closeShift: () => void;
}

export const useShiftStore = create<ShiftState>((set) => ({
  currentShift: null,
  isShiftOpen: false,

  setCurrentShift: (shift) => set({ currentShift: shift, isShiftOpen: !!shift }),

  openShift: (shift) => set({ currentShift: shift, isShiftOpen: true }),

  closeShift: () => set({ currentShift: null, isShiftOpen: false }),
}));