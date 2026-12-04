/**
 * 果树日志：当前地区、当前月份的施肥方案卡 → PNG 下载。
 * 出图走与分享海报相同的 html2canvas。
 */

import { orchardMonthSeason } from '@shared/utils/lifeResumeOrchard.js';
import { captureSharePosterElementToBlob } from '@/utils/entrySharePosterCapture.js';

const CARD_WIDTH_PX = 750;
const FONT_FAMILY = '"JYHPHS","Microsoft YaHei","PingFang SC",Arial,sans-serif';
const jyhphsFontUrl = '/fonts/JYHPHS.woff2';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fieldLine(label, value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return `<div style="margin-top:10px;font-size:26px;line-height:1.55;color:#334155;white-space:pre-wrap;word-break:break-word;"><span style="color:#64748b;">${label}</span>${escapeHtml(text)}</div>`;
}

function treeBlock(tree) {
  const plan = String(tree.plan ?? '').trim();
  const planHtml = plan
    ? `<div style="margin-top:8px;font-size:28px;line-height:1.6;color:#0f172a;white-space:pre-wrap;word-break:break-word;">${escapeHtml(plan)}</div>`
    : `<div style="margin-top:8px;font-size:28px;line-height:1.6;color:#94a3b8;">本月还没写</div>`;
  return `
    <div style="margin-top:28px;padding-top:24px;border-top:1px solid #e2e8f0;">
      <div style="font-size:34px;font-weight:700;line-height:1.35;color:#0f172a;">${escapeHtml(tree.name)}</div>
      ${fieldLine('数量　', tree.quantity)}
      ${fieldLine('大小　', tree.sizeText)}
      ${fieldLine('备注　', tree.note)}
      <div style="margin-top:16px;font-size:22px;color:#6366f1;">本月方案</div>
      ${planHtml}
    </div>
  `;
}

function safeFilename(regionName, year, month) {
  const region = String(regionName || '果树').replace(/[\\/:*?"<>|]/g, '').trim() || '果树';
  return `${region}-${year}年${month}月施肥方案.png`;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function renderCardBlob({ regionName, year, month, trees }) {
  const season = orchardMonthSeason(month);
  const seasonLabel = season ? ` · ${season}` : '';
  const root = document.createElement('div');
  root.style.position = 'fixed';
  root.style.left = '-10000px';
  root.style.top = '0';
  root.style.width = `${CARD_WIDTH_PX}px`;
  root.style.boxSizing = 'border-box';
  root.style.pointerEvents = 'none';
  root.style.fontFamily = FONT_FAMILY;
  root.style.color = '#0f172a';
  root.innerHTML = `
    <style>
      @font-face {
        font-family: 'JYHPHS';
        src: url('${jyhphsFontUrl}') format('woff2');
        font-weight: normal;
        font-style: normal;
        font-display: block;
        unicode-range: U+0000-005B, U+005D-10FFFF;
      }
    </style>
    <div data-orchard-month-card style="box-sizing:border-box;width:${CARD_WIDTH_PX}px;padding:40px 36px 36px;background:#ffffff;">
      <div style="font-size:22px;color:#6366f1;letter-spacing:0.08em;">果树日志</div>
      <div style="margin-top:12px;font-size:40px;font-weight:700;line-height:1.3;">${escapeHtml(regionName)}</div>
      <div style="margin-top:8px;font-size:28px;color:#475569;">${year}年${month}月${seasonLabel}</div>
      ${trees.map(treeBlock).join('')}
    </div>
  `;
  document.body.appendChild(root);
  try {
    if (document.fonts?.load) {
      try {
        await document.fonts.load('28px JYHPHS');
      } catch {
        /* 站点字体没载上时，html2canvas 会用后面的系统字体 */
      }
    }
    if (document.fonts?.ready) await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const card = root.querySelector('[data-orchard-month-card]');
    if (!card) throw new Error('施肥方案图没有生成');
    const height = Math.round(card.scrollHeight);
    if (!height) throw new Error('施肥方案图没有生成');
    card.style.height = `${height}px`;
    return await captureSharePosterElementToBlob(card, {
      backgroundColor: '#ffffff',
      scale: 2,
      targetWidth: CARD_WIDTH_PX,
      targetHeight: height,
    });
  } finally {
    root.remove();
  }
}

export async function downloadOrchardMonthPlanCard({ regionName, year, month, trees }) {
  if (!Array.isArray(trees) || !trees.length) {
    throw new Error('这个地区还没有果树');
  }
  const blob = await renderCardBlob({ regionName, year, month, trees });
  triggerDownload(blob, safeFilename(regionName, year, month));
}
