import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LIFE_DOCUMENT_ACCEPT,
  LIFE_MEDIA_MAX_PHOTOS,
  LIFE_PHOTO_MIME_TYPES,
  LIFE_VIDEO_MIME_TYPES,
  validateMediaUploadRequest,
} from '@shared/utils/lifeResumeMediaRules.js';
import {
  LIFE_PHOTO_AUTO_CROP_4K_PRESET_ID,
  LIFE_PHOTO_CROP_PRESETS,
} from '@shared/utils/lifeResumePhotoCrop.js';
import { requestUploadSign, uploadFileToSignedUrl } from '@/services/lifeResumeApi';
import { abandonOrphanUploads } from '@/utils/abandonOrphanUpload';
import { resolvePhotoOriginalFilename } from '@/utils/resolvePhotoOriginalFilename';
import { processPhotoFileWithPreset } from '@/utils/processEntryPhoto';
import EntryPhotoCropModal from '@/components/entry/EntryPhotoCropModal';

const BUNDLE_TABS = [
  { value: 'none', label: '无' },
  { value: 'photos', label: '照片' },
  { value: 'video', label: '视频' },
  { value: 'document', label: '文档' },
];

const AUTO_4K_PRESET_LABEL =
  LIFE_PHOTO_CROP_PRESETS.find((p) => p.id === LIFE_PHOTO_AUTO_CROP_4K_PRESET_ID)?.label ||
  '16:9 / 9:16 · 4K';

function createStagingToken() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return Math.random().toString(36).slice(2, 18);
}

function resolveActiveMediaType(bundleType) {
  if (bundleType === 'video') return 'video';
  if (bundleType === 'document') return 'document';
  if (bundleType === 'photos') return 'photo';
  return null;
}

function bundleTypeFromMedia(mediaType) {
  if (mediaType === 'photo') return 'photos';
  if (mediaType === 'video') return 'video';
  if (mediaType === 'document') return 'document';
  return 'none';
}

function mediaKindLabel(mediaType) {
  if (mediaType === 'photo') return '照片';
  if (mediaType === 'video') return '视频';
  if (mediaType === 'document') return '文档';
  return '文件';
}

function choiceLabel(bundleType) {
  return BUNDLE_TABS.find((tab) => tab.value === bundleType)?.label || '无';
}

function confirmDrop(removed, nextLabel, inSlot) {
  if (removed.length === 0) return true;
  const kinds = [...new Set(removed.map((item) => mediaKindLabel(item.mediaType)))].join('、');
  const place = inSlot ? '这一槽里已有的' : '已上传的';
  const lead = nextLabel === '无' ? '去掉后' : `改成「${nextLabel}」后`;
  return window.confirm(`${lead}，${place}${kinds}会被删除。`);
}

