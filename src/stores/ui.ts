// src/stores/ui.ts
import { defineStore } from 'pinia';

export type UIMode = 'basic' | 'ai';
export type UITheme = 'dark' | 'light' | 'green';

interface UIState {
  mode: UIMode;
  theme: UITheme;
  isRightPanelOpen: boolean;
  isAiPanelOpen: boolean;
}

export const useUiStore = defineStore('ui', {
  state: (): UIState => ({
    mode: 'basic',
    theme: 'light',
    isRightPanelOpen: false,
    isAiPanelOpen: false,
  }),
  actions: {
    setMode(mode: UIMode) {
      this.mode = mode;
    },
    setTheme(theme: UITheme) {
      this.theme = theme;
    },
    toggleRightPanel() {
      this.isRightPanelOpen = !this.isRightPanelOpen;
    },
    toggleAiPanel() {
      this.isAiPanelOpen = !this.isAiPanelOpen;
    },
  },
});
