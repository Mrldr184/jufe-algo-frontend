<template>
  <div class="image-uploader">
    <div class="iu-preview" :class="{ empty: !previewUrl }">
      <img v-if="previewUrl" :src="previewUrl" :alt="altText || '图片预览'" />
      <span v-else class="iu-placeholder">
        <font-awesome-icon icon="fa-solid fa-image" aria-hidden="true" />
        <span>{{ emptyText }}</span>
      </span>
      <span v-if="uploading" class="iu-mask">处理中…</span>
    </div>
    <div class="iu-actions">
      <input
        ref="fileInput"
        class="iu-file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        :disabled="disabled || uploading"
        @change="onFileChange"
      />
      <AppButton size="sm" variant="primary" :disabled="disabled || uploading" @click="pickFile">
        {{ previewUrl ? "更换图片" : "选择图片" }}
      </AppButton>
      <AppButton
        v-if="previewUrl && allowRemove"
        size="sm"
        variant="danger"
        :disabled="disabled || uploading"
        @click="removeImage"
      >
        移除
      </AppButton>
      <span class="muted iu-hint">{{ hint }}</span>
    </div>
    <p v-if="error" class="iu-error">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
/**
 * 文化图片上传（封面 / 证书照片）：选择图片 → canvas 压缩到 ≤500KB → multipart 上传。
 *
 * 后端上限 2MB、仅 jpg/png/webp；压缩失败 / 413 / 类型错误都在组件内显示中文提示。
 * 受控：assetId 走 v-model，预览地址走 v-model:url（出图统一 /api/core/culture/asset?id=）。
 */
import { ref, watch } from "vue"
import API from "@/utils/api"
import Toast from "@/utils/toast"
import AppButton from "@/components/ui/AppButton.vue"
import { cultureAssetUrl } from "@/utils/culture"
import { compressImageFile, formatCultureFileSize } from "@/utils/imageCompress"

const props = withDefaults(
  defineProps<{
    modelValue?: number
    url?: string
    disabled?: boolean
    allowRemove?: boolean
    altText?: string
    emptyText?: string
    hint?: string
  }>(),
  {
    modelValue: 0,
    url: "",
    disabled: false,
    allowRemove: true,
    altText: "",
    emptyText: "暂无图片",
    hint: "支持 JPG / PNG / WebP，自动压缩到 500KB 以内",
  },
)

const emit = defineEmits<{
  "update:modelValue": [number]
  "update:url": [string]
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const previewUrl = ref("")
const uploading = ref(false)
const error = ref("")

const syncPreview = () => {
  const external = String(props.url || "").trim()
  if (external) {
    previewUrl.value = external
    return
  }
  previewUrl.value = cultureAssetUrl(props.modelValue)
}

watch(() => [props.modelValue, props.url], syncPreview, { immediate: true })

const pickFile = () => {
  if (props.disabled || uploading.value) return
  error.value = ""
  fileInput.value?.click()
}

const onFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ""
  if (!file || props.disabled) return
  uploading.value = true
  error.value = ""
  try {
    const compressed = await compressImageFile(file)
    const response = await API.core.culture.assetUpload(compressed)
    if (!response.success || response.data.assetId <= 0) {
      error.value = response.message || "图片上传失败"
      return
    }
    const url = response.data.url || cultureAssetUrl(response.data.assetId)
    previewUrl.value = url
    emit("update:modelValue", response.data.assetId)
    emit("update:url", url)
    Toast.success("图片已上传（" + formatCultureFileSize(compressed.size) + "）")
  } catch (uploadError: any) {
    error.value = uploadError?.message || "图片处理失败，请重试"
  } finally {
    uploading.value = false
  }
}

const removeImage = () => {
  if (props.disabled || uploading.value) return
  previewUrl.value = ""
  error.value = ""
  emit("update:modelValue", 0)
  emit("update:url", "")
}
</script>

<style scoped>
/* 只写上传区布局；按钮/文字颜色走公共类与主题变量。 */
.image-uploader {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.iu-preview {
  position: relative;
  width: 100%;
  max-width: 260px;
  aspect-ratio: 16 / 10;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  overflow: hidden;
}

.iu-preview.empty {
  border-style: dashed;
}

.iu-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.iu-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--ink-3);
  font-size: 12px;
}

.iu-placeholder :deep(.fa-solid) {
  font-size: 22px;
}

.iu-mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: oklch(0% 0 0 / 0.45);
  color: #fff;
  font-size: 12px;
}

.iu-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.iu-file {
  display: none;
}

.iu-hint {
  min-width: 0;
}

.iu-error {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}
</style>