export default function EntryMediaUpload({
  entryId,
  mediaBundleType,
  mediaItems,
  onBundleTypeChange,
  onMediaItemsChange,
  initialPersistedOssKeys = null,
  saveCommittedRef = null,
  disabled = false,
  premium = false,
}) {
  const stagingTokenRef = useRef(createStagingToken());
  const mediaItemsRef = useRef(mediaItems);
  const initialPersistedRef = useRef(initialPersistedOssKeys);
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [cropSession, setCropSession] = useState(null);
  const [autoCrop4k, setAutoCrop4k] = useState(false);
  const [slotChoices, setSlotChoices] = useState(['none', 'none', 'none']);

  useEffect(() => {
    mediaItemsRef.current = mediaItems;
  }, [mediaItems]);

  useEffect(() => {
    initialPersistedRef.current = initialPersistedOssKeys;
  }, [initialPersistedOssKeys]);

  useEffect(() => {
    setSlotChoices(['none', 'none', 'none']);
  }, [entryId]);

  useEffect(() => {
    return () => {
      if (saveCommittedRef?.current) return;
      abandonOrphanUploads(mediaItemsRef.current, initialPersistedRef.current);
    };
  }, [saveCommittedRef]);

  const photoCount = useMemo(
    () => mediaItems.filter((item) => item.mediaType === 'photo').length,
    [mediaItems]
  );

  const persistedOssFolder = useMemo(() => {
    const keys = initialPersistedOssKeys instanceof Set
      ? Array.from(initialPersistedOssKeys)
      : Array.isArray(initialPersistedOssKeys) ? initialPersistedOssKeys : [];
    for (const key of keys) {
      const segments = String(key || '').split('/');
      if (segments.length >= 3 && /^\d+$/.test(segments[1])) return segments[1];
    }
    return '';
  }, [initialPersistedOssKeys]);

  const hasDocument = useMemo(
    () => mediaItems.some((item) => item.mediaType === 'document'),
    [mediaItems]
  );

  const handleTabChange = async (value) => {
    setUploadError('');

    let nextItems = [];
    if (value === 'none') {
      nextItems = [];
    } else if (value === 'video') {
      nextItems = mediaItems.filter((item) => item.mediaType === 'video').slice(0, 1);
    } else if (value === 'document') {
      nextItems = mediaItems.filter((item) => item.mediaType === 'document').slice(0, 1);
    } else if (value === 'photos') {
      nextItems = mediaItems.filter((item) => item.mediaType === 'photo').slice(0, LIFE_MEDIA_MAX_PHOTOS);
    }

    const removed = mediaItems.filter(
      (item) => !nextItems.some((next) => next.ossKey === item.ossKey)
    );
    if (!confirmDrop(removed, choiceLabel(value), false)) return;
    await abandonOrphanUploads(removed, initialPersistedOssKeys);

    onBundleTypeChange(value);
    onMediaItemsChange(nextItems);
  };

  const setSlotChoice = async (slot, value) => {
    setUploadError('');
    const slotItems = mediaItems.filter((item) => (item.slotIndex ?? 0) === slot);
    let kept = [];
    if (value === 'video') {
      kept = slotItems.filter((item) => item.mediaType === 'video').slice(0, 1);
    } else if (value === 'document') {
      kept = slotItems.filter((item) => item.mediaType === 'document').slice(0, 1);
    } else if (value === 'photos') {
      kept = slotItems.filter((item) => item.mediaType === 'photo').slice(0, LIFE_MEDIA_MAX_PHOTOS);
    }
    const removed = slotItems.filter(
      (item) => !kept.some((next) => next.ossKey === item.ossKey)
    );
    if (!confirmDrop(removed, choiceLabel(value), true)) return;
    await abandonOrphanUploads(removed, initialPersistedOssKeys);
    const others = mediaItems.filter((item) => (item.slotIndex ?? 0) !== slot);
    onMediaItemsChange([...others, ...kept]);
    setSlotChoices((prev) => {
      const next = [...prev];
      next[slot] = value;
      return next;
    });
  };

  const uploadMediaFile = async (file, mediaType, originalFilenameOverride = null, options = {}) => {
    const { baseItems = mediaItems, manageUploading = true, slotIndex = 0 } = options;
    const originalFilename = originalFilenameOverride || file.name;
    const slotItems = baseItems.filter((item) => (item.slotIndex ?? 0) === slotIndex);
    const currentPhotoCount = slotItems.filter((item) => item.mediaType === 'photo').length;
    const check = validateMediaUploadRequest({
      mediaType,
      mimeType: file.type,
      sizeBytes: file.size,
      filename: originalFilename,
    });
    if (!check.ok) {
      setUploadError(check.error);
      return null;
    }

    if (mediaType === 'photo' && currentPhotoCount >= LIFE_MEDIA_MAX_PHOTOS) {
      setUploadError(`最多 ${LIFE_MEDIA_MAX_PHOTOS} 张照片`);
      return null;
    }

    if (manageUploading) {
      setUploading(true);
      setUploadError('');
    }
    try {
      const sortOrder = mediaType === 'photo' ? currentPhotoCount + 1 : 1;
      const sign = await requestUploadSign({
        entryId: entryId || null,
        stagingToken: entryId ? null : stagingTokenRef.current,
        mediaType: check.mediaType,
        mimeType: check.mimeType,
        sizeBytes: check.sizeBytes,
        originalFilename,
        sortOrder,
      });

      await uploadFileToSignedUrl(sign.data, file);

      const nextItem = {
        ossKey: sign.data.ossKey,
        mediaType: check.mediaType,
        mimeType: check.mimeType,
        sizeBytes: check.sizeBytes,
        sortOrder,
        slotIndex,
        originalFilename,
        previewUrl: mediaType === 'photo' ? URL.createObjectURL(file) : undefined,
      };

      const others = baseItems.filter((item) => (item.slotIndex ?? 0) !== slotIndex);
      const nextSlotItems =
        mediaType === 'video' || mediaType === 'document'
          ? [nextItem]
          : [...slotItems.filter((item) => item.mediaType === 'photo'), nextItem];
      const dropped = slotItems.filter(
        (item) => !nextSlotItems.some((next) => next.ossKey === item.ossKey)
      );
      if (dropped.length > 0) {
        await abandonOrphanUploads(dropped, initialPersistedOssKeys);
      }
      const nextItems = [...others, ...nextSlotItems];
      onMediaItemsChange(nextItems);
      return nextItems;
    } catch (err) {
      setUploadError(err.message || '上传失败');
      return null;
    } finally {
      if (manageUploading) {
        setUploading(false);
      }
    }
  };

  const handleFileChange = async (event, slotIndex = 0, bundleType = mediaBundleType) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0 || disabled || uploading) return;

    setUploadError('');
    const mediaType = resolveActiveMediaType(bundleType);
    if (!mediaType) return;
    const slotPhotoCount = mediaItems.filter(
      (item) => (item.slotIndex ?? 0) === slotIndex && item.mediaType === 'photo'
    ).length;

    if (mediaType === 'photo' && autoCrop4k) {
      const remaining = LIFE_MEDIA_MAX_PHOTOS - slotPhotoCount;
      if (remaining <= 0) {
        setUploadError(`最多 ${LIFE_MEDIA_MAX_PHOTOS} 张照片`);
        return;
      }
      const picked = files.slice(0, remaining);
      if (files.length > remaining) {
        setUploadError(`最多 ${LIFE_MEDIA_MAX_PHOTOS} 张照片，已按选择顺序取前 ${remaining} 张`);
      }

      setUploading(true);
      let workingItems = mediaItems;
      try {
        for (const file of picked) {
          const preCheck = validateMediaUploadRequest({
            mediaType: 'photo',
            mimeType: file.type,
            sizeBytes: file.size,
            skipSizeCheck: true,
          });
          if (!preCheck.ok) {
            setUploadError(preCheck.error);
            break;
          }
          const displayFilename = await resolvePhotoOriginalFilename(file);
          const processed = await processPhotoFileWithPreset(
            file,
            LIFE_PHOTO_AUTO_CROP_4K_PRESET_ID,
            displayFilename
          );
          const sizeCheck = validateMediaUploadRequest({
            mediaType: 'photo',
            mimeType: processed.type,
            sizeBytes: processed.size,
          });
          if (!sizeCheck.ok) {
            setUploadError(sizeCheck.error);
            break;
          }
          const nextItems = await uploadMediaFile(processed, 'photo', displayFilename, {
            baseItems: workingItems,
            manageUploading: false,
            slotIndex,
          });
          if (!nextItems) break;
          workingItems = nextItems;
        }
      } catch (err) {
        setUploadError(err.message || '按 4K 比例处理失败');
      } finally {
        setUploading(false);
      }
      return;
    }

    const file = files[0];
    if (!file) return;

    if (mediaType === 'photo') {
      const preCheck = validateMediaUploadRequest({
        mediaType: 'photo',
        mimeType: file.type,
        sizeBytes: file.size,
        skipSizeCheck: true,
      });
      if (!preCheck.ok) {
        setUploadError(preCheck.error);
        return;
      }
      if (slotPhotoCount >= LIFE_MEDIA_MAX_PHOTOS) {
        setUploadError(`最多 ${LIFE_MEDIA_MAX_PHOTOS} 张照片`);
        return;
      }
      const displayFilename = await resolvePhotoOriginalFilename(file);
      setCropSession({ file, displayFilename, slotIndex });
      return;
    }

    await uploadMediaFile(file, mediaType, file.name, { slotIndex });
  };

  const handleCropConfirm = async (processedFile) => {
    const displayFilename = cropSession?.displayFilename || processedFile.name;
    const slotIndex = cropSession?.slotIndex ?? 0;
    setCropSession(null);
    await uploadMediaFile(processedFile, 'photo', displayFilename, { slotIndex });
  };

  const removeItem = async (ossKey) => {
    const item = mediaItems.find((m) => m.ossKey === ossKey);
    if (item) {
      await abandonOrphanUploads([item], initialPersistedOssKeys);
    }
    onMediaItemsChange(mediaItems.filter((item) => item.ossKey !== ossKey));
  };

  const pickLabelFor = (bundleType) => (
    bundleType === 'photos'
      ? '选择照片'
      : bundleType === 'video'
        ? '选择视频'
        : bundleType === 'document'
          ? '选择文档'
          : ''
  );

  const hintFor = (bundleType) => (
    bundleType === 'photos'
      ? autoCrop4k
        ? `JPG / PNG / WebP，最多 3 张；已勾选「${AUTO_4K_PRESET_LABEL}」，可一次选最多 3 张（顺序按选择顺序），选图后居中裁切直接上传（横竖自动适配）`
        : 'JPG / PNG / WebP，最多 3 张；先裁剪，裁剪后单张 ≤10MB（1:1 / 4:3 / 16:9，横竖自动适配）'
      : bundleType === 'video'
        ? 'MP4，≤50MB，最多 1 个'
        : bundleType === 'document'
          ? 'PDF / Word / Excel / PPT / TXT，≤10MB，最多 1 个'
          : ''
  );

  const acceptFor = (bundleType) => {
    if (bundleType === 'photos') return LIFE_PHOTO_MIME_TYPES.join(',');
    if (bundleType === 'video') return LIFE_VIDEO_MIME_TYPES.join(',');
    if (bundleType === 'document') return LIFE_DOCUMENT_ACCEPT;
    return '';
  };

  const renderItemList = (items) => (
    items.length > 0 ? (
      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.ossKey}
            className="flex items-center gap-3 rounded-lg border border-slate-200 p-2 bg-slate-50"
          >
            {item.mediaType === 'photo' && (item.previewUrl || item.thumbUrl || item.url) && (
              <img
                src={item.previewUrl || item.thumbUrl || item.url}
                alt=""
                className="w-12 h-12 rounded object-cover"
              />
            )}
            {item.mediaType === 'video' && (
              <span className="w-12 h-12 rounded bg-slate-200 flex items-center justify-center text-xs">
                MP4
              </span>
            )}
            {item.mediaType === 'document' && (
              <span className="w-12 h-12 rounded bg-slate-200 flex items-center justify-center text-lg">
                📄
              </span>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-800 truncate">{item.originalFilename || item.ossKey}</p>
              <p className="text-xs text-slate-500">{(item.sizeBytes / 1024).toFixed(0)} KB</p>
            </div>
            {!disabled && (
              <button
                type="button"
                className="text-sm text-red-600 hover:underline shrink-0"
                onClick={() => removeItem(item.ossKey)}
              >
                移除
              </button>
            )}
          </li>
        ))}
      </ul>
    ) : null
  );

  const renderPicker = (bundleType, slotIndex) => (
    bundleType !== 'none' ? (
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center px-3 py-2 rounded-lg border border-dashed border-slate-300 text-sm text-slate-700 cursor-pointer hover:bg-slate-50">
            <input
              type="file"
              className="sr-only"
              accept={acceptFor(bundleType)}
              multiple={bundleType === 'photos' && autoCrop4k}
              disabled={disabled || uploading || !!cropSession}
              onChange={(event) => handleFileChange(event, slotIndex, bundleType)}
            />
            {uploading ? '上传中…' : pickLabelFor(bundleType)}
          </label>
          {bundleType === 'photos' && (
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 select-none">
              <input
                type="checkbox"
                className="rounded border-slate-300"
                checked={autoCrop4k}
                disabled={disabled || uploading || !!cropSession}
                onChange={(e) => setAutoCrop4k(e.target.checked)}
              />
              <span>{AUTO_4K_PRESET_LABEL}</span>
            </label>
          )}
        </div>
        <p className="text-xs text-slate-500 mt-2">{hintFor(bundleType)}</p>
      </div>
    ) : null
  );

  return (
    <section className="space-y-3">
      <EntryPhotoCropModal
        open={!!cropSession?.file}
        file={cropSession?.file}
        displayFilename={cropSession?.displayFilename}
        onCancel={() => setCropSession(null)}
        onConfirm={handleCropConfirm}
      />

      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium text-slate-800">媒体 · 本地上传</p>
        {persistedOssFolder && (
          <span className="text-xs text-slate-600 tabular-nums" title="OSS 储存目录">
            {persistedOssFolder}
          </span>
        )}
      </div>
      <p className="text-xs text-slate-500 -mt-1">
        {premium
          ? '三个槽可以同时使用。每个槽自己选照片、视频或文档。'
          : '照片、视频、文档只能选其一'}
      </p>
      {premium ? (
        <div className="space-y-4">
          {[0, 1, 2].map((slot) => {
            const slotItems = mediaItems.filter((item) => (item.slotIndex ?? 0) === slot);
            const inferred = slotItems.length > 0 ? bundleTypeFromMedia(slotItems[0].mediaType) : null;
            const choice = inferred || slotChoices[slot] || 'none';
            const slotPhotoCount = slotItems.filter((item) => item.mediaType === 'photo').length;
            const slotHasVideo = slotItems.some((item) => item.mediaType === 'video');
            const slotHasDocument = slotItems.some((item) => item.mediaType === 'document');
            return (
              <div key={slot} className="rounded-xl border border-slate-200 p-3 space-y-3">
                <p className="text-sm font-medium text-slate-800">槽 {slot + 1}</p>
                <div className="flex flex-wrap gap-2">
                  {BUNDLE_TABS.map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      disabled={disabled || uploading || !!cropSession}
                      className={[
                        'px-3 py-1.5 rounded-full text-sm border',
                        choice === tab.value
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-800'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50',
                      ].join(' ')}
                      onClick={() => setSlotChoice(slot, tab.value)}
                    >
                      {tab.label}
                      {tab.value === 'photos' ? ` (${slotPhotoCount}/${LIFE_MEDIA_MAX_PHOTOS})` : ''}
                      {tab.value === 'video' ? ` (${slotHasVideo ? 1 : 0}/1)` : ''}
                      {tab.value === 'document' ? ` (${slotHasDocument ? 1 : 0}/1)` : ''}
                    </button>
                  ))}
                </div>
                {renderPicker(choice, slot)}
                {renderItemList(slotItems)}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {BUNDLE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                disabled={disabled || uploading || !!cropSession}
                className={[
                  'px-3 py-1.5 rounded-full text-sm border',
                  mediaBundleType === tab.value
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50',
                ].join(' ')}
                onClick={() => handleTabChange(tab.value)}
              >
                {tab.label}
                {tab.value === 'photos' ? ` (${photoCount}/${LIFE_MEDIA_MAX_PHOTOS})` : ''}
                {tab.value === 'video' ? ` (${mediaItems.some((m) => m.mediaType === 'video') ? 1 : 0}/1)` : ''}
                {tab.value === 'document' ? ` (${hasDocument ? 1 : 0}/1)` : ''}
              </button>
            ))}
          </div>
          {renderPicker(mediaBundleType, 0)}
          {renderItemList(mediaItems)}
        </>
      )}

      {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}
    </section>
  );
}
