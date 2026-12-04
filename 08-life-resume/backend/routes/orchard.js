/**
 * Orchard log routes — /api/life-resume/orchard
 */

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  OrchardServiceError,
  createRegion,
  updateRegion,
  deleteRegion,
  createTree,
  updateTree,
  deleteTree,
  setFertilizerDate,
  setMonthPlan,
  syncMonthPlans,
} = require('../services/lifeOrchardService');

const router = express.Router();

function handleError(res, err) {
  if (err instanceof OrchardServiceError) {
    return res.status(err.status).json({
      success: false,
      error: err.message,
      code: err.code,
    });
  }
  console.error('[life-resume/orchard]', err);
  return res.status(500).json({ success: false, error: '服务器内部错误' });
}

function bodyOf(req) {
  return req.body && typeof req.body === 'object' ? req.body : {};
}

router.post('/regions', requireAuth, async (req, res) => {
  try {
    const data = await createRegion(req.player.sub, bodyOf(req));
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.put('/regions/:id', requireAuth, async (req, res) => {
  try {
    const data = await updateRegion(req.player.sub, req.params.id, bodyOf(req));
    return res.json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.delete('/regions/:id', requireAuth, async (req, res) => {
  try {
    const data = await deleteRegion(req.player.sub, req.params.id);
    return res.json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/trees', requireAuth, async (req, res) => {
  try {
    const data = await createTree(req.player.sub, bodyOf(req));
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.put('/trees/:id/fertilizer-plan', requireAuth, async (req, res) => {
  try {
    const data = await setMonthPlan(req.player.sub, req.params.id, bodyOf(req));
    return res.json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.put('/trees/:id/fertilizer-date', requireAuth, async (req, res) => {
  try {
    const data = await setFertilizerDate(req.player.sub, req.params.id, bodyOf(req));
    return res.json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/trees/:id/sync-fertilizer-plans', requireAuth, async (req, res) => {
  try {
    const data = await syncMonthPlans(req.player.sub, req.params.id);
    return res.json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.put('/trees/:id', requireAuth, async (req, res) => {
  try {
    const data = await updateTree(req.player.sub, req.params.id, bodyOf(req));
    return res.json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

router.delete('/trees/:id', requireAuth, async (req, res) => {
  try {
    const data = await deleteTree(req.player.sub, req.params.id);
    return res.json({ success: true, data });
  } catch (err) {
    return handleError(res, err);
  }
});

module.exports = router;
