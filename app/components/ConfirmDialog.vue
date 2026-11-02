<script setup lang="ts">
// Глобальний діалог підтвердження в темі засобу. Монтується один раз у app.vue.
const { state, resolve } = useConfirm()

function onKey(e: KeyboardEvent) {
  if (!state.value.open) return
  if (e.key === 'Escape') resolve(false)
  if (e.key === 'Enter') resolve(true)
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="cf">
      <div v-if="state.open" class="cf-ov" @click.self="resolve(false)">
        <div class="cf-box" role="dialog" aria-modal="true">
          <div v-if="state.title" class="cf-t">{{ state.title }}</div>
          <div class="cf-m">{{ state.message }}</div>
          <div class="cf-a">
            <button class="cf-btn" @click="resolve(false)">{{ state.cancelText }}</button>
            <button class="cf-btn" :class="state.danger ? 'danger' : 'primary'" @click="resolve(true)">
              {{ state.confirmText }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cf-ov {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(8, 11, 20, .62); backdrop-filter: blur(3px);
  display: grid; place-items: center; padding: 20px;
}
.cf-box {
  width: min(420px, 100%); background: var(--panel, #161d2e);
  border: 1px solid var(--line, #2a3550); border-radius: 16px;
  padding: 22px 22px 18px; box-shadow: 0 24px 60px rgba(0, 0, 0, .45);
}
.cf-t { font-size: 15.5px; font-weight: 700; color: var(--txt, #e7ecf5); margin-bottom: 8px; }
.cf-m { font-size: 13.5px; line-height: 1.5; color: var(--muted, #8b97b2); }
.cf-a { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
.cf-btn {
  border: 1px solid var(--line, #2a3550); background: var(--chip, #223052);
  color: var(--txt, #e7ecf5); border-radius: 10px; padding: 9px 16px;
  font-size: 13px; font-family: inherit; cursor: pointer; transition: .15s;
}
.cf-btn:hover { border-color: var(--accent, #5b8cff); }
.cf-btn.primary { background: linear-gradient(135deg, var(--accent, #5b8cff), var(--accent2, #7c5cff)); border-color: transparent; color: #fff; font-weight: 600; }
.cf-btn.danger { background: var(--crit, #ff5c6c); border-color: transparent; color: #fff; font-weight: 600; }
.cf-btn.danger:hover { filter: brightness(1.08); border-color: transparent; }

.cf-enter-active, .cf-leave-active { transition: opacity .16s ease; }
.cf-enter-from, .cf-leave-to { opacity: 0; }
.cf-enter-active .cf-box, .cf-leave-active .cf-box { transition: transform .16s ease; }
.cf-enter-from .cf-box, .cf-leave-to .cf-box { transform: translateY(8px) scale(.98); }
</style>
