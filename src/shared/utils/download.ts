/**
 * 文件下载：RFC 6266 附件名 + Blob 落盘。
 *
 * 契约：GET /api/roster-templates 返回 xlsx，Content-Disposition 同时给
 * filename="..." 与 filename*=UTF-8''...；中文名优先用 filename*。
 */

/** 从 Content-Disposition 解析文件名（RFC 6266）；解析不到给 fallback */
export const filenameFromContentDisposition = (header: unknown, fallback = "download"): string => {
  if (typeof header !== "string" || !header) return fallback
  // filename*=UTF-8''%E5%90%8D%E5%8D%95.xlsx（优先，支持中文）
  const extended = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(header)
  if (extended?.[2]) {
    const value = extended[2].trim().replace(/^"|"$/g, "")
    try {
      return decodeURIComponent(value) || fallback
    } catch {
      return value || fallback
    }
  }
  // filename="roster-admin.xlsx"
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header)
  if (plain?.[1]) return plain[1].trim()
  return fallback
}

/**
 * 触发浏览器下载（不依赖 a[download] 之外的 API）。
 * 返回清理函数；在 jsdom/happy-dom 里没有 URL.createObjectURL 时安全跳过。
 */
export const saveBlob = (blob: Blob, filename: string): boolean => {
  if (typeof document === "undefined" || typeof URL === "undefined") return false
  const createObjectURL = URL.createObjectURL
  if (typeof createObjectURL !== "function") return false
  const url = createObjectURL.call(URL, blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.rel = "noopener"
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // 立刻 revoke 会让部分浏览器下载中断，延后一拍
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
