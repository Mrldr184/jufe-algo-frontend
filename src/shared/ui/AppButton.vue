<template>
  <button
    class="app-button"
    :class="[`app-button-${variant}`, `app-button-${size}`, { 'is-block': block }]"
    :type="type"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: "default" | "primary" | "danger" | "ghost"
    size?: "sm" | "md" | "lg" | "icon"
    type?: "button" | "submit" | "reset"
    disabled?: boolean
    block?: boolean
  }>(),
  {
    variant: "default",
    size: "md",
    type: "button",
    disabled: false,
    block: false,
  },
)
</script>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  color: var(--ink-2);
  background: var(--card);
  cursor: pointer;
  font-family: var(--font);
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  line-height: var(--lh-sm);
  white-space: nowrap;
  min-width: 0;
  transition:
    background-color var(--ds-dur) var(--ds-ease),
    border-color var(--ds-dur) var(--ds-ease),
    color var(--ds-dur) var(--ds-ease),
    opacity var(--ds-dur) var(--ds-ease),
    box-shadow var(--ds-dur) var(--ds-ease);
}

.app-button-sm {
  min-height: var(--ctl-h-sm);
  padding: 0 12px;
  font-size: var(--fs-xs);
  line-height: 16px;
}

.app-button-md {
  min-height: var(--ctl-h-md);
  padding: 0 16px;
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
}

.app-button-lg {
  min-height: var(--ctl-h-lg);
  padding: 0 20px;
  font-size: var(--fs-base);
  line-height: var(--lh-sm);
}

.app-button-icon {
  width: 32px;
  height: 32px;
  min-height: 32px;
  padding: 0;
  line-height: 1;
  flex: none;
}

.app-button:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--card);
}

.app-button-primary {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--primary-ink);
  font-weight: var(--fw-medium);
}

.app-button-primary:hover:not(:disabled) {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--primary-ink);
  opacity: 0.9;
}

.app-button-danger {
  color: var(--bad);
  border-color: transparent;
  background: transparent;
}

.app-button-danger:hover:not(:disabled) {
  border-color: transparent;
  background: var(--bad-soft);
  color: var(--bad);
}

.app-button-ghost {
  background: transparent;
  border-color: transparent;
}

.app-button-ghost:hover:not(:disabled) {
  border-color: transparent;
  background: var(--card-2);
  color: var(--ink);
}

.app-button:active:not(:disabled) {
  background: color-mix(in srgb, var(--card) 88%, var(--ink));
}

.app-button-primary:active:not(:disabled) {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--primary-ink);
  opacity: 0.82;
}

.app-button-danger:active:not(:disabled),
.app-button.text-danger:active:not(:disabled) {
  border-color: transparent;
  background: color-mix(in srgb, var(--bad-soft) 70%, var(--bad));
  color: var(--bad);
}

.app-button-ghost:active:not(:disabled) {
  background: color-mix(in srgb, var(--card) 88%, var(--ink));
}

.app-button.is-block {
  width: 100%;
}

.app-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.app-button:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
</style>
