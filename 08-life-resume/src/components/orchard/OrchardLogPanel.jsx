import { useEffect, useRef, useState } from 'react';
import OrchardCalendar from '@/components/orchard/OrchardCalendar';
import {
  createOrchardRegion,
  createOrchardTree,
  deleteOrchardRegion,
  deleteOrchardTree,
  setOrchardFertilizerDate,
  setOrchardMonthPlan,
  syncOrchardMonthPlans,
  updateOrchardRegion,
  updateOrchardTree,
} from '@/services/lifeResumeApi';
import { formatLifeResumeError } from '@/utils/lifeResumeErrors';
import {
  ORCHARD_REGION_NAME_MAX,
  ORCHARD_TREE_NAME_MAX,
  validateOrchardRegionName,
  validateOrchardTreeInput,
} from '@shared/utils/lifeResumeOrchard.js';
import { downloadOrchardMonthPlanCard } from '@/utils/orchardMonthPlanCard';

function replaceRegion(orchardLog, region) {
  const regions = orchardLog?.regions || [];
  const exists = regions.some((item) => item.id === region.id);
  return {
    regions: exists
      ? regions.map((item) => (item.id === region.id ? region : item))
      : [...regions, region],
  };
}

function removeRegion(orchardLog, regionId) {
  return {
    regions: (orchardLog?.regions || []).filter((region) => region.id !== regionId),
  };
}

function replaceTree(orchardLog, tree) {
  return {
    regions: (orchardLog?.regions || []).map((region) => {
      if (region.id !== tree.regionId) return region;
      const exists = region.trees.some((item) => item.id === tree.id);
      return {
        ...region,
        trees: exists
          ? region.trees.map((item) => (item.id === tree.id ? tree : item))
          : [...region.trees, tree],
      };
    }),
  };
}

function removeTree(orchardLog, treeId) {
  return {
    regions: (orchardLog?.regions || []).map((region) => ({
      ...region,
      trees: region.trees.filter((tree) => tree.id !== treeId),
    })),
  };
}

function treeDraftFrom(tree) {
  return {
    name: tree.name || '',
    quantity: tree.quantity == null ? '' : String(tree.quantity),
    sizeText: tree.sizeText || '',
    note: tree.note || '',
  };
}

