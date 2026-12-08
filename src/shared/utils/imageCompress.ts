/**
 * 文化板块图片压缩（spec §9.3 / R18：前端压缩到 ≤500KB 再上传，后端上限 2MB）。
 *
 * 纯函数（允许类型 / 尺寸缩放 / 体积格式化）可单测；compressImageFile 依赖浏览器
 * Canvas / createImageBitmap，只在页面内调用。
 */

export const CULTURE_ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

/** 压缩目标体积上限（500KB） */
export const CULTURE_IMAGE_TARGET_BYTES = 500 * 1024

/** 压缩时最长边上限 */
export const CULTURE_IMAGE_MAX_DIMENSION = 1600

export type CultureImageMime = (typeof CULTURE_ALLOWED_IMAGE_TYPES)[number]

/** 是否允许的图片类型 */
export const isAllowedCultureImage = (mime: unknown): boolean =>
  (CULTURE_ALLOWED_IMAGE_TYPES as readonly string[]).includes(String(mime || ""))

/** 按最长边等比缩放；尺寸非法时返回 0x0 */
export const fitCultureImageDimension = (
  width: number,
  height: number,
  maxDimension = CULTURE_IMAGE_MAX_DIMENSION,
): { width: number; height: number } => {
  const w = Math.max(0, Math.floor(Number(width) || 0))
  const h = Math.max(0, Math.floor(Number(height) || 0))
  const max = Math.max(1, Math.floor(Number(maxDimension) || CULTURE_IMAGE_MAX_DIMENSION))
  if (w <= 0 || h <= 0) return { width: 0, height: 0 }
  if (w <= max && h <= max) return { width: w, height: h }
  const scale = max / Math.max(w, h)
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}

/** 体积展示：KB / MB */
export const formatCultureFileSize = (bytes: unknown): string => {
  const size = Number(bytes)
  if (!Number.isFinite(size) || size <= 0) return "0 KB"
  if (size >= 1024 * 1024) return (size / (1024 * 1024)).toFixed(1) + " MB"
  return Math.max(1, Math.round(size / 1024)) + " KB"
}

interface CompressOptions {
  /** 目标体积上限，默认 500KB */
  maxBytes?: number
  /** 最长边上限，默认 1600 */
  maxDimension?: number
}

const canvasToBlob = (canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error("图片编码失败，请换一张图片重试"))
      },
      mime,
      quality,
    )
  })

/** 读取图片尺寸（优先 createImageBitmap，回退 Image） */
const loadImageSize = async (
  file: File,
): Promise<{ width: number; height: number; source: ImageBitmap | HTMLImageElement }> => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file)
      return { width: bitmap.width, height: bitmap.height, source: bitmap }
    } catch {
      // 回退 HTMLImageElement
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error("图片读取失败，请换一张图片重试"))
      element.src = url
    })
    return { width: image.naturalWidth, height: image.naturalHeight, source: image }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * 压缩图片到 ≤ maxBytes（默认 500KB）：先按最长边缩放，再逐档降质量；
 * 仍超限则继续缩小尺寸（最多 4 轮）。输出 webp，浏览器不支持 webp 编码时回退 jpeg。
 */
export const compressImageFile = async (
  file: File,
  options: CompressOptions = {},
): Promise<File> => {
  const maxBytes = Number(options.maxBytes) || CULTURE_IMAGE_TARGET_BYTES
  const maxDimension = Number(options.maxDimension) || CULTURE_IMAGE_MAX_DIMENSION
  if (!file || file.size <= 0) throw new Error("请选择图片文件")
  if (!isAllowedCultureImage(file.type)) {
    throw new Error("仅支持 JPG / PNG / WebP 图片")
  }
  if (typeof document === "undefined") throw new Error("当前环境不支持图片压缩")

  const loaded = await loadImageSize(file)
  const initial = fitCultureImageDimension(loaded.width, loaded.height, maxDimension)
  if (initial.width <= 0 || initial.height <= 0) throw new Error("图片尺寸异常")

  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")
  if (!context) throw new Error("当前浏览器不支持图片压缩")

  const mimeCandidates = ["image/webp", "image/jpeg"]
  let dimension = { ...initial }
  let blob: Blob | null = null

  for (let round = 0; round < 4; round += 1) {
    canvas.width = dimension.width
    canvas.height = dimension.height
    context.clearRect(0, 0, dimension.width, dimension.height)
    if (mimeCandidates[1] === "image/jpeg") {
      // jpeg 无透明通道：先铺白底，避免 PNG 透明区域变黑
      context.fillStyle = "#ffffff"
      context.fillRect(0, 0, dimension.width, dimension.height)
    }
    context.drawImage(loaded.source as CanvasImageSource, 0, 0, dimension.width, dimension.height)

    for (const mime of mimeCandidates) {
      for (let quality = 0.9; quality >= 0.5; quality -= 0.1) {
        try {
          const candidate = await canvasToBlob(canvas, mime, quality)
          blob = candidate
          if (candidate.size <= maxBytes) break
        } catch {
          blob = null
        }
      }
      if (blob && blob.size <= maxBytes) break
    }
    if (blob && blob.size <= maxBytes) break
    dimension = fitCultureImageDimension(
      Math.round(dimension.width * 0.8),
      Math.round(dimension.height * 0.8),
      maxDimension,
    )
    if (dimension.width <= 0 || dimension.height <= 0) break
  }

  if (!blob || blob.size > maxBytes) {
    throw new Error("图片压缩后仍超过 500KB，请换一张更小的图片")
  }

  const ext = blob.type === "image/webp" ? "webp" : "jpg"
  const baseName = String(file.name || "image").replace(/\.[^.]+$/, "") || "image"
  return new File([blob], baseName + "." + ext, { type: blob.type, lastModified: Date.now() })
}
