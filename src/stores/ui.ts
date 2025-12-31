// src/stores/ui.ts
import { defineStore } from 'pinia';

export type UIMode = 'basic' | 'ai';

interface UIState {
  mode: UIMode;
  isRightPanelOpen: boolean;
  isAiPanelOpen: boolean;
}

export const useUiStore = defineStore('ui', {
  state: (): UIState => ({
    mode: 'basic',
    isRightPanelOpen: false,
    isAiPanelOpen: false,
  }),
  actions: {
    setMode(mode: UIMode) {
      this.mode = mode;
    },
    toggleRightPanel() {
      this.isRightPanelOpen = !this.isRightPanelOpen;
    },
    toggleAiPanel() {
      this.isAiPanelOpen = !this.isAiPanelOpen;
    },
  },
});
