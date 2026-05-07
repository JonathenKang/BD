// ─── AI分析模块（聚焦最新周变化 + 加量/减量建议）─────────────

function generateAIAnalysis() {
  const container = document.getElementById('aiAnalysisResult');
  if (!container) return;
  if (filteredData.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:60px;color:#94a3b8;">请先加载数据</div>';
    return;
  }
  container.innerHTML = '<div style="text-align:center;padding:60px;color:#5b9df0;">🤖 正在分析数据...</div>';
  setTimeout(() => { container.innerHTML = buildAIReport(); }, 400);
}

function aiFmt(v) {
  if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1) + 'w';
  return Math.round(v).toLocaleString();
}

function aiGetWeeklyData() {
  const map = {};
  filteredData.forEach(row => {
    const product = normalizeProduct(row['产品名称']) || '未知';
    const subject = extractModelSubject(row['模型名称'] || '') || '-';
    if (subject === '-') return;
    const wInfo = getCustomWeekLabel(row['日期']);
    if (!wInfo) return;
    const combo = product + '|' + subject;
    if (!map[combo]) map[combo] = {};
    if (!map[combo][wInfo.label]) {
      map[combo][wInfo.label] = {
        week: wInfo.label,
        sortKey: wInfo.sortKey,
        credit: 0,
        cost: 0,
        settle: 0
      };
    }
    const d = map[combo][wInfo.label];
    d.credit += parseFloat(row['过审量'] || 0);
    d.cost += parseFloat(row['成本'] || 0);
    d.settle += parseFloat(row['结算金额'] || 0);
  });

  Object.values(map).forEach(weeks => {
    Object.values(weeks).forEach(w => {
      w.roi = w.cost > 0 ? w.settle / w.cost : null;
      w.profit = w.settle - w.cost;
    });
  });
  return map;
}

function aiBadge(curr, prev, reverse) {
  if (prev === null || prev === undefined || prev === 0) return '';
  const diff = curr - prev;
  const pct = (diff / Math.abs(prev)) * 100;
  const good = reverse ? diff < 0 : diff > 0;
  const color = diff === 0 ? '#6b7280' : good ? '#059669' : '#dc2626';
  const arrow = diff > 0 ? '↑' : diff < 0 ? '↓' : '→';
  return `<span style="font-size:12px;color:${color};margin-left:4px;">${arrow}${Math.abs(pct).toFixed(1)}%</span>`;
}

function buildAIReport() {
  const data = aiGetWeeklyData();
  const weekSet = new Set();
  Object.values(data).forEach(weeks => Object.keys(weeks).forEach(w => weekSet.add(w)));
  const allWeeks = [...weekSet].sort((a, b) => parseInt(a.replace('W', '')) - parseInt(b.replace('W', '')));
  if (allWeeks.length === 0) return '<div class="ai-empty">暂无周度数据</div>';

  const latest = allWeeks[allWeeks.length - 1];
  const prev = allWeeks.length >= 2 ? allWeeks[allWeeks.length - 2] : null;

  const combos = [];
  Object.entries(data).forEach(([key, weeks]) => {
    const [product, subject] = key.split('|');
    const curr = weeks[latest];
    const prevData = prev ? weeks[prev] : null;
    if (!curr || curr.cost === 0) return;
    const weekList = Object.values(weeks).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    combos.push({ product, subject, curr, prev: prevData, weekList });
  });

  let html = '<div class="ai-report">';
  html += `<div class="ai-section" style="background:linear-gradient(135deg,#f0f4f8,#e8ecf1);text-align:center;padding:16px;">
    <span style="font-size:18px;font-weight:700;color:#1f2937;">📅 最新周：${latest}</span>
    ${prev ? `<span style="margin-left:16px;font-size:14px;color:#6b7280;">对比：${prev}</span>` : ''}
  </div>`;
  html += renderOverview(combos, prev !== null);
  if (prev) html += renderComparison(combos, latest, prev);
  html += renderAdvice(combos);
  html += '</div>';
  return html;
}

