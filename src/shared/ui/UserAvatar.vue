<template>
  <span class="avatar" :class="sizeClass" aria-hidden="true">
    <img
      v-if="showImage"
      :src="imageSrc"
      alt=""
      loading="lazy"
      decoding="async"
      @error="failed = true"
    />
    <template v-else>{{ initial }}</template>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { avatarInitialOf } from "@/shared/utils/userIdentity"

const props = withDefaults(
  defineProps<{
    name?: string
    username?: string
    src?: string
    size?: "sm" | "md" | "lg"
  }>(),
  { name: "", username: "", src: "", size: "md" },
)

const failed = ref(false)
const imageSrc = computed(() => (typeof props.src === "string" ? props.src.trim() : ""))
const showImage = computed(() => Boolean(imageSrc.value) && !failed.value)
const initial = computed(() => avatarInitialOf(props.name, props.username) || "?")
const sizeClass = computed(() => "avatar-" + props.size)

watch(imageSrc, () => {
  failed.value = false
})
</script>
