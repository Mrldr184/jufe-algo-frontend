/** features/content 公共出口（pages 只能从这里引用内容域） */
export {
  createBulletin,
  deleteBulletin,
  getBulletin,
  listBulletins,
  updateBulletin,
  type ApiResult,
  type Bulletin,
  type BulletinCreateRequest,
  type BulletinListItem,
  type BulletinPatchRequest,
  type BulletinsPage,
  type BulletinsQuery,
} from "./api"
export {
  BULLETIN_CONTENT_MAX,
  BULLETIN_TITLE_MAX,
  formatDateTime,
  formatShortDateTime,
} from "./format"
export { useBulletinDetail, useBulletinEditor, useBulletinList } from "./useBulletins"