function renderOverview(combos, hasPrev) {
  const tc = { credit: 0, cost: 0, settle: 0 };
  const tp = { credit: 0, cost: 0, settle: 0 };
  combos.forEach(c => {
    tc.credit += c.curr.credit;
    tc.cost += c.curr.cost;
    tc.settle += c.curr.settle;
    if (c.prev) {
      tp.credit += c.prev.credit;
      tp.cost += c.prev.cost;
      tp.settle += c.prev.settle;
    }
  });
  const cROI = tc.cost > 0 ? tc.settle / tc.cost : null;
  const pROI = tp.cost > 0 ? tp.settle / tp.cost : null;
  const cProfit = tc.settle - tc.cost;
  const pProfit = tp.settle - tp.cost;

  return `<div class="ai-section">
    <h3 class="ai-section-title">📊 最新周整体概览</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;">
      <div class="ai-kpi-card"><div class="ai-kpi-label">过审量</div><div class="ai-kpi-value">${aiFmt(tc.credit)}${hasPrev ? aiBadge(tc.credit, tp.credit) : ''}</div></div>
      <div class="ai-kpi-card"><div class="ai-kpi-label">成本</div><div class="ai-kpi-value">${aiFmt(tc.cost)}${hasPrev ? aiBadge(tc.cost, tp.cost, true) : ''}</div></div>
      <div class="ai-kpi-card"><div class="ai-kpi-label">结算金额</div><div class="ai-kpi-value">${aiFmt(tc.settle)}${hasPrev ? aiBadge(tc.settle, tp.settle) : ''}</div></div>
      <div class="ai-kpi-card"><div class="ai-kpi-label">毛利</div><div class="ai-kpi-value" style="color:${cProfit >= 0 ? '#059669' : '#dc2626'}">${aiFmt(cProfit)}${hasPrev ? aiBadge(cProfit, pProfit) : ''}</div></div>
      <div class="ai-kpi-card"><div class="ai-kpi-label">ROI</div><div class="ai-kpi-value" style="color:${cROI && cROI >= 1 ? '#059669' : '#dc2626'}">${cROI ? cROI.toFixed(2) : '-'}${hasPrev ? aiBadge(cROI, pROI) : ''}</div></div>
    </div>
  </div>`;
}

function renderComparison(combos, latest, prev) {
  const sorted = combos.filter(c => c.prev && c.curr.roi !== null && c.prev.roi !== null)
    .sort((a, b) => (b.curr.profit - b.prev.profit) - (a.curr.profit - a.prev.profit));
  if (sorted.length === 0) return '';

  function chgTd(curr, prevVal, formatter) {
    const diff = curr - prevVal;
    const color = diff > 0 ? '#059669' : diff < 0 ? '#dc2626' : '#6b7280';
    const arrow = diff > 0 ? '↑' : diff < 0 ? '↓' : '';
    return `<td style="color:${color};font-weight:600;">${arrow}${formatter(diff)}</td>`;
  }

  let html = `<div class="ai-section">
    <h3 class="ai-section-title">🔄 ${latest} vs ${prev} 各组合变化</h3>
    <div style="overflow-x:auto;cursor:grab;">
      <table class="ai-table">
        <thead>
          <tr>
            <th>产品</th><th>模型主体</th>
            <th>${prev}<br>ROI</th><th>${latest}<br>ROI</th><th>ROI变化</th>
            <th>${prev}<br>过审</th><th>${latest}<br>过审</th><th>过审变化</th>
            <th>${prev}<br>毛利</th><th>${latest}<br>毛利</th><th>毛利变化</th>
          </tr>
        </thead>
        <tbody>`;

  sorted.forEach(c => {
    html += `<tr>
      <td>${c.product}</td>
      <td>${c.subject}</td>
      <td style="color:${c.prev.roi >= 1 ? '#059669' : '#dc2626'}">${c.prev.roi.toFixed(2)}</td>
      <td style="color:${c.curr.roi >= 1 ? '#059669' : '#dc2626'};font-weight:700;">${c.curr.roi.toFixed(2)}</td>
      ${chgTd(c.curr.roi, c.prev.roi, v => v.toFixed(2))}
      <td>${aiFmt(c.prev.credit)}</td>
      <td style="font-weight:600;">${aiFmt(c.curr.credit)}</td>
      ${chgTd(c.curr.credit, c.prev.credit, v => aiFmt(v))}
      <td style="color:${c.prev.profit >= 0 ? '#059669' : '#dc2626'}">${aiFmt(c.prev.profit)}</td>
      <td style="color:${c.curr.profit >= 0 ? '#059669' : '#dc2626'};font-weight:600;">${aiFmt(c.curr.profit)}</td>
      ${chgTd(c.curr.profit, c.prev.profit, v => aiFmt(v))}
    </tr>`;
  });

  // 总计行
  const totPrev = { credit: 0, cost: 0, settle: 0 };
  const totCurr = { credit: 0, cost: 0, settle: 0 };
  sorted.forEach(c => {
    totPrev.credit += c.prev.credit; totPrev.cost += c.prev.cost; totPrev.settle += c.prev.settle;
    totCurr.credit += c.curr.credit; totCurr.cost += c.curr.cost; totCurr.settle += c.curr.settle;
  });
  const totPrevRoi = totPrev.cost > 0 ? totPrev.settle / totPrev.cost : 0;
  const totCurrRoi = totCurr.cost > 0 ? totCurr.settle / totCurr.cost : 0;
  const totPrevProfit = totPrev.settle - totPrev.cost;
  const totCurrProfit = totCurr.settle - totCurr.cost;

  html += `<tr style="background:#f0f4f8;font-weight:700;border-top:2px solid #94a3b8;">
    <td colspan="2" style="text-align:center;">📊 总计</td>
    <td style="color:${totPrevRoi >= 1 ? '#059669' : '#dc2626'}">${totPrevRoi.toFixed(2)}</td>
    <td style="color:${totCurrRoi >= 1 ? '#059669' : '#dc2626'}">${totCurrRoi.toFixed(2)}</td>
    ${chgTd(totCurrRoi, totPrevRoi, v => v.toFixed(2))}
    <td>${aiFmt(totPrev.credit)}</td>
    <td>${aiFmt(totCurr.credit)}</td>
    ${chgTd(totCurr.credit, totPrev.credit, v => aiFmt(v))}
    <td style="color:${totPrevProfit >= 0 ? '#059669' : '#dc2626'}">${aiFmt(totPrevProfit)}</td>
    <td style="color:${totCurrProfit >= 0 ? '#059669' : '#dc2626'}">${aiFmt(totCurrProfit)}</td>
    ${chgTd(totCurrProfit, totPrevProfit, v => aiFmt(v))}
  </tr>`;

  html += `</tbody></table></div></div>`;
  return html;
}

