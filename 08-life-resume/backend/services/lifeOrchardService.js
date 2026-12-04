/**
 * 果树日志：地区、果树、每月施肥方案、施肥日期。公开，不按片段权限过滤。
 */

const { query, transaction, pool } = require('../database/connection');
const { validateAccountIdFormat } = require('../../shared/utils/lifeResumeUsername.cjs');
const {
  ORCHARD_REGIONS_MAX,
  ORCHARD_TREES_PER_REGION_MAX,
  ORCHARD_FERTILIZER_DATES_MAX,
  validateOrchardRegionName,
  validateOrchardTreeInput,
  validateOrchardMonthPlan,
  validateFertilizerDate,
} = require('../../shared/utils/lifeResumeOrchard.cjs');

const TREE_COLUMNS = 'id, region_id, name, quantity, size_text, note, sort_order';

class OrchardServiceError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'OrchardServiceError';
    this.code = code;
    this.status = status;
  }
}

function throwValidation(result) {
  throw new OrchardServiceError(result.code, result.error, 400);
}

function parsePositiveId(raw, message) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new OrchardServiceError('ORCHARD_NOT_FOUND', message, 404);
  }
  return id;
}

async function assertOrchardEditable(accountId) {
  const id = String(accountId || '').trim().toUpperCase();
  if (!validateAccountIdFormat(id)) {
    throw new OrchardServiceError('INVALID_ACCOUNT_ID', '账号 ID 格式无效', 400);
  }
  const rows = await query(
    'SELECT profile_status, orchard_log_enabled FROM life_profiles WHERE account_id = ? LIMIT 1',
    [id]
  );
  const row = rows[0];
  if (!row) {
    throw new OrchardServiceError('PROFILE_NOT_AVAILABLE', '页面不存在或暂无内容', 404);
  }
  if (row.profile_status === 'deactivated') {
    throw new OrchardServiceError('PROFILE_DEACTIVATED', '账号处于注销冷静期，无法修改果树日志', 403);
  }
  if (Number(row.orchard_log_enabled) !== 1) {
    throw new OrchardServiceError('ORCHARD_LOG_DISABLED', '请先在设置里打开果树日志', 400);
  }
  return id;
}

function formatTree(row, fertilizedOn, fertilizerPlans) {
  return {
    id: Number(row.id),
    regionId: Number(row.region_id),
    name: row.name,
    quantity: row.quantity == null ? null : Number(row.quantity),
    sizeText: row.size_text || null,
    note: row.note || null,
    sortOrder: Number(row.sort_order),
    fertilizerPlans: fertilizerPlans || [],
    fertilizedOn: fertilizedOn || [],
  };
}

function formatRegion(row, trees) {
  return {
    id: Number(row.id),
    name: row.name,
    sortOrder: Number(row.sort_order),
    trees: trees || [],
  };
}

async function listFertilizerDatesByTree(accountId) {
  const rows = await query(
    `SELECT d.tree_id, DATE_FORMAT(d.fertilized_on, '%Y-%m-%d') AS fertilized_on
     FROM life_orchard_fertilizer_dates d
     INNER JOIN life_orchard_trees t ON t.id = d.tree_id
     WHERE t.account_id = ?
     ORDER BY d.fertilized_on ASC`,
    [accountId]
  );
  const byTree = new Map();
  for (const row of rows) {
    const treeId = Number(row.tree_id);
    const list = byTree.get(treeId) || [];
    list.push(row.fertilized_on);
    byTree.set(treeId, list);
  }
  return byTree;
}

async function listMonthPlansByTree(accountId) {
  const rows = await query(
    `SELECT p.tree_id, p.month, p.plan_text
     FROM life_orchard_month_plans p
     INNER JOIN life_orchard_trees t ON t.id = p.tree_id
     WHERE t.account_id = ?
     ORDER BY p.month ASC`,
    [accountId]
  );
  const byTree = new Map();
  for (const row of rows) {
    const treeId = Number(row.tree_id);
    const list = byTree.get(treeId) || [];
    list.push({ month: Number(row.month), plan: row.plan_text });
    byTree.set(treeId, list);
  }
  return byTree;
}

