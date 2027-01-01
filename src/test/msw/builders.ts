/**
 * MSW 响应与游标分页通用构造器。
 *
 * - json(): 统一 JSON 响应入口，测试不再直接 import HttpResponse；
 * - pageLinks()/pageOf()/emptyPage(): 契约里的 Page 链接形状（self/first/prev/next/last）；
 * - noContent(): 204 无内容响应。
 */
import { HttpResponse, type HttpResponseInit, type JsonBodyType } from "msw"

export interface PageLinks {
  self: string
  first: string
  prev: string | null
  next: string | null
  last: string
}

export interface PageOptions {
  /** 当前页链接；默认同 path */
  self?: string
  /** 第一页链接；默认同 path */
  first?: string
  prev?: string | null
  next?: string | null
  /** 末页链接；前向 keyset 列表无法确定末页时为空串（契约默认） */
  last?: string
}

/** JSON 响应构造器：与 HttpResponse.json 等价，测试文件只依赖这一处 */
export const json = <T extends JsonBodyType>(
  body: NoInfer<T> | null | undefined,
  init?: HttpResponseInit,
): HttpResponse<T> => HttpResponse.json(body, init)

/** 游标分页链接字段（六字段中的链接部分） */
export const pageLinks = (path: string, options: PageOptions = {}): PageLinks => ({
  self: options.self ?? path,
  first: options.first ?? path,
  prev: options.prev ?? null,
  next: options.next ?? null,
  last: options.last ?? "",
})

/** 游标分页响应：[items, self, first, prev, next, last] */
export const pageOf = <T>(items: T[], path: string, options: PageOptions = {}) => ({
  items,
  ...pageLinks(path, options),
})

/** 空列表的游标分页响应 */
export const emptyPage = (path: string, options: PageOptions = {}) =>
  pageOf<never>([], path, options)

/** 204 无内容响应 */
export const noContent = () => new HttpResponse(null, { status: 204 })

/** 网络层失败（无响应，fetch 直接 reject） */
export const networkError = () => HttpResponse.error()
