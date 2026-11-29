/**
 * 08-life-resume 条目媒体规则
 * 须与 lifeResumeMediaRules.cjs 同步
 */

export const LIFE_MEDIA_MAX_PHOTOS = 3;
export const LIFE_MEDIA_MAX_VIDEOS = 1;
export const LIFE_MEDIA_MAX_DOCUMENTS = 1;
export const LIFE_MEDIA_MAX_SLOTS = 3;

export const LIFE_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const LIFE_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const LIFE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const LIFE_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const LIFE_VIDEO_MIME_TYPES = ['video/mp4'];
export const LIFE_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
];

/** file input accept：MIME + 常见扩展名（部分浏览器对 Office 仅认扩展名） */
export const LIFE_DOCUMENT_ACCEPT =
  `${LIFE_DOCUMENT_MIME_TYPES.join(',')},.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt`;

const PHOTO_MIME_SET = new Set(LIFE_PHOTO_MIME_TYPES);
const VIDEO_MIME_SET = new Set(LIFE_VIDEO_MIME_TYPES);
const DOCUMENT_MIME_SET = new Set(LIFE_DOCUMENT_MIME_TYPES);

const MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
};

const EXT_TO_MIME = Object.fromEntries(
  Object.entries(MIME_EXT).map(([mime, ext]) => [ext, mime])
);

export function extensionForMime(mimeType) {
  return MIME_EXT[String(mimeType || '').toLowerCase()] || null;
}

/**
 * 文档 MIME：优先 file.type；空时按扩展名推断（Windows 选文件常见）
 */
export function resolveDocumentMimeType(mimeType, filename) {
  const mime = String(mimeType || '').trim().toLowerCase();
  if (DOCUMENT_MIME_SET.has(mime)) return mime;
  const ext = String(filename || '').split('.').pop()?.toLowerCase();
  return ext && EXT_TO_MIME[ext] ? EXT_TO_MIME[ext] : null;
}

export function validateMediaUploadRequest({ mediaType, mimeType, sizeBytes, skipSizeCheck = false, filename = null }) {
  const type = String(mediaType || '').trim();
  const size = Number(sizeBytes);

  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: '文件大小无效', code: 'INVALID_MEDIA' };
  }

  if (type === 'photo') {
    const mime = String(mimeType || '').trim().toLowerCase();
    if (!PHOTO_MIME_SET.has(mime)) {
      return { ok: false, error: '照片仅支持 JPG、PNG、WebP', code: 'INVALID_MEDIA' };
    }
    if (!skipSizeCheck && size > LIFE_PHOTO_MAX_BYTES) {
      return { ok: false, error: '单张照片不能超过 10MB', code: 'MEDIA_TOO_LARGE' };
    }
    return { ok: true, mediaType: 'photo', mimeType: mime, sizeBytes: size };
  }

  if (type === 'video') {
    const mime = String(mimeType || '').trim().toLowerCase();
    if (!VIDEO_MIME_SET.has(mime)) {
      return { ok: false, error: '视频仅支持 MP4', code: 'INVALID_MEDIA' };
    }
    if (size > LIFE_VIDEO_MAX_BYTES) {
      return { ok: false, error: '视频不能超过 50MB', code: 'MEDIA_TOO_LARGE' };
    }
    return { ok: true, mediaType: 'video', mimeType: mime, sizeBytes: size };
  }

  if (type === 'document') {
    const mime = resolveDocumentMimeType(mimeType, filename);
    if (!mime) {
      return {
        ok: false,
        error: '文档仅支持 PDF、Word、Excel、PPT、TXT',
        code: 'INVALID_MEDIA',
      };
    }
    if (size > LIFE_DOCUMENT_MAX_BYTES) {
      return { ok: false, error: '文档不能超过 10MB', code: 'MEDIA_TOO_LARGE' };
    }
    return { ok: true, mediaType: 'document', mimeType: mime, sizeBytes: size };
  }

  return { ok: false, error: '媒体类型无效', code: 'INVALID_MEDIA' };
}

function readSlotIndex(value) {
  if (value == null || value === '') return 0;
  const n = Number(value);
  if (!Number.isInteger(n)) return null;
  return n;
}

function capForMediaType(mediaType) {
  if (mediaType === 'photo') return LIFE_MEDIA_MAX_PHOTOS;
  if (mediaType === 'video') return LIFE_MEDIA_MAX_VIDEOS;
  if (mediaType === 'document') return LIFE_MEDIA_MAX_DOCUMENTS;
  return 0;
}

function bundleTypeForMediaType(mediaType) {
  if (mediaType === 'photo') return 'photos';
  if (mediaType === 'video') return 'video';
  if (mediaType === 'document') return 'document';
  return null;
}

function slotLimitError(mediaType) {
  if (mediaType === 'photo') return `每个照片槽最多 ${LIFE_MEDIA_MAX_PHOTOS} 张`;
  if (mediaType === 'video') return '每个视频槽最多 1 个';
  if (mediaType === 'document') return '每个文档槽最多 1 个';
  return '媒体类型无效';
}

/**
 * 按槽归纳。空列表是 none。多于一个槽，或槽号不是 0，需要高级号。
 * @param {Array<object>} items
 */