async function listOrchardLog(accountId) {
  const id = String(accountId || '').trim().toUpperCase();
  const regions = await query(
    `SELECT id, name, sort_order
     FROM life_orchard_regions
     WHERE account_id = ?
     ORDER BY sort_order ASC, id ASC`,
    [id]
  );
  const trees = await query(
    `SELECT ${TREE_COLUMNS}
     FROM life_orchard_trees
     WHERE account_id = ?
     ORDER BY sort_order ASC, id ASC`,
    [id]
  );
  const dates = await listFertilizerDatesByTree(id);
  const plans = await listMonthPlansByTree(id);
  const treesByRegion = new Map();
  for (const row of trees) {
    const treeId = Number(row.id);
    const regionId = Number(row.region_id);
    const list = treesByRegion.get(regionId) || [];
    list.push(formatTree(row, dates.get(treeId) || [], plans.get(treeId) || []));
    treesByRegion.set(regionId, list);
  }
  return {
    regions: regions.map((row) => formatRegion(row, treesByRegion.get(Number(row.id)) || [])),
  };
}

async function getPublicOrchardLog(profileRow) {
  if (!profileRow || Number(profileRow.orchard_log_enabled) !== 1) return null;
  return listOrchardLog(profileRow.account_id);
}

async function findOwnedRegion(accountId, regionId) {
  const rows = await query(
    'SELECT id, name, sort_order FROM life_orchard_regions WHERE id = ? AND account_id = ? LIMIT 1',
    [regionId, accountId]
  );
  if (!rows[0]) throw new OrchardServiceError('ORCHARD_NOT_FOUND', '地区不存在', 404);
  return rows[0];
}

async function findOwnedTree(accountId, treeId) {
  const rows = await query(
    `SELECT ${TREE_COLUMNS}
     FROM life_orchard_trees WHERE id = ? AND account_id = ? LIMIT 1`,
    [treeId, accountId]
  );
  if (!rows[0]) throw new OrchardServiceError('ORCHARD_NOT_FOUND', '果树不存在', 404);
  return rows[0];
}

async function datesForTree(treeId) {
  const rows = await query(
    `SELECT DATE_FORMAT(fertilized_on, '%Y-%m-%d') AS fertilized_on
     FROM life_orchard_fertilizer_dates
     WHERE tree_id = ?
     ORDER BY fertilized_on ASC`,
    [treeId]
  );
  return rows.map((row) => row.fertilized_on);
}

async function plansForTree(treeId) {
  const rows = await query(
    `SELECT month, plan_text
     FROM life_orchard_month_plans
     WHERE tree_id = ?
     ORDER BY month ASC`,
    [treeId]
  );
  return rows.map((row) => ({ month: Number(row.month), plan: row.plan_text }));
}

async function presentTree(accountId, treeId) {
  const row = await findOwnedTree(accountId, treeId);
  return formatTree(row, await datesForTree(treeId), await plansForTree(treeId));
}

function duplicateMessage(error, fallback) {
  if (error && error.code === 'ER_DUP_ENTRY') {
    throw new OrchardServiceError('ORCHARD_NAME_TAKEN', fallback, 400);
  }
  throw error;
}

async function createRegion(accountId, input = {}) {
  const id = await assertOrchardEditable(accountId);
  const nameCheck = validateOrchardRegionName(input.name);
  if (!nameCheck.ok) throwValidation(nameCheck);
  const counts = await query(
    'SELECT COUNT(*) AS c, COALESCE(MAX(sort_order), -1) AS max_sort FROM life_orchard_regions WHERE account_id = ?',
    [id]
  );
  if (Number(counts[0]?.c || 0) >= ORCHARD_REGIONS_MAX) {
    throw new OrchardServiceError('ORCHARD_LIMIT', `地区最多 ${ORCHARD_REGIONS_MAX} 个`, 400);
  }
  const sortOrder = Number(counts[0]?.max_sort ?? -1) + 1;
  let regionId;
  try {
    const [result] = await pool.execute(
      'INSERT INTO life_orchard_regions (account_id, name, sort_order) VALUES (?, ?, ?)',
      [id, nameCheck.value, sortOrder]
    );
    regionId = result.insertId;
  } catch (error) {
    duplicateMessage(error, '已有同名地区');
  }
  const row = await findOwnedRegion(id, regionId);
  return formatRegion(row, []);
}

async function updateRegion(accountId, rawRegionId, input = {}) {
  const id = await assertOrchardEditable(accountId);
  const regionId = parsePositiveId(rawRegionId, '地区不存在');
  await findOwnedRegion(id, regionId);
  const nameCheck = validateOrchardRegionName(input.name);
  if (!nameCheck.ok) throwValidation(nameCheck);
  try {
    await query('UPDATE life_orchard_regions SET name = ? WHERE id = ? AND account_id = ?', [
      nameCheck.value,
      regionId,
      id,
    ]);
  } catch (error) {
    duplicateMessage(error, '已有同名地区');
  }
  const row = await findOwnedRegion(id, regionId);
  const trees = await query(
    `SELECT ${TREE_COLUMNS}
     FROM life_orchard_trees WHERE region_id = ? AND account_id = ? ORDER BY sort_order ASC, id ASC`,
    [regionId, id]
  );
  const dates = await listFertilizerDatesByTree(id);
  const plans = await listMonthPlansByTree(id);
  return formatRegion(
    row,
    trees.map((tree) => {
      const treeId = Number(tree.id);
      return formatTree(tree, dates.get(treeId) || [], plans.get(treeId) || []);
    })
  );
}

