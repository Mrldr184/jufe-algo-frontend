<template>
  <div class="cover-uploader">
    <div class="preview" :class="variant">
      <img
        v-if="previewUrl"
        :src="previewUrl"
        :alt="label + '预览'"
        class="preview-img"
        data-testid="cover-preview"
      />
      <div v-else class="placeholder">
        <span>{{ label }}</span>
        <span class="muted">未上传</span>
      </div>
    </div>

    <div class="acts">
      <input
        ref="fileInput"
        class="file"
        type="file"
        :accept="CULTURE_UPLOAD_ACCEPT"
        :disabled="disabled || uploading"
        data-testid="cover-input"
        @change="onFileChange"
      />
      <AppButton
        size="sm"
        :disabled="disabled || uploading"
        data-testid="cover-pick"
        @click="pickFile"
      >
        {{ modelValue ? "重新选择" : "选择图片" }}
      </AppButton>
      <AppButton
        v-if="modelValue"
        size="sm"
        variant="ghost"
        class="text-danger"
        :disabled="disabled || uploading"
        data-testid="cover-remove"
        @click="clear"
      >
        移除
      </AppButton>
      <span v-if="uploading" class="muted" data-testid="cover-uploading">上传中…</span>
    </div>

    <p class="hint">{{ hint }}</p>
    <p v-if="errorText" class="error" data-testid="cover-error">{{ errorText }}</p>
  </div>
</template>

<script setup lang="ts">
/**
 * 文化图片上传（封面 / 荣誉证书共用）。
 *
 * 流程：选图 → 前端校验类型与 ≤2MB → （超过 500KB 时尝试压缩）→ POST /api/culture/assets
 * （multipart 字段名 file，part 的 Content-Type 使用 image/jpeg|png|webp）→ 回填资产 id。
 * 预览直接请求 GET /api/culture/assets/{id}（同源自动带会话 Cookie，私有缓存 1 天）。
 *
 * 错误映射：413 / 415 / 422 走 cultureUploadErrorText，不把后端 Problem 原样甩给用户。
 */
import { computed, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import { toast } from "@/shared/utils/toast"
import { CULTURE_IMAGE_TARGET_BYTES, compressImageFile } from "@/shared/utils/imageCompress"
import { uploadCultureAsset } from "../api"
import { CULTURE_UPLOAD_ACCEPT, CULTURE_UPLOAD_MAX_BYTES, CULTURE_UPLOAD_TYPES } from "../constants"
import { cultureAssetUrl } from "../format"
import { cultureUploadErrorText } from "../validation"

const props = withDefaults(
  defineProps<{
    modelValue: string | null
    label?: string
    hint?: string
    disabled?: boolean
    /** 封面用横图、证书用竖图（只影响预览框比例） */
    variant?: "cover" | "certificate"
  }>(),
  {
    label: "封面图片",
    hint: "支持 JPG / PNG / WebP，不超过 2MB；超过 500KB 会自动压缩后上传。",
    disabled: false,
    variant: "cover",
  },
)

const emit = defineEmits<{ "update:modelValue": [value: string | null] }>()

const fileInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const errorText = ref("")

const previewUrl = computed(() => cultureAssetUrl(props.modelValue))

const pickFile = (): void => {
  if (props.disabled || uploading.value) return
  fileInput.value?.click()
}

const clear = (): void => {
  if (props.disabled || uploading.value) return
  errorText.value = ""
  emit("update:modelValue", null)
}

const inferMime = (name: string): string => {
  const ext = String(name || "")
    .toLowerCase()
    .split(".")
    .pop()
  if (ext === "png") return "image/png"
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg"
  if (ext === "webp") return "image/webp"
  return ""
}

const onFileChange = async (event: Event): Promise<void> => {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  // 允许再次选择同一个文件（否则第二次 change 不触发）
  input.value = ""
  if (!picked) return
  await upload(picked)
}

const upload = async (file: File): Promise<void> => {
  errorText.value = ""
  const declaredType = file.type || inferMime(file.name)
  if (!(CULTURE_UPLOAD_TYPES as readonly string[]).includes(declaredType)) {
    errorText.value = "仅支持 JPG / PNG / WebP 图片"
    toast.error(errorText.value)
    return
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    errorText.value = "请选择有效的图片文件"
    toast.error(errorText.value)
    return
  }
  if (file.size > CULTURE_UPLOAD_MAX_BYTES) {
    errorText.value = "图片不能超过 2MB，请压缩后再上传"
    toast.error(errorText.value)
    return
  }

  // 显式声明 part 的 Content-Type（个别来源的 File.type 为空时按扩展名补齐）
  let uploadFile =
    file.type === declaredType
      ? file
      : new File([file], file.name || "image", { type: declaredType })

  uploading.value = true
  try {
    if (uploadFile.size > CULTURE_IMAGE_TARGET_BYTES) {
      try {
        uploadFile = await compressImageFile(uploadFile)
      } catch {
        // 压缩失败不阻塞上传：原图仍 ≤2MB，由后端按字节嗅探
      }
    }
    const result = await uploadCultureAsset(uploadFile)
    if (result.problem) {
      errorText.value = cultureUploadErrorText(result.problem)
      toast.error(errorText.value)
      return
    }
    if (result.data) {
      emit("update:modelValue", result.data.id)
      toast.success("图片已上传")
    }
  } finally {
    uploading.value = false
  }
}
</script>

<style scoped>
.cover-uploader {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.preview {
  position: relative;
  width: 100%;
  max-width: 320px;
  border: 1px dashed var(--line);
  border-radius: var(--r-ctl);
  background: var(--bg-2);
  overflow: hidden;
  display: grid;
  place-items: center;
}

.preview.cover {
  aspect-ratio: 16 / 9;
}

.preview.certificate {
  aspect-ratio: 4 / 3;
}

/*
 * 预览框是固定比例（封面 16:9 / 证书 4:3）的取景框，图只能「装进去」：
 * 绝对定位 + inset:0 + margin:auto 把图限制在框内（否则 width/height:100% 会让图溢出被裁），
 * object-fit:contain 保证露出的是整张图，作者看到的才是自己传的那张。
 */
.preview-img {
  position: absolute;
  inset: 0;
  margin: auto;
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px;
  font-size: 12px;
  color: var(--ink-2);
  text-align: center;
}

.acts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.file {
  display: none;
}

.hint {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
  line-height: 18px;
}

.error {
  margin: 0;
  font-size: 12px;
  color: var(--bad);
  line-height: 18px;
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
