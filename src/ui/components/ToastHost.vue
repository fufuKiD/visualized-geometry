<template>
  <teleport to="body">
    <div class="fixed top-4 right-4 z-[120] space-y-2 w-72 sm:w-80">
      <transition-group name="toast-fade" tag="div">
        <div
          v-for="t in toast.toasts"
          :key="t.id"
          class="rounded-lg border shadow-lg px-3 py-2 text-sm flex items-start gap-2 bg-slate-900/95 backdrop-blur"
          :class="toastClass(t.type)"
        >
          <span class="mt-[2px] text-xs font-semibold uppercase tracking-wide" :class="badgeClass(t.type)">
            {{ t.type === 'success' ? '成功' : t.type === 'error' ? '错误' : '提示' }}
          </span>
          <div class="leading-5 text-slate-100 flex-1">{{ t.message }}</div>
          <button
            type="button"
            class="text-slate-400 hover:text-slate-100 text-[11px]"
            @click="toast.remove(t.id)"
            aria-label="关闭提示"
          >×</button>
        </div>
      </transition-group>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { useToastStore, type ToastType } from "@/stores/toast";

const toast = useToastStore();

function toastClass(type: ToastType) {
  if (type === "success") return "border-emerald-500/60 text-emerald-50";
  if (type === "error") return "border-rose-500/60 text-rose-50";
  return "border-sky-500/50 text-slate-100";
}

function badgeClass(type: ToastType) {
  if (type === "success") return "text-emerald-300";
  if (type === "error") return "text-rose-300";
  return "text-sky-300";
}
</script>

<style scoped>
.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: all 200ms ease;
}
.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