function renderAdvice(combos) {
  const addList = [];
  const cutList = [];

  combos.forEach(c => {
    const roi = c.curr.roi;
    if (roi === null) return;
    const recent = c.weekList.slice(-3).map(w => w.roi).filter(v => v !== null);
    let trend = 'stable';
    if (recent.length >= 2) {
      const up = recent.every((v, i) => i === 0 || v >= recent[i - 1]);
      const down = recent.every((v, i) => i === 0 || v <= recent[i - 1]);
      if (up && recent[recent.length - 1] > recent[0]) trend = 'up';
      else if (down && recent[recent.length - 1] < recent[0]) trend = 'down';
    }

    const item = {
      product: c.product,
      subject: c.subject,
      roi: c.curr.roi,
      credit: c.curr.credit,
      cost: c.curr.cost,
      profit: c.curr.profit,
      prevRoi: c.prev && c.prev.roi !== null ? c.prev.roi : null,
      trend,
      recent: c.weekList.slice(-3).map(w => `${w.week}:${w.roi !== null ? w.roi.toFixed(2) : '-'}`).join(' → ')
    };

    if (roi >= 1.2 && (trend === 'up' || roi >= 1.5)) {
      item.score = roi * Math.log(c.curr.credit + 1) * (trend === 'up' ? 1.2 : 1);
      addList.push(item);
    }
    if (roi < 0.9 || (roi < 1 && trend === 'down')) {
      item.score = (1 - roi) * Math.log(c.curr.cost + 1) * (trend === 'down' ? 1.3 : 1);
      cutList.push(item);
    }
  });

  addList.sort((a, b) => b.score - a.score);
  cutList.sort((a, b) => b.score - a.score);

  function renderList(title, list, type) {
    const isAdd = type === 'add';
    const border = isAdd ? '#059669' : '#dc2626';
    const icon = isAdd ? '🚀' : '⛔';
    const empty = isAdd ? '暂无明确的加量建议' : '暂无明确的减量建议';
    let html = `<div class="ai-section"><h3 class="ai-section-title">${icon} ${title}（共${list.length}个组合）</h3>`;
    if (list.length === 0) return html + `<div class="ai-empty">${empty}</div></div>`;
    html += '<div class="ai-advice-list">';
    list.slice(0, 10).forEach((it, i) => {
      const roiDelta = it.prevRoi !== null ? (it.roi - it.prevRoi) : null;
      const roiDeltaStr = roiDelta !== null ? `${roiDelta > 0 ? '+' : ''}${roiDelta.toFixed(2)}` : '-';
      const trendLabel = it.trend === 'up' ? '📈趋势上升' : it.trend === 'down' ? '📉趋势下降' : '➡️趋势平稳';
      html += `<div class="ai-advice-item" style="background:${isAdd ? '#f0fdf4' : '#fef2f2'};border-left:4px solid ${border};">
        <div style="font-weight:700;color:${border};min-width:28px;">${i + 1}</div>
        <div>
          <div style="font-weight:700;color:#1f2937;">${it.product} × ${it.subject}</div>
          <div style="font-size:13px;color:#4b5563;">ROI <strong style="color:${isAdd ? '#059669' : '#dc2626'}">${it.roi.toFixed(2)}</strong>（环比${roiDeltaStr}） | 过审 ${aiFmt(it.credit)} | 毛利 <span style="color:${it.profit >= 0 ? '#059669' : '#dc2626'}">${aiFmt(it.profit)}</span></div>
          <div style="font-size:12px;color:#6b7280;">${trendLabel} ｜ 最近几周：${it.recent}</div>
        </div>
      </div>`;
    });
    html += '</div></div>';
    return html;
  }

  return renderList('建议加量', addList, 'add') + renderList('建议减量/暂停', cutList, 'cut');
}

