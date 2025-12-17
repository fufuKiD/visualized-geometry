// src/stores/ui.ts
import { defineStore } from 'pinia';

export type UIMode = 'basic' | 'ai';

interface UIState {
  mode: UIMode;
  isRightPanelOpen: boolean;
}

export const useUiStore = defineStore('ui', {
  state: (): UIState => ({
    mode: 'basic',
    isRightPanelOpen: true,
  }),
  actions: {
    setMode(mode: UIMode) {
      this.mode = mode;
    },
    toggleRightPanel() {
      this.isRightPanelOpen = !this.isRightPanelOpen;
    },
  },
});
