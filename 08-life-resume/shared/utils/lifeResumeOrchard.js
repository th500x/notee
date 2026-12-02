/**
 * 08-life-resume 果树日志字段校验与日历格子
 * 须与 lifeResumeOrchard.cjs 同步
 */

import { countGraphemes } from './lifeResumeGraphemeCount.js';

export const ORCHARD_LOG_NAME = '果树日志';
export const ORCHARD_LOG_TAB_KEY = 'orchard';

export const ORCHARD_REGION_NAME_MAX = 16;
export const ORCHARD_TREE_NAME_MAX = 20;
export const ORCHARD_REGIONS_MAX = 20;
export const ORCHARD_TREES_PER_REGION_MAX = 40;
export const ORCHARD_QUANTITY_MAX = 9999;
export const ORCHARD_SIZE_TEXT_MAX = 40;
export const ORCHARD_NOTE_MAX = 200;
export const ORCHARD_FERTILIZER_PLAN_MAX = 1000;
export const ORCHARD_FERTILIZER_DATES_MAX = 730;
export const ORCHARD_FERTILIZER_YEAR_MIN = 1990;
export const ORCHARD_FERTILIZER_YEAR_MAX = 2100;

function fail(code, error) {
  return { ok: false, code, error };
}

function requiredName(raw, max, emptyError, label) {
  const text = String(raw ?? '').trim();
  if (!text) return fail('INVALID_ORCHARD_NAME', emptyError);
  if (countGraphemes(text) > max) {
    return fail('INVALID_ORCHARD_NAME', `${label}不能超过 ${max} 字`);
  }
  return { ok: true, value: text };
}

function optionalText(raw, max, label) {
  if (raw == null) return { ok: true, value: null };
  const text = String(raw).trim();
  if (!text) return { ok: true, value: null };
  if (countGraphemes(text) > max) {
    return fail('INVALID_ORCHARD_TEXT', `${label}不能超过 ${max} 字`);
  }
  return { ok: true, value: text };
}

export function validateOrchardRegionName(raw) {
  return requiredName(raw, ORCHARD_REGION_NAME_MAX, '请填写地区', '地区');
}

export function validateOrchardTreeName(raw) {
  return requiredName(raw, ORCHARD_TREE_NAME_MAX, '请填写果树', '果树');
}

export function validateOrchardQuantity(raw) {
  if (raw == null || raw === '') return { ok: true, value: null };
  if (typeof raw === 'boolean' || typeof raw === 'object') {
    return fail('INVALID_ORCHARD_QUANTITY', '数量须为整数');
  }
  const text = String(raw).trim();
  if (!/^\d+$/.test(text)) return fail('INVALID_ORCHARD_QUANTITY', '数量须为整数');
  const quantity = Number(text);
  if (!Number.isInteger(quantity) || quantity > ORCHARD_QUANTITY_MAX) {
    return fail('INVALID_ORCHARD_QUANTITY', `数量不能超过 ${ORCHARD_QUANTITY_MAX}`);
  }
  return { ok: true, value: quantity };
}

export function validateOrchardSizeText(raw) {
  return optionalText(raw, ORCHARD_SIZE_TEXT_MAX, '大小');
}

export function validateOrchardNote(raw) {
  return optionalText(raw, ORCHARD_NOTE_MAX, '备注');
}

export function validateOrchardFertilizerPlan(raw) {
  return optionalText(raw, ORCHARD_FERTILIZER_PLAN_MAX, '施肥方案');
}

export function validateOrchardMonth(raw) {
  if (typeof raw === 'boolean' || typeof raw === 'object' || raw == null || raw === '') {
    return fail('INVALID_ORCHARD_MONTH', '请选择月份');
  }
  const text = String(raw).trim();
  if (!/^\d+$/.test(text)) return fail('INVALID_ORCHARD_MONTH', '月份须为 1 到 12');
  const month = Number(text);
  if (month < 1 || month > 12) return fail('INVALID_ORCHARD_MONTH', '月份须为 1 到 12');
  return { ok: true, value: month };
}

/** 一月一条，每年相同。plan 为空表示清掉这一月。缺字段不算清空。 */
export function validateOrchardMonthPlan(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return fail('INVALID_ORCHARD_MONTH', '请选择月份');
  }
  if (!Object.prototype.hasOwnProperty.call(input, 'month') || !Object.prototype.hasOwnProperty.call(input, 'plan')) {
    return fail('INVALID_ORCHARD_MONTH', '月份和施肥方案需要一起提交');
  }
  const month = validateOrchardMonth(input.month);
  if (!month.ok) return month;
  const plan = validateOrchardFertilizerPlan(input.plan);
  if (!plan.ok) return plan;
  return { ok: true, value: { month: month.value, plan: plan.value } };
}

export function validateOrchardTreeInput(input = {}) {
  const name = validateOrchardTreeName(input.name);
  if (!name.ok) return name;
  const quantity = validateOrchardQuantity(input.quantity);
  if (!quantity.ok) return quantity;
  const sizeText = validateOrchardSizeText(input.sizeText);
  if (!sizeText.ok) return sizeText;
  const note = validateOrchardNote(input.note);
  if (!note.ok) return note;
  return {
    ok: true,
    value: {
      name: name.value,
      quantity: quantity.value,
      sizeText: sizeText.value,
      note: note.value,
    },
  };
}

export function validateFertilizerDate(raw) {
  const text = String(raw ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return fail('INVALID_FERTILIZER_DATE', '施肥日期格式不正确');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < ORCHARD_FERTILIZER_YEAR_MIN || year > ORCHARD_FERTILIZER_YEAR_MAX) {
    return fail('INVALID_FERTILIZER_DATE', '施肥日期超出可记录的年份');
  }
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return fail('INVALID_FERTILIZER_DATE', '施肥日期不是有效的一天');
  }
  return { ok: true, value: text };
}

/** 泰国传统季节，每年相同。5 月、11 月是旱季与雨季的切换月。 */
export function orchardMonthSeason(month) {
  const value = Number(month);
  if (value === 5 || value === 11) return '旱季/雨季';
  if (value >= 6 && value <= 10) return '雨季';
  if (value === 12 || (value >= 1 && value <= 4)) return '旱季';
  return '';
}

/**
 * 周一为一周的第一天。空位为 null。
 * @returns {Array<{ day: number, fertilizedOn: string } | null>}
 */
export function buildMonthCells(year, month) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [];
  for (let index = 0; index < leading; index += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const fertilizedOn = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ day, fertilizedOn });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
