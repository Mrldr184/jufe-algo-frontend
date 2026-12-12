/** features/content 公共出口（pages 只能从这里引用内容域） */
export {
  createBulletin,
  createConversation,
  deleteBulletin,
  getBulletin,
  getContentUnreadCounts,
  listBulletins,
  listConversations,
  listMessages,
  markConversationRead,
  sendMessage,
  updateBulletin,
  type ApiResult,
  type Bulletin,
  type BulletinCreateRequest,
  type BulletinListItem,
  type BulletinPatchRequest,
  type BulletinsPage,
  type BulletinsQuery,
  type ContentUnreadCounts,
  type ConversationReadReceipt,
  type ConversationSummary,
  type ConversationsPage,
  type ConversationsQuery,
  type Message,
  type MessageCreateRequest,
  type MessagesPage,
  type MessagesQuery,
} from "./api"
export {
  BULLETIN_CONTENT_MAX,
  BULLETIN_TITLE_MAX,
  MESSAGE_MAX_LENGTH,
  MESSAGE_MIN_LENGTH,
  formatConversationTime,
  formatDateTime,
  formatShortDateTime,
  previewText,
} from "./format"
export { useBulletinDetail, useBulletinEditor, useBulletinList } from "./useBulletins"
export { useMessages } from "./useMessages"
export { useUnreadCounts, type UseUnreadCountsOptions } from "./notifications"