export function describeMediaSlots(items) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) {
    return { ok: true, bundleType: 'none', items: [], needsPremium: false };
  }

  const groups = new Map();
  const normalized = [];
  for (const item of list) {
    const slotIndex = readSlotIndex(item?.slotIndex);
    if (slotIndex == null || slotIndex < 0 || slotIndex >= LIFE_MEDIA_MAX_SLOTS) {
      return { ok: false, error: '媒体槽无效', code: 'INVALID_MEDIA_BUNDLE' };
    }
    const next = { ...item, slotIndex };
    normalized.push(next);
    if (!groups.has(slotIndex)) groups.set(slotIndex, []);
    groups.get(slotIndex).push(next);
  }

  let needsPremium = groups.size > 1;
  for (const [slotIndex, slotItems] of groups) {
    if (slotIndex !== 0) needsPremium = true;
    const mediaType = slotItems[0].mediaType;
    if (slotItems.some((slotItem) => slotItem.mediaType !== mediaType)) {
      return { ok: false, error: '同一槽里只能是一种媒体', code: 'INVALID_MEDIA_BUNDLE' };
    }
    const cap = capForMediaType(mediaType);
    if (!cap || slotItems.length > cap) {
      return { ok: false, error: slotLimitError(mediaType), code: 'INVALID_MEDIA_BUNDLE' };
    }
  }

  const bundleType = groups.size === 1
    ? bundleTypeForMediaType(groups.values().next().value[0].mediaType)
    : 'mixed';
  if (!bundleType) {
    return { ok: false, error: '媒体类型无效', code: 'INVALID_MEDIA_BUNDLE' };
  }
  return { ok: true, bundleType, items: normalized, needsPremium };
}

/** 给保存前选用。结构不合法时返回 none，真正的错误由 validateMediaBundle 报出。 */
export function deriveMediaBundleType(items) {
  const described = describeMediaSlots(items);
  if (!described.ok) return 'none';
  return described.bundleType;
}

/** 时间轴和海报按槽号从低到高排。缺槽号的旧数据算第 0 槽。 */
export function groupMediaBySlot(items) {
  const groups = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const slotIndex = readSlotIndex(item?.slotIndex);
    const slot = slotIndex == null ? 0 : slotIndex;
    if (!groups.has(slot)) groups.set(slot, []);
    groups.get(slot).push(item);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([slotIndex, slotItems]) => ({ slotIndex, items: slotItems }));
}

/**
 * @param {'none'|'photos'|'video'|'document'|'mixed'} bundleType
 * @param {Array<object>} items
 * @param {{ premium?: boolean }} [options]
 */
export function validateMediaBundle(bundleType, items, options = {}) {
  const premium = options?.premium === true;
  const described = describeMediaSlots(items);
  if (!described.ok) return described;
  if (!premium && described.needsPremium) {
    return {
      ok: false,
      error: '当前账号一次只能选择一种媒体',
      code: 'MEDIA_TIER_REQUIRED',
    };
  }
  if (premium) {
    const bundle = String(bundleType || 'none').trim();
    if (bundle !== described.bundleType) {
      return { ok: false, error: '媒体类型和已选文件不一致', code: 'INVALID_MEDIA_BUNDLE' };
    }
    return { ok: true, bundleType: described.bundleType, items: described.items };
  }
  return validateExclusiveBundle(bundleType, described.items);
}

function validateExclusiveBundle(bundleType, items) {
  const bundle = String(bundleType || 'none').trim();
  const list = Array.isArray(items) ? items : [];

  if (bundle === 'none') {
    if (list.length > 0) {
      return { ok: false, error: '未选择媒体时不应附带文件', code: 'INVALID_MEDIA_BUNDLE' };
    }
    return { ok: true, bundleType: 'none', items: [] };
  }

  if (bundle === 'photos') {
    if (list.length < 1 || list.length > LIFE_MEDIA_MAX_PHOTOS) {
      return { ok: false, error: `照片须 1–${LIFE_MEDIA_MAX_PHOTOS} 张`, code: 'INVALID_MEDIA_BUNDLE' };
    }
    if (list.some((item) => item.mediaType !== 'photo')) {
      return { ok: false, error: '照片 bundle 类型不匹配', code: 'INVALID_MEDIA_BUNDLE' };
    }
    return { ok: true, bundleType: 'photos', items: list };
  }

  if (bundle === 'video') {
    if (list.length !== LIFE_MEDIA_MAX_VIDEOS) {
      return { ok: false, error: '视频 bundle 须恰好 1 个文件', code: 'INVALID_MEDIA_BUNDLE' };
    }
    if (list[0].mediaType !== 'video') {
      return { ok: false, error: '视频 bundle 类型不匹配', code: 'INVALID_MEDIA_BUNDLE' };
    }
    return { ok: true, bundleType: 'video', items: list };
  }

  if (bundle === 'document') {
    if (list.length !== LIFE_MEDIA_MAX_DOCUMENTS) {
      return { ok: false, error: '文档 bundle 须恰好 1 个文件', code: 'INVALID_MEDIA_BUNDLE' };
    }
    if (list[0].mediaType !== 'document') {
      return { ok: false, error: '文档 bundle 类型不匹配', code: 'INVALID_MEDIA_BUNDLE' };
    }
    return { ok: true, bundleType: 'document', items: list };
  }

  return { ok: false, error: 'mediaBundleType 无效', code: 'INVALID_MEDIA_BUNDLE' };
}