async function generateRealAISummary() {
  const container = document.getElementById('aiSummaryResult');
  if (!container) return;
  if (filteredData.length === 0) {
    container.innerHTML = '<div class="ai-section"><div class="ai-empty">请先加载数据</div></div>';
    return;
  }

  // 读取AI配置
  const savedConfig = localStorage.getItem('aiConfig');
  if (!savedConfig) {
    container.innerHTML = '<div class="ai-section"><div class="ai-empty" style="color:#dc2626;">请先在"设置"Tab中配置AI参数</div></div>';
    return;
  }
  const aiConfig = JSON.parse(savedConfig);
  if (!aiConfig.baseURL || !aiConfig.apiKey || !aiConfig.model) {
    container.innerHTML = '<div class="ai-section"><div class="ai-empty" style="color:#dc2626;">AI配置不完整，请在"设置"Tab中填写完整</div></div>';
    return;
  }

  const summary = buildAISummaryPayload();
  container.innerHTML = '<div class="ai-section"><div class="ai-empty" style="color:#7c3aed;">🧠 AI 正在生成智能总结...</div></div>';

  try {
    const res = await fetch('/api/ai-summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary, config: aiConfig })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'AI分析失败');

    container.innerHTML = `<div class="ai-section"><h3 class="ai-section-title">🧠 AI 智能总结</h3><div style="white-space:pre-wrap;line-height:1.8;color:#374151;font-size:14px;">${data.text}</div></div>`;
  } catch (err) {
    container.innerHTML = `<div class="ai-section"><div class="ai-empty" style="color:#dc2626;">${err.message}</div></div>`;
  }
}

function buildAISummaryPayload() {
  const data = aiGetWeeklyData();
  const weekSet = new Set();
  Object.values(data).forEach(weeks => Object.keys(weeks).forEach(w => weekSet.add(w)));
  const allWeeks = [...weekSet].sort((a, b) => parseInt(a.replace('W', '')) - parseInt(b.replace('W', '')));
  const latest = allWeeks[allWeeks.length - 1];
  const prev = allWeeks.length >= 2 ? allWeeks[allWeeks.length - 2] : null;

  const combos = [];
  Object.entries(data).forEach(([key, weeks]) => {
    const [product, subject] = key.split('|');
    const curr = weeks[latest];
    const prevData = prev ? weeks[prev] : null;
    if (!curr || curr.cost === 0) return;
    const weekList = Object.values(weeks).sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(-3);
    combos.push({
      product,
      subject,
      latest: curr,
      previous: prevData,
      recentTrend: weekList.map(w => ({ week: w.week, roi: w.roi, credit: w.credit, profit: w.profit }))
    });
  });

  const totals = { credit: 0, cost: 0, settle: 0 };
  combos.forEach(c => {
    totals.credit += c.latest.credit;
    totals.cost += c.latest.cost;
    totals.settle += c.latest.settle;
  });

  return {
    latestWeek: latest,
    previousWeek: prev,
    overall: {
      credit: totals.credit,
      cost: totals.cost,
      settle: totals.settle,
      profit: totals.settle - totals.cost,
      roi: totals.cost > 0 ? totals.settle / totals.cost : null
    },
    combos: combos.sort((a, b) => (b.latest.roi || 0) - (a.latest.roi || 0)).slice(0, 30)
  };
}