async function deleteRegion(accountId, rawRegionId) {
  const id = await assertOrchardEditable(accountId);
  const regionId = parsePositiveId(rawRegionId, '地区不存在');
  await findOwnedRegion(id, regionId);
  await query('DELETE FROM life_orchard_regions WHERE id = ? AND account_id = ?', [regionId, id]);
  return { deleted: true, id: regionId };
}

async function createTree(accountId, input = {}) {
  const id = await assertOrchardEditable(accountId);
  const regionId = parsePositiveId(input.regionId, '地区不存在');
  await findOwnedRegion(id, regionId);
  const treeInput = validateOrchardTreeInput(input);
  if (!treeInput.ok) throwValidation(treeInput);
  const counts = await query(
    'SELECT COUNT(*) AS c, COALESCE(MAX(sort_order), -1) AS max_sort FROM life_orchard_trees WHERE region_id = ? AND account_id = ?',
    [regionId, id]
  );
  if (Number(counts[0]?.c || 0) >= ORCHARD_TREES_PER_REGION_MAX) {
    throw new OrchardServiceError(
      'ORCHARD_LIMIT',
      `每个地区最多 ${ORCHARD_TREES_PER_REGION_MAX} 棵果树`,
      400
    );
  }
  const sortOrder = Number(counts[0]?.max_sort ?? -1) + 1;
  const value = treeInput.value;
  let treeId;
  try {
    const [result] = await pool.execute(
      `INSERT INTO life_orchard_trees
        (account_id, region_id, name, quantity, size_text, note, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, regionId, value.name, value.quantity, value.sizeText, value.note, sortOrder]
    );
    treeId = result.insertId;
  } catch (error) {
    duplicateMessage(error, '这个地区已有同名果树');
  }
  return presentTree(id, treeId);
}

async function updateTree(accountId, rawTreeId, input = {}) {
  const id = await assertOrchardEditable(accountId);
  const treeId = parsePositiveId(rawTreeId, '果树不存在');
  await findOwnedTree(id, treeId);
  const required = ['name', 'quantity', 'sizeText', 'note'];
  if (required.some((key) => !Object.prototype.hasOwnProperty.call(input, key))) {
    throw new OrchardServiceError('INVALID_ORCHARD_TREE', '果树内容不完整', 400);
  }
  const treeInput = validateOrchardTreeInput(input);
  if (!treeInput.ok) throwValidation(treeInput);
  const value = treeInput.value;
  try {
    await query(
      `UPDATE life_orchard_trees
       SET name = ?, quantity = ?, size_text = ?, note = ?
       WHERE id = ? AND account_id = ?`,
      [value.name, value.quantity, value.sizeText, value.note, treeId, id]
    );
  } catch (error) {
    duplicateMessage(error, '这个地区已有同名果树');
  }
  return presentTree(id, treeId);
}

async function deleteTree(accountId, rawTreeId) {
  const id = await assertOrchardEditable(accountId);
  const treeId = parsePositiveId(rawTreeId, '果树不存在');
  await findOwnedTree(id, treeId);
  await query('DELETE FROM life_orchard_trees WHERE id = ? AND account_id = ?', [treeId, id]);
  return { deleted: true, id: treeId };
}

async function setFertilizerDate(accountId, rawTreeId, input = {}) {
  const id = await assertOrchardEditable(accountId);
  const treeId = parsePositiveId(rawTreeId, '果树不存在');
  await findOwnedTree(id, treeId);
  const dateCheck = validateFertilizerDate(input.fertilizedOn);
  if (!dateCheck.ok) throwValidation(dateCheck);
  if (input.marked !== true && input.marked !== false) {
    throw new OrchardServiceError('INVALID_FERTILIZER_DATE', '请说明这一天是记上还是取消', 400);
  }
  const marked = input.marked === true;
  const fertilizedOn = dateCheck.value;
  await transaction(async (conn) => {
    const [locked] = await conn.execute(
      'SELECT id FROM life_orchard_trees WHERE id = ? AND account_id = ? FOR UPDATE',
      [treeId, id]
    );
    if (!locked.length) {
      throw new OrchardServiceError('ORCHARD_NOT_FOUND', '果树不存在', 404);
    }
    const [existing] = await conn.execute(
      'SELECT 1 AS ok FROM life_orchard_fertilizer_dates WHERE tree_id = ? AND fertilized_on = ? LIMIT 1',
      [treeId, fertilizedOn]
    );
    if (marked && !existing.length) {
      const [counts] = await conn.execute(
        'SELECT COUNT(*) AS c FROM life_orchard_fertilizer_dates WHERE tree_id = ?',
        [treeId]
      );
      if (Number(counts[0]?.c || 0) >= ORCHARD_FERTILIZER_DATES_MAX) {
        throw new OrchardServiceError(
          'ORCHARD_LIMIT',
          `一棵果树最多记录 ${ORCHARD_FERTILIZER_DATES_MAX} 个施肥日期`,
          400
        );
      }
      await conn.execute(
        'INSERT INTO life_orchard_fertilizer_dates (tree_id, fertilized_on) VALUES (?, ?)',
        [treeId, fertilizedOn]
      );
    } else if (!marked && existing.length) {
      await conn.execute(
        'DELETE FROM life_orchard_fertilizer_dates WHERE tree_id = ? AND fertilized_on = ?',
        [treeId, fertilizedOn]
      );
    }
  });
  return presentTree(id, treeId);
}

async function setMonthPlan(accountId, rawTreeId, input = {}) {
  const id = await assertOrchardEditable(accountId);
  const treeId = parsePositiveId(rawTreeId, '果树不存在');
  await findOwnedTree(id, treeId);
  const planCheck = validateOrchardMonthPlan(input);
  if (!planCheck.ok) throwValidation(planCheck);
  const { month, plan } = planCheck.value;
  try {
    if (plan == null) {
      await query('DELETE FROM life_orchard_month_plans WHERE tree_id = ? AND month = ?', [treeId, month]);
    } else {
      await query(
        `INSERT INTO life_orchard_month_plans (tree_id, month, plan_text)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE plan_text = ?`,
        [treeId, month, plan, plan]
      );
    }
  } catch (error) {
    if (error && (error.code === 'ER_NO_REFERENCED_ROW_2' || error.code === 'ER_NO_REFERENCED_ROW')) {
      throw new OrchardServiceError('ORCHARD_NOT_FOUND', '果树不存在', 404);
    }
    throw error;
  }
  return presentTree(id, treeId);
}

async function syncMonthPlans(accountId, rawTreeId) {
  const id = await assertOrchardEditable(accountId);
  const treeId = parsePositiveId(rawTreeId, '果树不存在');
  await findOwnedTree(id, treeId);
  const targetIds = await transaction(async (conn) => {
    const [locked] = await conn.execute(
      'SELECT id, name, region_id FROM life_orchard_trees WHERE id = ? AND account_id = ? FOR UPDATE',
      [treeId, id]
    );
    if (!locked.length) {
      throw new OrchardServiceError('ORCHARD_NOT_FOUND', '果树不存在', 404);
    }
    const [targets] = await conn.execute(
      `SELECT id FROM life_orchard_trees
       WHERE account_id = ? AND name = ? AND region_id <> ?
       ORDER BY id ASC
       FOR UPDATE`,
      [id, locked[0].name, locked[0].region_id]
    );
    if (!targets.length) {
      throw new OrchardServiceError('ORCHARD_SYNC_NONE', '其他地区没有同名果树', 400);
    }
    const [plans] = await conn.execute(
      'SELECT month, plan_text FROM life_orchard_month_plans WHERE tree_id = ? ORDER BY month ASC',
      [treeId]
    );
    const ids = [];
    for (const target of targets) {
      await conn.execute('DELETE FROM life_orchard_month_plans WHERE tree_id = ?', [target.id]);
      for (const plan of plans) {
        await conn.execute(
          'INSERT INTO life_orchard_month_plans (tree_id, month, plan_text) VALUES (?, ?, ?)',
          [target.id, plan.month, plan.plan_text]
        );
      }
      ids.push(Number(target.id));
    }
    return ids;
  });
  const trees = [];
  for (const targetId of targetIds) {
    trees.push(await presentTree(id, targetId));
  }
  return { trees };
}

module.exports = {
  OrchardServiceError,
  getPublicOrchardLog,
  createRegion,
  updateRegion,
  deleteRegion,
  createTree,
  updateTree,
  deleteTree,
  setFertilizerDate,
  setMonthPlan,
  syncMonthPlans,
};
