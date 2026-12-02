import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ORCHARD_FERTILIZER_YEAR_MAX,
  ORCHARD_FERTILIZER_YEAR_MIN,
  buildMonthCells,
  orchardMonthSeason,
  validateOrchardMonthPlan,
} from '@shared/utils/lifeResumeOrchard.js';
import { formatLifeResumeError } from '@/utils/lifeResumeErrors';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const HOLD_MS = 500;
const HOLD_MOVE_PX = 10;

function initialYear(fertilizedOn) {
  const years = (fertilizedOn || [])
    .map((value) => Number(String(value).slice(0, 4)))
    .filter((year) => Number.isInteger(year));
  if (!years.length) return new Date().getFullYear();
  return Math.max(...years);
}

export default function OrchardCalendar({
  fertilizedOn,
  fertilizerPlans,
  readOnly,
  pendingDate,
  onToggle,
  onSavePlan,
}) {
  const marked = useMemo(() => new Set(fertilizedOn || []), [fertilizedOn]);
  const planByMonth = useMemo(() => {
    const map = new Map();
    for (const item of fertilizerPlans || []) {
      const month = Number(item?.month);
      if (month >= 1 && month <= 12 && item?.plan) map.set(month, item.plan);
    }
    return map;
  }, [fertilizerPlans]);
  const [year, setYear] = useState(() => initialYear(fertilizedOn));
  const [editingMonth, setEditingMonth] = useState(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const shownYear = Math.min(
    ORCHARD_FERTILIZER_YEAR_MAX,
    Math.max(ORCHARD_FERTILIZER_YEAR_MIN, year)
  );

  const openEditor = (month) => {
    if (readOnly) return;
    setEditingMonth(month);
    setDraft(planByMonth.get(month) || '');
    setEditError('');
  };

  const closeEditor = () => {
    if (saving) return;
    setEditingMonth(null);
  };

  const saveEditor = async () => {
    const parsed = validateOrchardMonthPlan({ month: editingMonth, plan: draft });
    if (!parsed.ok) {
      setEditError(parsed.error);
      return;
    }
    if (!onSavePlan) return;
    setSaving(true);
    setEditError('');
    try {
      await onSavePlan(parsed.value.month, parsed.value.plan);
      setEditingMonth(null);
    } catch (error) {
      setEditError(formatLifeResumeError(error));
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (editingMonth == null) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !saving) setEditingMonth(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editingMonth, saving]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="px-2 py-1 text-sm text-slate-600 disabled:opacity-40"
          disabled={shownYear <= ORCHARD_FERTILIZER_YEAR_MIN}
          onClick={() => setYear(shownYear - 1)}
        >
          上一年
        </button>
        <p className="text-sm font-medium text-slate-800">{shownYear} 年</p>
        <button
          type="button"
          className="px-2 py-1 text-sm text-slate-600 disabled:opacity-40"
          disabled={shownYear >= ORCHARD_FERTILIZER_YEAR_MAX}
          onClick={() => setYear(shownYear + 1)}
        >
          下一年
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
          <MonthGrid
            key={month}
            year={shownYear}
            month={month}
            plan={planByMonth.get(month) || ''}
            marked={marked}
            readOnly={readOnly}
            pendingDate={pendingDate}
            onToggle={onToggle}
            onEdit={() => openEditor(month)}
          />
        ))}
      </div>
      {editingMonth != null && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/40"
            aria-label="关闭"
            onClick={closeEditor}
          />
          <form
            role="dialog"
            aria-label={`${editingMonth}月施肥方案`}
            className="relative w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              saveEditor();
            }}
          >
            <h3 className="text-base font-semibold text-slate-900">
              {editingMonth}月施肥方案 · {orchardMonthSeason(editingMonth)}
            </h3>
            <p className="text-sm text-slate-500">这一月的方案每年都一样。留空再保存，就是清掉这一月。</p>
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              rows={5}
              value={draft}
              autoFocus
              onChange={(event) => setDraft(event.target.value)}
            />
            {editError && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {editError}
              </p>
            )}
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-lg bg-indigo-600 text-white py-2.5 text-sm disabled:opacity-50"
              >
                保存
              </button>
              <button
                type="button"
                disabled={saving}
                className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm text-slate-700 disabled:opacity-50"
                onClick={closeEditor}
              >
                取消
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MonthGrid({ year, month, plan, marked, readOnly, pendingDate, onToggle, onEdit }) {
  const cells = buildMonthCells(year, month);
  return (
    <div className="rounded-xl border border-slate-100 p-2">
      <MonthHeading
        month={month}
        season={orchardMonthSeason(month)}
        plan={plan}
        readOnly={readOnly}
        onEdit={onEdit}
      />
      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-slate-400 mb-0.5">
        {WEEKDAYS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((cell, index) => {
          if (!cell) return <span key={`empty-${index}`} className="h-7" />;
          const active = marked.has(cell.fertilizedOn);
          const pending = pendingDate === cell.fertilizedOn;
          return (
            <button
              key={cell.fertilizedOn}
              type="button"
              disabled={readOnly || pending}
              aria-pressed={active}
              title={cell.fertilizedOn}
              className={[
                'h-7 rounded text-xs',
                active ? 'bg-indigo-600 text-white' : 'text-slate-700',
                !active && !readOnly ? 'hover:bg-slate-100' : '',
                readOnly ? 'cursor-default' : '',
                pending ? 'opacity-50' : '',
              ].join(' ')}
              onClick={() => onToggle?.(cell.fertilizedOn, !active)}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MonthHeading({ month, season, plan, readOnly, onEdit }) {
  const wrapRef = useRef(null);
  const holdTimer = useRef(null);
  const blockClick = useRef(false);
  const startPoint = useRef(null);
  const lastTouchAt = useRef(0);
  const [hoverTip, setHoverTip] = useState(false);
  const [holdTip, setHoldTip] = useState(false);
  const showTip = Boolean(plan) && (hoverTip || holdTip);

  const clearHold = () => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    startPoint.current = null;
  };

  useEffect(() => () => clearHold(), []);

  useEffect(() => {
    if (!holdTip) return undefined;
    const close = (event) => {
      if (wrapRef.current && wrapRef.current.contains(event.target)) return;
      setHoldTip(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setHoldTip(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [holdTip]);

  if (!plan && readOnly) {
    return (
      <p className="mb-1 text-xs font-medium text-slate-500">
        {month} 月
        <span className="ml-1 text-[11px] font-normal text-slate-400">{season}</span>
      </p>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="relative mb-1"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse' || !plan) return;
        if (Date.now() - lastTouchAt.current < 800) return;
        setHoverTip(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'mouse') return;
        setHoverTip(false);
      }}
    >
      <button
        type="button"
        className={[
          'text-xs font-medium touch-manipulation select-none',
          plan ? 'text-indigo-700 underline decoration-dotted underline-offset-2' : 'text-slate-500',
        ].join(' ')}
        style={{ WebkitTouchCallout: 'none' }}
        aria-label={readOnly ? `${month}月施肥方案，${season}` : `填写${month}月施肥方案，${season}`}
        aria-expanded={showTip}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' || !plan) return;
          lastTouchAt.current = Date.now();
          clearHold();
          startPoint.current = { x: event.clientX, y: event.clientY };
          holdTimer.current = setTimeout(() => {
            holdTimer.current = null;
            blockClick.current = true;
            setHoldTip(true);
            setTimeout(() => {
              blockClick.current = false;
            }, 800);
          }, HOLD_MS);
        }}
        onPointerMove={(event) => {
          if (!holdTimer.current || !startPoint.current) return;
          const dx = event.clientX - startPoint.current.x;
          const dy = event.clientY - startPoint.current.y;
          if (dx * dx + dy * dy > HOLD_MOVE_PX * HOLD_MOVE_PX) clearHold();
        }}
        onPointerUp={clearHold}
        onPointerCancel={clearHold}
        onContextMenu={(event) => event.preventDefault()}
        onClick={() => {
          if (blockClick.current) {
            blockClick.current = false;
            return;
          }
          if (readOnly) {
            setHoldTip(false);
            return;
          }
          setHoverTip(false);
          setHoldTip(false);
          onEdit();
        }}
      >
        {month} 月
      </button>
      <span className="ml-1 text-[11px] font-normal text-slate-400">{season}</span>
      {showTip && (
        <div className="absolute z-20 left-0 right-0 top-full pt-1">
          <div
            role="tooltip"
            className="max-h-40 overflow-y-auto rounded-lg bg-slate-900 px-2 py-1.5 text-left text-xs leading-5 text-white whitespace-pre-wrap shadow-lg"
          >
            {plan}
          </div>
        </div>
      )}
    </div>
  );
}
