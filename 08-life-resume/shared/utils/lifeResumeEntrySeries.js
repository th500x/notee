/**
 * 08-life-resume 人生片段系列（entrySeries）
 * 须与 lifeResumeEntrySeries.cjs 同步
 */

import { ORCHARD_LOG_NAME, ORCHARD_LOG_TAB_KEY } from './lifeResumeOrchard.js';

export const CHRONOLOGICAL_ENTRY_SERIES_ID = null;
export const CHRONOLOGICAL_ENTRY_SERIES_KEY = 'chronological';
export const CHRONOLOGICAL_ENTRY_SERIES_NAME = '编年历';
export const MAX_CUSTOM_ENTRY_SERIES_PER_USER = 2;
export const ENTRY_SERIES_NAME_MAX_CJK = 5;

/**
 * @param {unknown} raw
 * @returns {number|null}
 */
export function normalizeEntrySeriesId(raw) {
  if (raw == null || raw === '' || raw === CHRONOLOGICAL_ENTRY_SERIES_KEY) {
    return null;
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    return NaN;
  }
  return n;
}

/**
 * @param {number|null|undefined} entrySeriesId
 * @returns {string}
 */
export function entrySeriesStorageKey(entrySeriesId) {
  if (entrySeriesId == null) return CHRONOLOGICAL_ENTRY_SERIES_KEY;
  return String(entrySeriesId);
}

/**
 * @param {string} name
 * @returns {{ ok: true, name: string } | { ok: false, error: string, code: string }}
 */
export function validateEntrySeriesName(name) {
  const text = String(name ?? '').trim();
  if (!text) {
    return { ok: false, error: '请填写系列名称', code: 'INVALID_ENTRY_SERIES_NAME' };
  }
  if (text === CHRONOLOGICAL_ENTRY_SERIES_NAME || text === ORCHARD_LOG_NAME) {
    return {
      ok: false,
      error: `「${text}」为内置名称，请换一个名称`,
      code: 'INVALID_ENTRY_SERIES_NAME',
    };
  }
  const han = text.match(/\p{Script=Han}/gu) || [];
  if (han.length !== [...text].length) {
    return { ok: false, error: '系列名称仅支持中文汉字', code: 'INVALID_ENTRY_SERIES_NAME' };
  }
  if (han.length > ENTRY_SERIES_NAME_MAX_CJK) {
    return {
      ok: false,
      error: `系列名称最多 ${ENTRY_SERIES_NAME_MAX_CJK} 个汉字`,
      code: 'INVALID_ENTRY_SERIES_NAME',
    };
  }
  return { ok: true, name: text };
}

/**
 * @param {Array<{ entrySeriesId?: number|null }>} entries
 * @param {number|null} entrySeriesId
 */
export function filterEntriesByEntrySeriesId(entries, entrySeriesId) {
  const target = entrySeriesId == null ? null : Number(entrySeriesId);
  return (entries || []).filter((entry) => {
    const id = entry?.entrySeriesId ?? null;
    if (target == null) return id == null;
    return Number(id) === target;
  });
}

/**
 * @param {Array<{ id: number, name: string, sortOrder?: number }>} customSeries
 */
export function buildEntrySeriesSwitcherList(customSeries = []) {
  const custom = [...(customSeries || [])].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id
  );
  return [
    {
      id: CHRONOLOGICAL_ENTRY_SERIES_ID,
      key: CHRONOLOGICAL_ENTRY_SERIES_KEY,
      name: CHRONOLOGICAL_ENTRY_SERIES_NAME,
      isBuiltin: true,
      kind: 'chronological',
    },
    ...custom.map((row) => ({
      id: Number(row.id),
      key: String(row.id),
      name: row.name,
      isBuiltin: false,
      kind: 'series',
    })),
  ];
}

export function withOrchardLogTab(seriesList, enabled) {
  const base = (seriesList || []).filter((item) => item?.key !== ORCHARD_LOG_TAB_KEY);
  if (!enabled) return base;
  return [
    ...base,
    {
      id: null,
      key: ORCHARD_LOG_TAB_KEY,
      name: ORCHARD_LOG_NAME,
      isBuiltin: true,
      kind: 'orchard',
    },
  ];
}

/**
 * URL 空着时用主页默认；标签不在当前列表里时回到列表第一项。
 * @param {{ raw?: string|null, defaultTimelineKind?: string, defaultEntrySeriesId?: number|null, tabKeys?: string[] }} input
 */
export function resolveTimelineTabKey(input = {}) {
  const keys = input.tabKeys || [];
  let key = null;
  const raw = input.raw;
  if (raw == null || raw === '') {
    if (input.defaultTimelineKind === 'orchard') key = ORCHARD_LOG_TAB_KEY;
    else if (input.defaultEntrySeriesId == null) key = CHRONOLOGICAL_ENTRY_SERIES_KEY;
    else key = String(input.defaultEntrySeriesId);
  } else if (raw === ORCHARD_LOG_TAB_KEY) {
    key = ORCHARD_LOG_TAB_KEY;
  } else {
    const normalized = normalizeEntrySeriesId(raw);
    if (normalized == null) key = CHRONOLOGICAL_ENTRY_SERIES_KEY;
    else if (!Number.isNaN(normalized)) key = String(normalized);
  }
  if (key && keys.includes(key)) return key;
  return keys[0] || CHRONOLOGICAL_ENTRY_SERIES_KEY;
}

/**
 * 访客可见系列：编年历 + 至少有一条可见条目的自定义系列。
 * @param {Array<{ entrySeriesId?: number|null }>} visibleEntries
 * @param {Array<{ id: number, name: string, sortOrder?: number }>} customSeries
 * @param {boolean} isOwner
 */
export function buildVisibleEntrySeriesList(visibleEntries, customSeries, isOwner) {
  if (isOwner) {
    return buildEntrySeriesSwitcherList(customSeries);
  }
  const usedIds = new Set();
  for (const entry of visibleEntries || []) {
    const sid = entry?.entrySeriesId ?? null;
    if (sid != null) usedIds.add(Number(sid));
  }
  const filteredCustom = (customSeries || []).filter((row) => usedIds.has(Number(row.id)));
  return buildEntrySeriesSwitcherList(filteredCustom);
}
