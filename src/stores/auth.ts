import { defineStore } from "pinia";

interface AuthState {
  loggedIn: boolean;
  userName: string | null;
  token: string | null;
}

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => ({
    loggedIn: false,
    userName: null,
    token: null,
  }),
  actions: {
    login(name?: string) {
      this.loggedIn = true;
      this.userName = name?.trim() || "访客";
      this.token = "mock-token";
    },
    logout() {
      this.loggedIn = false;
      this.userName = null;
      this.token = null;
    },
  },
});