export default function OrchardLogPanel({ orchardLog, canEdit, onChange }) {
  const regions = orchardLog?.regions || [];
  const [selectedId, setSelectedId] = useState(null);
  const [regionName, setRegionName] = useState('');
  const [newRegionName, setNewRegionName] = useState('');
  const [newTreeName, setNewTreeName] = useState('');
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [pendingDate, setPendingDate] = useState('');
  const dateChain = useRef(Promise.resolve());
  const pendingKeyRef = useRef('');

  const selected = regions.find((region) => region.id === selectedId) || null;

  useEffect(() => {
    if (!regions.length) {
      setSelectedId(null);
      return;
    }
    if (!regions.some((region) => region.id === selectedId)) {
      setSelectedId(regions[0].id);
    }
  }, [regions, selectedId]);

  useEffect(() => {
    setRegionName(selected?.name || '');
  }, [selected?.id, selected?.name]);

  useEffect(() => {
    setNotice('');
  }, [selected?.id]);

  const run = async (key, action) => {
    setError('');
    setBusyKey(key);
    try {
      await action();
    } catch (err) {
      setError(formatLifeResumeError(err));
    } finally {
      setBusyKey('');
    }
  };

  const addRegion = () => {
    const nameCheck = validateOrchardRegionName(newRegionName);
    if (!nameCheck.ok) {
      setError(nameCheck.error);
      return;
    }
    run('new-region', async () => {
      const res = await createOrchardRegion(nameCheck.value);
      onChange((current) => replaceRegion(current, res.data));
      setSelectedId(res.data.id);
      setNewRegionName('');
    });
  };

  const saveRegion = () => {
    if (!selected) return;
    const nameCheck = validateOrchardRegionName(regionName);
    if (!nameCheck.ok) {
      setError(nameCheck.error);
      return;
    }
    run(`region-${selected.id}`, async () => {
      const res = await updateOrchardRegion(selected.id, nameCheck.value);
      onChange((current) => ({
        regions: (current?.regions || []).map((region) =>
          region.id === res.data.id ? { ...region, name: res.data.name } : region
        ),
      }));
    });
  };

  const removeSelectedRegion = () => {
    if (!selected) return;
    if (!window.confirm(`删除地区「${selected.name}」后，下面的果树、施肥日期和每月施肥方案都会删掉。确定删除？`)) {
      return;
    }
    run(`region-delete-${selected.id}`, async () => {
      await deleteOrchardRegion(selected.id);
      onChange((current) => removeRegion(current, selected.id));
    });
  };

  const addTree = () => {
    if (!selected) return;
    const nameCheck = validateOrchardTreeInput({ name: newTreeName });
    if (!nameCheck.ok) {
      setError(nameCheck.error);
      return;
    }
    run('new-tree', async () => {
      const res = await createOrchardTree({ regionId: selected.id, name: nameCheck.value.name });
      onChange((current) => replaceTree(current, res.data));
      setNewTreeName('');
    });
  };

  return (
    <section className="space-y-4">
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {regions.map((region) => (
          <button
            key={region.id}
            type="button"
            className={[
              'px-3 py-1.5 rounded-full text-sm border',
              region.id === selected?.id
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-700 border-slate-300',
            ].join(' ')}
            onClick={() => setSelectedId(region.id)}
          >
            {region.name}
          </button>
        ))}
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <input
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={newRegionName}
            maxLength={ORCHARD_REGION_NAME_MAX}
            placeholder="地区，例如庭院"
            onChange={(event) => setNewRegionName(event.target.value)}
          />
          <button
            type="button"
            disabled={busyKey === 'new-region' || !newRegionName.trim()}
            className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-50"
            onClick={addRegion}
          >
            添加地区
          </button>
        </div>
      )}

      {!regions.length && (
        <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-300">
          <p className="text-slate-600">{canEdit ? '先加一个地区，再记下里面的果树' : '还没有果树记录'}</p>
        </div>
      )}

      {selected && canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={regionName}
            maxLength={ORCHARD_REGION_NAME_MAX}
            aria-label="地区名称"
            onChange={(event) => setRegionName(event.target.value)}
          />
          <button
            type="button"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            disabled={busyKey === `region-${selected.id}` || regionName.trim() === selected.name}
            onClick={saveRegion}
          >
            保存地区
          </button>
          <button
            type="button"
            className="px-3 py-2 text-sm text-red-600"
            onClick={removeSelectedRegion}
          >
            删除地区
          </button>
          <button
            type="button"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:opacity-50"
            disabled={busyKey === `month-card-${selected.id}` || !selected.trees.length}
            onClick={() => {
              const now = new Date();
              const month = now.getMonth() + 1;
              const year = now.getFullYear();
              const trees = selected.trees.map((tree) => {
                const draft = drafts[tree.id] || treeDraftFrom(tree);
                const planItem = (tree.fertilizerPlans || []).find((item) => Number(item.month) === month);
                return {
                  name: draft.name.trim() || tree.name,
                  quantity: String(draft.quantity ?? '').trim(),
                  sizeText: String(draft.sizeText ?? '').trim(),
                  note: String(draft.note ?? '').trim(),
                  plan: planItem?.plan ? String(planItem.plan).trim() : '',
                };
              });
              setNotice('');
              run(`month-card-${selected.id}`, () => downloadOrchardMonthPlanCard({
                regionName: selected.name,
                year,
                month,
                trees,
              }));
            }}
          >
            本月施肥方案
          </button>
        </div>
      )}

      {selected && (
        <div className="space-y-4">
          {selected.trees.map((tree) => (
            <TreeCard
              key={tree.id}
              tree={tree}
              canEdit={canEdit}
              draft={drafts[tree.id] || treeDraftFrom(tree)}
              busy={busyKey === `tree-${tree.id}` || busyKey === `sync-${tree.id}`}
              pendingDate={pendingDate.startsWith(`${tree.id}:`) ? pendingDate.slice(String(tree.id).length + 1) : ''}
              onDraft={(next) => setDrafts((current) => ({ ...current, [tree.id]: next }))}
              onSave={() => {
                const draft = drafts[tree.id] || treeDraftFrom(tree);
                const parsed = validateOrchardTreeInput(draft);
                if (!parsed.ok) {
                  setError(parsed.error);
                  return;
                }
                run(`tree-${tree.id}`, async () => {
                  const res = await new Promise((resolve, reject) => {
                    dateChain.current = dateChain.current
                      .catch(() => {})
                      .then(() => updateOrchardTree(tree.id, parsed.value))
                      .then(resolve)
                      .catch(reject);
                  });
                  onChange((current) => replaceTree(current, res.data));
                  setDrafts((current) => {
                    const next = { ...current };
                    delete next[tree.id];
                    return next;
                  });
                });
              }}
              onSync={() => {
                const draft = drafts[tree.id] || treeDraftFrom(tree);
                if (draft.name.trim() !== tree.name) {
                  setNotice('');
                  setError('请先保存这棵果树的名字，再同步施肥方案');
                  return;
                }
                const targets = [];
                for (const region of regions) {
                  if (region.id === tree.regionId) continue;
                  for (const item of region.trees) {
                    if (item.name === tree.name) targets.push(`${region.name}的「${item.name}」`);
                  }
                }
                if (!targets.length) {
                  setNotice('');
                  setError('其他地区没有同名果树');
                  return;
                }
                if (!window.confirm(`把每个月的施肥方案同步到${targets.join('、')}？会按这个日历覆盖，空着的月份也会清掉。`)) {
                  return;
                }
                setNotice('');
                run(`sync-${tree.id}`, async () => {
                  const res = await new Promise((resolve, reject) => {
                    dateChain.current = dateChain.current
                      .catch(() => {})
                      .then(() => syncOrchardMonthPlans(tree.id))
                      .then(resolve)
                      .catch(reject);
                  });
                  const synced = res.data && res.data.trees;
                  if (!Array.isArray(synced) || !synced.length) {
                    throw new Error('其他地区没有同名果树');
                  }
                  onChange((current) => {
                    let next = current;
                    for (const item of synced) next = replaceTree(next, item);
                    return next;
                  });
                  setNotice(`已同步到${targets.join('、')}`);
                });
              }}
              onDelete={() => {
                if (!window.confirm(`删除「${tree.name}」和它的施肥日期、每月施肥方案？`)) return;
                run(`tree-${tree.id}`, async () => {
                  await deleteOrchardTree(tree.id);
                  onChange((current) => removeTree(current, tree.id));
                });
              }}
              onSavePlan={(month, plan) =>
                new Promise((resolve, reject) => {
                  dateChain.current = dateChain.current
                    .catch(() => {})
                    .then(() => setOrchardMonthPlan(tree.id, { month, plan }))
                    .then((res) => {
                      onChange((current) => replaceTree(current, res.data));
                      resolve();
                    })
                    .catch((err) => reject(err));
                })
              }
              onToggleDate={(fertilizedOn, marked) => {
                const key = `${tree.id}:${fertilizedOn}`;
                pendingKeyRef.current = key;
                setPendingDate(key);
                setError('');
                dateChain.current = dateChain.current
                  .catch(() => {})
                  .then(() => setOrchardFertilizerDate(tree.id, { fertilizedOn, marked }))
                  .then((res) => onChange((current) => replaceTree(current, res.data)))
                  .catch((err) => setError(formatLifeResumeError(err)))
                  .finally(() => {
                    if (pendingKeyRef.current === key) setPendingDate('');
                  });
              }}
            />
          ))}

          {!selected.trees.length && (
            <p className="text-sm text-slate-500">这个地区还没有果树</p>
          )}

          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <input
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={newTreeName}
                maxLength={ORCHARD_TREE_NAME_MAX}
                placeholder="果树，例如成年芒果"
                onChange={(event) => setNewTreeName(event.target.value)}
              />
              <button
                type="button"
                disabled={busyKey === 'new-tree' || !newTreeName.trim()}
                className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-50"
                onClick={addTree}
              >
                添加果树
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function TreeCard({
  tree,
  canEdit,
  draft,
  busy,
  pendingDate,
  onDraft,
  onSave,
  onSync,
  onDelete,
  onSavePlan,
  onToggleDate,
}) {
  const setField = (key, value) => onDraft({ ...draft, [key]: value });
  return (
    <article className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
      {canEdit ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-slate-600">
            果树
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              value={draft.name}
              maxLength={ORCHARD_TREE_NAME_MAX}
              onChange={(event) => setField('name', event.target.value)}
            />
          </label>
          <label className="block text-sm text-slate-600">
            数量
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              inputMode="numeric"
              value={draft.quantity}
              onChange={(event) => setField('quantity', event.target.value)}
            />
          </label>
          <label className="block text-sm text-slate-600 sm:col-span-2">
            大小
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              value={draft.sizeText}
              onChange={(event) => setField('sizeText', event.target.value)}
            />
          </label>
          <label className="block text-sm text-slate-600 sm:col-span-2">
            备注
            <textarea
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              rows={2}
              value={draft.note}
              onChange={(event) => setField('note', event.target.value)}
            />
          </label>
        </div>
      ) : (
        <div className="space-y-1 text-sm text-slate-700">
          <h3 className="text-base font-semibold text-slate-900">{tree.name}</h3>
          {tree.quantity != null && <p>数量：{tree.quantity}</p>}
          {tree.sizeText && <p>大小：{tree.sizeText}</p>}
          {tree.note && <p className="whitespace-pre-wrap">备注：{tree.note}</p>}
        </div>
      )}

      <div className="space-y-1">
        <p className="text-sm text-slate-600">施肥日期</p>
        {canEdit ? (
          <>
            <p className="text-xs text-slate-500">点一天记上，再点同一天取消</p>
            <p className="text-xs text-slate-500">
              点月份填写这一月的施肥方案，每年相同。电脑把鼠标移到月份上可看，手机长按可看
            </p>
          </>
        ) : (
          <>
            <p className="text-xs text-slate-500">涂色的日子是施过肥的日期</p>
            <p className="text-xs text-slate-500">有方案的月份，电脑移上去可看，手机长按可看</p>
          </>
        )}
        <OrchardCalendar
          fertilizedOn={tree.fertilizedOn}
          fertilizerPlans={tree.fertilizerPlans}
          readOnly={!canEdit}
          pendingDate={pendingDate}
          onToggle={onToggleDate}
          onSavePlan={onSavePlan}
        />
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy || !draft.name.trim()}
            className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-50"
            onClick={onSave}
          >
            保存这棵果树
          </button>
          <button
            type="button"
            disabled={busy}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:opacity-50"
            onClick={onSync}
          >
            施肥方案同步
          </button>
          <button type="button" className="px-3 py-2 text-sm text-red-600" onClick={onDelete}>
            删除
          </button>
        </div>
      )}
    </article>
  );
}
