/**
 * 管理公告工具类
 */

/**
 * 本地公告缓存条目（v1 时代的前端本地缓存结构；后端公告契约见 08 §2.14，W2 接入后本结构只保留迁移期兼容）。
 */
export interface Anno {
  id: number
  content: string
  type: string
  isclosed: boolean
}

const ANNO_STORAGE_KEY = "annos"

/** 解析本地公告缓存（FE-12）：脏数据 / 非数组 / JSON 损坏时降级为空列表，禁止让页面白屏 */
export const parseStoredAnnos = (raw: string | null): Anno[] => {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Anno[]) : []
  } catch {
    return []
  }
}

// 模拟获取数据
const getAnnos = (): Anno[] => {
  return [
    {
      id: 1,
      content: "项目处于开发阶段中，可能存在各种bug，如果您遇到问题，欢迎提交issue",
      type: "info",
      isclosed: false,
    },
  ]
}

export default class AnnoStore {
  static getStorageAnnos(): Anno[] {
    try {
      return parseStoredAnnos(localStorage.getItem(ANNO_STORAGE_KEY))
    } catch {
      // localStorage 不可用（隐私模式 / 配额异常）时按空列表处理
      return []
    }
  }

  static addStorageAnno(anno: Anno): void {
    const annos = this.getStorageAnnos()
    annos.push(anno)
    this.setStorageAnnos(annos)
  }

  static setStorageAnnos(annos: Anno[]): void {
    try {
      localStorage.setItem(ANNO_STORAGE_KEY, JSON.stringify(annos))
    } catch {
      // 写入失败不影响主流程（例如隐私模式禁用本地存储）
    }
  }

  static syncAnnos(): void {
    const annos = this.getStorageAnnos()
    const newAnnos = getAnnos()
    // 比较newAnnos和annos，如果newAnnos有新的公告，则添加到annos中
    newAnnos.forEach((newAnno) => {
      const existing = annos.find((anno) => anno.id === newAnno.id)
      if (!existing) {
        annos.push(newAnno)
      }
    })
    this.setStorageAnnos(annos)
  }

  static closeAnno(id: number): void {
    const annos = this.getStorageAnnos()
    const newAnnos = annos.map((anno) => {
      if (anno.id === id) {
        anno.isclosed = true
      }
      return anno
    })
    this.setStorageAnnos(newAnnos)
  }
}
