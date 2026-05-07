// ============================================================
// 深度分析页面渲染
// ============================================================

function renderDeepAnalysis() {
  renderDADailyTrend();
  renderDAKpi();
  renderDABubble();
  renderDAFunnel();
  renderDARoiRank();
  renderDAWaterfall();
  renderDATaskType();
  renderDASubjectTop();
  renderDAHeatmap();
  renderDAMatrix();
}

// ─── 每日单量 & 毛利趋势 ─────────────────────────────────────
function renderDADailyTrend() {
  const container = document.getElementById('daDailyTrend');
  if (!container || filteredData.length === 0) {
    if (container) container.innerHTML = '<div style="text-align:center;padding:60px;color:#94a3b8;">暂无数据</div>';
    return;
  }

  // 日期标准化
  const normDate = raw => {
    const d = String(raw || '').replace(/[-\/\.]/g, '').trim();
    if (d.length === 8 && /^\d{8}$/.test(d)) return d;
    const m = String(raw || '').match(/(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
    if (m) return m[1] + m[2].padStart(2,'0') + m[3].padStart(2,'0');
    return '';
  };

  // 按日期聚合
  const byDate = {};
  filteredData.forEach(row => {
    const raw = normDate(row['日期']);
    if (!raw) return;
    const d = raw.slice(0,4) + '-' + raw.slice(4,6) + '-' + raw.slice(6,8);
    if (!byDate[d]) byDate[d] = { credit: 0, settle: 0, cost: 0 };
    byDate[d].credit += parseFloat(row['过审量'] || 0);
    byDate[d].settle += parseFloat(row['结算金额'] || 0);
    byDate[d].cost   += parseFloat(row['成本'] || 0);
  });

  const dates = Object.keys(byDate).sort();
  if (dates.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:60px;color:#94a3b8;">无有效日期数据</div>';
    return;
  }

  const credits = dates.map(d => byDate[d].credit);
  const profits = dates.map(d => byDate[d].settle - byDate[d].cost);

  // 尺寸
  const W = container.clientWidth || 1000;
  const H = 380;
  const PL = 80, PR = 90, PT = 50, PB = 70;
  const chartW = W - PL - PR;
  const chartH = H - PT - PB;
  const n = dates.length;

  const barW = Math.min(Math.max(chartW / n * 0.6, 3), 40);
  const xStep = chartW / n;

  const maxCredit = Math.max(...credits, 1);
  const minProfit = Math.min(...profits, 0);
  const maxProfit = Math.max(...profits, 1);
  const profitRange = maxProfit - minProfit || 1;

  const xPos = i => PL + xStep * (i + 0.5);
  const yCredit = v => PT + chartH - (v / maxCredit) * chartH;
  const yProfit = v => PT + chartH - ((v - minProfit) / profitRange) * chartH;

  // 毛利折线
  const profitPoints = dates.map((_, i) => `${xPos(i)},${yProfit(profits[i])}`).join(' ');

  // X轴刻度
  const tickStep = Math.max(1, Math.ceil(n / 15));
  const xTicks = dates.map((d, i) => i).filter(i => i % tickStep === 0 || i === n - 1);

  const fmtNum = v => {
    if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1) + 'w';
    return Math.round(v).toLocaleString();
  };

  const svg = `
  <svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#667eea" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="#764ba2" stop-opacity="0.7"/>
      </linearGradient>
      <filter id="shadow">
        <feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity="0.15"/>
      </filter>
    </defs>

    <!-- 背景网格 -->
    ${Array.from({length: 6}, (_, i) => {
      const y = PT + (chartH / 5) * i;
      return `<line x1="${PL}" y1="${y}" x2="${PL + chartW}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>`;
    }).join('')}

    <!-- 单量柱状图 -->
    ${dates.map((_, i) => {
      const h = (credits[i] / maxCredit) * chartH;
      const x = xPos(i) - barW / 2;
      const y = PT + chartH - h;
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" fill="url(#barGrad)" rx="2" filter="url(#shadow)">
          <title>${dates[i]}\n单量: ${Math.round(credits[i])}\n毛利: ${Math.round(profits[i])}</title>
        </rect>
      `;
    }).join('')}

    <!-- 毛利折线 -->
    ${minProfit < 0 ? `<line x1="${PL}" y1="${yProfit(0)}" x2="${PL + chartW}" y2="${yProfit(0)}" stroke="#ef4444" stroke-width="1" stroke-dasharray="6,4" opacity="0.6"/>
    <text x="${PL + chartW + 10}" y="${yProfit(0) + 4}" font-size="10" fill="#ef4444" opacity="0.7">0</text>` : ''}
    <polyline points="${profitPoints}" fill="none" stroke="#10b981" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${dates.map((_, i) => `
      <circle cx="${xPos(i)}" cy="${yProfit(profits[i])}" r="4" fill="#10b981" stroke="white" stroke-width="2">
        <title>${dates[i]}\n毛利: ${Math.round(profits[i])}</title>
      </circle>
    `).join('')}

    <!-- 左Y轴（单量） -->
    <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT + chartH}" stroke="#cbd5e1" stroke-width="1.5"/>
    ${Array.from({length: 6}, (_, i) => {
      const v = (maxCredit / 5) * (5 - i);
      const y = PT + (chartH / 5) * i;
      return `<text x="${PL - 10}" y="${y + 5}" text-anchor="end" font-size="12" fill="#64748b" font-weight="500">${fmtNum(v)}</text>`;
    }).join('')}
    <text x="${PL - 58}" y="${PT + chartH / 2}" text-anchor="middle" font-size="13" fill="#667eea" font-weight="700"
      transform="rotate(-90, ${PL - 58}, ${PT + chartH / 2})">过审量</text>

    <!-- 右Y轴（毛利） -->
    <line x1="${PL + chartW}" y1="${PT}" x2="${PL + chartW}" y2="${PT + chartH}" stroke="#cbd5e1" stroke-width="1.5"/>
    ${Array.from({length: 6}, (_, i) => {
      const v = minProfit + (profitRange / 5) * (5 - i);
      const y = PT + (chartH / 5) * i;
      return `<text x="${PL + chartW + 10}" y="${y + 5}" text-anchor="start" font-size="12" fill="#64748b" font-weight="500">${fmtNum(v)}</text>`;
    }).join('')}
    <text x="${PL + chartW + 68}" y="${PT + chartH / 2}" text-anchor="middle" font-size="13" fill="#10b981" font-weight="700"
      transform="rotate(90, ${PL + chartW + 68}, ${PT + chartH / 2})">毛利</text>

    <!-- X轴 -->
    <line x1="${PL}" y1="${PT + chartH}" x2="${PL + chartW}" y2="${PT + chartH}" stroke="#cbd5e1" stroke-width="1.5"/>
    ${xTicks.map(i => {
      const label = dates[i].slice(5);
      return `
        <line x1="${xPos(i)}" y1="${PT + chartH}" x2="${xPos(i)}" y2="${PT + chartH + 6}" stroke="#94a3b8" stroke-width="1.5"/>
        <text x="${xPos(i)}" y="${PT + chartH + 22}" text-anchor="middle" font-size="11" fill="#64748b">${label}</text>
      `;
    }).join('')}

    <!-- 图例 -->
    <rect x="${PL + 20}" y="${PT - 32}" width="16" height="16" rx="3" fill="url(#barGrad)"/>
    <text x="${PL + 42}" y="${PT - 20}" font-size="13" fill="#334155" font-weight="600">过审量</text>
    <line x1="${PL + 140}" y1="${PT - 24}" x2="${PL + 156}" y2="${PT - 24}" stroke="#10b981" stroke-width="3"/>
    <circle cx="${PL + 148}" cy="${PT - 24}" r="4" fill="#10b981" stroke="white" stroke-width="2"/>
    <text x="${PL + 164}" y="${PT - 17}" font-size="13" fill="#334155" font-weight="600">毛利</text>
  </svg>`;

  container.innerHTML = svg;
}

// ─── 工具函数 ────────────────────────────────────────────────
function daNum(v) {
  const n = parseFloat(v) || 0;
  if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2) + '亿';
  if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(1) + 'w';
  return Math.round(n).toLocaleString();
}
function daFmt2(v) { return parseFloat(v).toFixed(2); }

function daGetProductStats() {
  const map = {};
  filteredData.forEach(r => {
    const p = normalizeProduct(r['产品名称']) || '未知';
    if (!map[p]) map[p] = { credit: 0, cost: 0, settle: 0, call: 0, connect: 0, sms: 0, click: 0, reg: 0, apply: 0 };
    map[p].credit  += parseFloat(r['过审量']     || 0);
    map[p].cost    += parseFloat(r['成本']        || 0);
    map[p].settle  += parseFloat(r['结算金额']   || 0);
    map[p].call    += parseFloat(r['外呼量']     || 0);
    map[p].connect += parseFloat(r['接通量']     || 0);
    map[p].sms     += parseFloat(r['短信到达量'] || 0);
    map[p].click   += parseFloat(r['点击']       || 0);
    map[p].reg     += parseFloat(r['注册量']     || 0);
    map[p].apply   += parseFloat(r['申完量']     || 0);
  });
  return Object.entries(map).map(([name, v]) => ({
    name,
    ...v,
    profit: v.settle - v.cost,
    roi: v.cost > 0 ? v.settle / v.cost : 0,
  })).sort((a, b) => b.credit - a.credit);
}

const DA_COLORS = ['#2563eb','#ea580c','#7c3aed','#059669','#db2777','#0891b2','#d97706','#64748b','#dc2626','#0d9488','#4f46e5','#b45309'];

// ─── 1. KPI 概览 ─────────────────────────────────────────────
function renderDAKpi() {
  const stats = daGetProductStats();
  const total = stats.reduce((s, p) => ({
    credit: s.credit + p.credit, cost: s.cost + p.cost,
    settle: s.settle + p.settle, call: s.call + p.call,
    sms: s.sms + p.sms
  }), { credit: 0, cost: 0, settle: 0, call: 0, sms: 0 });

  const totalProfit = total.settle - total.cost;
  const totalROI = total.cost > 0 ? (total.settle / total.cost).toFixed(2) : '-';
  const avgPrice = total.credit > 0 ? (total.settle / total.credit).toFixed(1) : '-';
  const bestROI = stats.filter(p => p.roi > 0).sort((a, b) => b.roi - a.roi)[0];
  const bestCredit = stats[0];

  const kpis = [
    { label: '总过审量', val: daNum(total.credit), sub: `${stats.length} 个产品`, color: '#2563eb' },
    { label: '总成本', val: daNum(total.cost), sub: '含全部产品', color: '#ea580c' },
    { label: '总结算金额', val: daNum(total.settle), sub: '含全部产品', color: '#059669' },
    { label: '总毛利', val: daNum(totalProfit), sub: totalProfit >= 0 ? '正向收益' : '亏损', color: totalProfit >= 0 ? '#059669' : '#dc2626' },
    { label: '综合ROI', val: totalROI, sub: 'ROI≥1为正向', color: parseFloat(totalROI) >= 1 ? '#059669' : '#dc2626' },
    { label: '过审均价', val: avgPrice + '元', sub: '结算/过审量', color: '#7c3aed' },
    { label: 'ROI最高产品', val: bestROI ? daFmt2(bestROI.roi) : '-', sub: bestROI?.name || '-', color: '#0891b2' },
    { label: '过审最多产品', val: bestCredit ? daNum(bestCredit.credit) : '-', sub: bestCredit?.name || '-', color: '#d97706' },
  ];

  document.getElementById('daKpiRow').style.gridTemplateColumns = `repeat(${kpis.length}, 1fr)`;
  document.getElementById('daKpiRow').innerHTML = kpis.map(k => `
    <div class="da-kpi-card" style="--accent:${k.color}">
      <div class="da-kpi-val" style="color:${k.color}">${k.val}</div>
      <div class="da-kpi-lbl">${k.label}</div>
      <div class="da-kpi-sub">${k.sub}</div>
    </div>
  `).join('');
}

// ─── 2. 成本 vs 结算 气泡图 ──────────────────────────────────
function renderDABubble() {
  const container = document.getElementById('daBubble');
  const stats = daGetProductStats().filter(p => p.cost > 0 || p.settle > 0);
  if (!stats.length) return;

  const W = container.clientWidth || 500;
  const H = 300;
  const PL = 70, PR = 20, PT = 20, PB = 50;
  const cW = W - PL - PR, cH = H - PT - PB;

  const maxCost   = Math.max(...stats.map(p => p.cost));
  const maxSettle = Math.max(...stats.map(p => p.settle));
  const maxCredit = Math.max(...stats.map(p => p.credit));

  const xp = v => PL + (v / maxCost) * cW;
  const yp = v => PT + cH - (v / maxSettle) * cH;
  const rp = v => 6 + (v / maxCredit) * 22;

  // 对角线 ROI=1
  const diagX1 = PL, diagY1 = PT + cH;
  const diagEnd = Math.min(maxCost, maxSettle);
  const diagX2 = PL + (diagEnd / maxCost) * cW;
  const diagY2 = PT + cH - (diagEnd / maxSettle) * cH;

  const Y_TICKS = 5;
  const gridY = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
    const y = PT + (cH / Y_TICKS) * i;
    const v = maxSettle - (maxSettle / Y_TICKS) * i;
    return `<line x1="${PL}" y1="${y}" x2="${PL+cW}" y2="${y}" stroke="#f1f5f9"/>
            <text x="${PL-6}" y="${y+4}" text-anchor="end" font-size="10" fill="#94a3b8">${daNum(v)}</text>`;
  }).join('');

  const X_TICKS = 5;
  const gridX = Array.from({ length: X_TICKS + 1 }, (_, i) => {
    const x = PL + (cW / X_TICKS) * i;
    const v = (maxCost / X_TICKS) * i;
    return `<line x1="${x}" y1="${PT}" x2="${x}" y2="${PT+cH}" stroke="#f1f5f9"/>
            <text x="${x}" y="${PT+cH+14}" text-anchor="middle" font-size="10" fill="#94a3b8">${daNum(v)}</text>`;
  }).join('');

  const bubbles = stats.map((p, i) => {
    const cx = xp(p.cost), cy = yp(p.settle), r = rp(p.credit);
    const color = DA_COLORS[i % DA_COLORS.length];
    const labelY = cy - r - 5 < PT + 12 ? cy + r + 12 : cy - r - 5;
    return `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.75" stroke="${color}" stroke-width="1.5"/>
      <text x="${cx}" y="${labelY}" text-anchor="middle" font-size="10" fill="${color}" font-weight="600">${p.name}</text>
    `;
  }).join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;">
      ${gridY}${gridX}
      <line x1="${diagX1}" y1="${diagY1}" x2="${diagX2}" y2="${diagY2}" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="6,3"/>
      <text x="${diagX2+4}" y="${diagY2}" font-size="9" fill="#fbbf24">ROI=1</text>
      ${bubbles}
      <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT+cH}" stroke="#e2e8f0"/>
      <line x1="${PL}" y1="${PT+cH}" x2="${PL+cW}" y2="${PT+cH}" stroke="#e2e8f0"/>
      <text x="${PL+cW/2}" y="${H-4}" text-anchor="middle" font-size="11" fill="#475569">成本 →</text>
      <text x="14" y="${PT+cH/2}" text-anchor="middle" font-size="11" fill="#475569" transform="rotate(-90 14 ${PT+cH/2})">结算金额 →</text>
    </svg>`;
}

// ─── 3. 各产品转化漏斗对比（SVG分组条形） ────────────────────
function renderDAFunnel() {
  const container = document.getElementById('daFunnel');
  const stats = daGetProductStats().filter(p => (p.sms + p.call) > 0).slice(0, 8);
  if (!stats.length) { container.innerHTML = '<div style="text-align:center;padding:30px;color:#94a3b8;">暂无外呼/短信数据</div>'; return; }

  // 计算各产品的触达→过审转化率
  const rows = stats.map(p => {
    const reach = p.call > 0 ? p.call : p.sms;
    const clickRate  = reach > 0 ? (p.click / reach * 100) : 0;
    const regRate    = p.click > 0 ? (p.reg / p.click * 100) : 0;
    const applyRate  = p.reg > 0 ? (p.apply / p.reg * 100) : 0;
    const creditRate = p.apply > 0 ? (p.credit / p.apply * 100) : 0;
    return { name: p.name, clickRate, regRate, applyRate, creditRate };
  });

  const stages = ['点击率', '注册率', '申完率', '过审率'];
  const stageColors = ['#2563eb', '#0891b2', '#059669', '#d97706'];
  const keys = ['clickRate', 'regRate', 'applyRate', 'creditRate'];
  const maxVal = Math.max(...rows.flatMap(r => keys.map(k => r[k])), 1);

  const W = container.clientWidth || 500;
  const H = 280;
  const PL = 80, PR = 20, PT = 30, PB = 40;
  const cW = W - PL - PR, cH = H - PT - PB;
  const groupH = cH / rows.length;
  const barH = Math.min((groupH - 6) / 4, 14);

  const xp = v => PL + (v / maxVal) * cW;

  // X轴格线
  const X_TICKS = 5;
  const gridX = Array.from({ length: X_TICKS + 1 }, (_, i) => {
    const x = PL + (cW / X_TICKS) * i;
    const v = (maxVal / X_TICKS) * i;
    return `<line x1="${x}" y1="${PT}" x2="${x}" y2="${PT+cH}" stroke="#f1f5f9"/>
            <text x="${x}" y="${PT+cH+14}" text-anchor="middle" font-size="9" fill="#94a3b8">${v.toFixed(1)}%</text>`;
  }).join('');

  const bars = rows.map((r, ri) => {
    const gy = PT + ri * groupH;
    const group = keys.map((k, ki) => {
      const bw = xp(r[k]) - PL;
      const by = gy + ki * (barH + 2) + (groupH - 4 * (barH + 2)) / 2;
      return `
        <rect x="${PL}" y="${by}" width="${bw}" height="${barH}" rx="3" fill="${stageColors[ki]}" opacity="0.8"/>
        ${bw > 30 ? `<text x="${PL + bw - 4}" y="${by + barH - 3}" text-anchor="end" font-size="9" fill="white" font-weight="600">${r[k].toFixed(1)}%</text>` :
          `<text x="${PL + bw + 4}" y="${by + barH - 3}" font-size="9" fill="${stageColors[ki]}" font-weight="600">${r[k].toFixed(1)}%</text>`}
      `;
    }).join('');
    return `
      <text x="${PL-6}" y="${gy + groupH/2 + 4}" text-anchor="end" font-size="10" fill="#334155" font-weight="600">${r.name}</text>
      ${group}
    `;
  }).join('');

  // 图例
  const legend = stages.map((s, i) => `
    <rect x="${PL + i * 80}" y="${H-14}" width="10" height="10" rx="2" fill="${stageColors[i]}"/>
    <text x="${PL + i * 80 + 14}" y="${H-5}" font-size="10" fill="#475569">${s}</text>
  `).join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;">
      ${gridX}
      ${bars}
      <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT+cH}" stroke="#e2e8f0"/>
      <line x1="${PL}" y1="${PT+cH}" x2="${PL+cW}" y2="${PT+cH}" stroke="#e2e8f0"/>
      ${legend}
    </svg>`;
}

// ─── 4. ROI & 毛利排行（双轴水平条） ─────────────────────────
function renderDARoiRank() {
  const container = document.getElementById('daRoiRank');
  const stats = daGetProductStats().filter(p => p.cost > 0).sort((a, b) => b.roi - a.roi);
  if (!stats.length) return;

  const W = container.clientWidth || 500;
  const H = Math.max(240, stats.length * 38 + 50);
  const PL = 90, PR = 80, PT = 24, PB = 20;
  const cW = W - PL - PR, cH = H - PT - PB;
  const rowH = cH / stats.length;
  const barH = Math.min(rowH * 0.55, 20);

  const maxROI    = Math.max(...stats.map(p => p.roi));
  const maxProfit = Math.max(...stats.map(p => Math.abs(p.profit)));

  const roiXp   = v => PL + (v / (maxROI * 1.1)) * (cW * 0.55);
  const profitXp = v => PL + cW * 0.6 + (v / (maxProfit * 1.1)) * (cW * 0.38);

  const header = `
    <text x="${PL + cW*0.55/2}" y="${PT-6}" text-anchor="middle" font-size="10" fill="#64748b" font-weight="600">ROI</text>
    <text x="${PL + cW*0.6 + cW*0.38/2}" y="${PT-6}" text-anchor="middle" font-size="10" fill="#64748b" font-weight="600">毛利</text>
    <line x1="${PL + cW*0.57}" y1="${PT-16}" x2="${PL + cW*0.57}" y2="${PT+cH}" stroke="#e2e8f0" stroke-dasharray="4,3"/>
  `;

  // ROI=1 基准线
  const roi1x = roiXp(1);
  const roiBase = `<line x1="${roi1x}" y1="${PT}" x2="${roi1x}" y2="${PT+cH}" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="5,3"/>
                   <text x="${roi1x}" y="${PT-2}" text-anchor="middle" font-size="9" fill="#fbbf24">1.0</text>`;

  const rows = stats.map((p, i) => {
    const y = PT + i * rowH + (rowH - barH) / 2;
    const roiW  = roiXp(p.roi) - PL;
    const profitColor = p.profit >= 0 ? '#059669' : '#dc2626';
    const profitAbs = Math.abs(p.profit);
    const profitW = profitXp(profitAbs) - (PL + cW * 0.6);

    return `
      <text x="${PL-6}" y="${y + barH/2 + 4}" text-anchor="end" font-size="10" fill="#334155" font-weight="600">${p.name}</text>
      <rect x="${PL}" y="${y}" width="${roiW}" height="${barH}" rx="4"
        fill="${p.roi >= 1 ? '#2563eb' : '#f87171'}" opacity="0.8"/>
      <text x="${PL + roiW + 4}" y="${y + barH/2 + 4}" font-size="9" fill="${p.roi>=1?'#2563eb':'#dc2626'}" font-weight="700">${daFmt2(p.roi)}</text>
      <rect x="${PL + cW*0.6}" y="${y}" width="${profitW}" height="${barH}" rx="4" fill="${profitColor}" opacity="0.8"/>
      <text x="${PL + cW*0.6 + profitW + 4}" y="${y + barH/2 + 4}" font-size="9" fill="${profitColor}" font-weight="700">${p.profit<0?'-':''}${daNum(profitAbs)}</text>
    `;
  }).join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;">
      ${header}
      ${roiBase}
      ${rows}
      <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT+cH}" stroke="#e2e8f0"/>
    </svg>`;
}

// ─── 5. 毛利瀑布图 ──────────────────────────────────────────
function renderDAWaterfall() {
  const container = document.getElementById('daWaterfall');
  const stats = daGetProductStats().filter(p => p.cost > 0);
  if (!stats.length) return;

  const W = container.clientWidth || 500;
  const H = 280;
  const PL = 60, PR = 20, PT = 30, PB = 50;
  const cW = W - PL - PR, cH = H - PT - PB;

  // 瀑布数据：先各产品，最后总计
  const items = stats.map(p => ({ name: p.name, val: p.profit }));
  const total = items.reduce((s, i) => s + i.val, 0);
  items.push({ name: '合计', val: total, isTotal: true });

  const n = items.length;
  const barW = Math.min((cW / n) * 0.65, 60);
  const gap = cW / n;

  // 计算各bar的top/bottom
  const maxAbs = Math.max(...items.map(i => Math.abs(i.val))) * 1.1 || 1;
  const zero = PT + cH * (maxAbs / (maxAbs * 2));  // 中线
  const scale = cH / (maxAbs * 2);

  let running = 0;
  const bars = items.map((item, i) => {
    const cx = PL + (i + 0.5) * gap;
    const x = cx - barW / 2;

    let barTop, barBot, color;
    if (item.isTotal) {
      const top = PT + cH - (Math.max(total, 0) / maxAbs) * (cH / 2) - (total >= 0 ? 0 : 0);
      barTop = total >= 0 ? PT + cH - total * scale - (cH / 2) : PT + cH / 2;
      barBot = total >= 0 ? PT + cH / 2 : PT + cH / 2 + Math.abs(total) * scale;
      color = total >= 0 ? '#2563eb' : '#dc2626';
    } else {
      const base = running;
      running += item.val;
      barTop = item.val >= 0
        ? PT + cH / 2 - running * scale
        : PT + cH / 2 - base * scale;
      barBot = item.val >= 0
        ? PT + cH / 2 - base * scale
        : PT + cH / 2 - running * scale;
      color = item.val >= 0 ? '#059669' : '#dc2626';
    }

    const bh = Math.max(Math.abs(barBot - barTop), 2);
    const labelY = barTop - 5 < PT ? barBot + 12 : barTop - 5;

    return `
      <rect x="${x}" y="${barTop}" width="${barW}" height="${bh}" rx="4" fill="${color}" opacity="${item.isTotal ? 1 : 0.78}"/>
      <text x="${cx}" y="${labelY}" text-anchor="middle" font-size="9" fill="${color}" font-weight="700">${daNum(item.val)}</text>
      <text x="${cx}" y="${PT+cH+16}" text-anchor="middle" font-size="9" fill="#475569" transform="rotate(-30 ${cx} ${PT+cH+16})">${item.name}</text>
    `;
  }).join('');

  // 零线
  const zeroY = PT + cH / 2;
  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;">
      <line x1="${PL}" y1="${zeroY}" x2="${PL+cW}" y2="${zeroY}" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4,3"/>
      <text x="${PL-4}" y="${zeroY+4}" text-anchor="end" font-size="9" fill="#94a3b8">0</text>
      ${bars}
      <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT+cH}" stroke="#e2e8f0"/>
    </svg>`;
}

// ─── 6. 任务类型 过审量 & ROI ──────────────────────────────
function renderDATaskType() {
  const container = document.getElementById('daTaskType');
  const byType = {};
  filteredData.forEach(r => {
    const t = r['任务类型'] || '未知';
    if (!byType[t]) byType[t] = { credit: 0, cost: 0, settle: 0, count: 0 };
    byType[t].credit += parseFloat(r['过审量'] || 0);
    byType[t].cost   += parseFloat(r['成本']   || 0);
    byType[t].settle += parseFloat(r['结算金额'] || 0);
    byType[t].count++;
  });

  const types = Object.entries(byType).sort((a, b) => b[1].credit - a[1].credit);
  if (!types.length) return;

  const W = container.clientWidth || 500;
  const H = 260;
  const PL = 70, PR = 80, PT = 24, PB = 30;
  const cW = W - PL - PR, cH = H - PT - PB;
  const n = types.length;
  const barW = Math.min((cW / n) * 0.55, 55);
  const gap = cW / n;

  const maxCredit = Math.max(...types.map(([, v]) => v.credit));
  const maxROI    = Math.max(...types.map(([, v]) => v.cost > 0 ? v.settle / v.cost : 0), 1);

  const yCredit = v => PT + cH - (v / maxCredit) * cH;
  const yROI    = v => PT + cH - (v / (maxROI * 1.1)) * cH;

  // Y 轴格线（左轴：过审量）
  const Y_TICKS = 4;
  const gridY = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
    const y = PT + (cH / Y_TICKS) * i;
    const v = maxCredit - (maxCredit / Y_TICKS) * i;
    return `<line x1="${PL}" y1="${y}" x2="${PL+cW}" y2="${y}" stroke="#f1f5f9"/>
            <text x="${PL-6}" y="${y+4}" text-anchor="end" font-size="9" fill="#94a3b8">${daNum(v)}</text>`;
  }).join('');

  // 右轴：ROI
  const gridYR = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
    const y = PT + (cH / Y_TICKS) * i;
    const v = maxROI * 1.1 - (maxROI * 1.1 / Y_TICKS) * i;
    return `<text x="${PL+cW+6}" y="${y+4}" font-size="9" fill="#ea580c">${v.toFixed(1)}</text>`;
  }).join('');

  const barsAndDots = types.map(([name, v], i) => {
    const cx = PL + (i + 0.5) * gap;
    const by = yCredit(v.credit);
    const bh = PT + cH - by;
    const roi = v.cost > 0 ? v.settle / v.cost : 0;
    const ry = yROI(roi);
    const color = DA_COLORS[i % DA_COLORS.length];
    return `
      <rect x="${cx - barW/2}" y="${by}" width="${barW}" height="${bh}" rx="4" fill="${color}" opacity="0.8"/>
      <text x="${cx}" y="${by-5}" text-anchor="middle" font-size="9" fill="${color}" font-weight="600">${daNum(v.credit)}</text>
      <circle cx="${cx}" cy="${ry}" r="5" fill="#ea580c" stroke="white" stroke-width="2"/>
      <text x="${cx}" y="${ry-8}" text-anchor="middle" font-size="9" fill="#ea580c" font-weight="700">${roi.toFixed(2)}</text>
      <text x="${cx}" y="${PT+cH+16}" text-anchor="middle" font-size="10" fill="#334155" font-weight="600">${name}</text>
    `;
  }).join('');

  // ROI折线
  const roiLine = types.map(([, v], i) => {
    const cx = PL + (i + 0.5) * gap;
    const roi = v.cost > 0 ? v.settle / v.cost : 0;
    return `${i === 0 ? 'M' : 'L'}${cx},${yROI(roi)}`;
  }).join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;">
      ${gridY}${gridYR}
      ${barsAndDots}
      <path d="${roiLine}" fill="none" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="5,3" stroke-linejoin="round"/>
      <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT+cH}" stroke="#e2e8f0"/>
      <line x1="${PL}" y1="${PT+cH}" x2="${PL+cW}" y2="${PT+cH}" stroke="#e2e8f0"/>
      <text x="${PL-52}" y="${PT+cH/2}" text-anchor="middle" font-size="10" fill="#475569" transform="rotate(-90 ${PL-52} ${PT+cH/2})">过审量</text>
      <text x="${PL+cW+48}" y="${PT+cH/2}" text-anchor="middle" font-size="10" fill="#ea580c" transform="rotate(90 ${PL+cW+48} ${PT+cH/2})">ROI</text>
    </svg>`;
}

// ─── 7. 模型主体 TOP15 ───────────────────────────────────────
function renderDASubjectTop() {
  const container = document.getElementById('daSubjectTop');
  const bySubj = {};
  filteredData.forEach(r => {
    const s = extractModelSubject(r['模型名称'] || '');
    if (!bySubj[s]) bySubj[s] = { credit: 0, cost: 0, settle: 0 };
    bySubj[s].credit += parseFloat(r['过审量']    || 0);
    bySubj[s].cost   += parseFloat(r['成本']       || 0);
    bySubj[s].settle += parseFloat(r['结算金额']  || 0);
  });

  const top = Object.entries(bySubj)
    .map(([name, v]) => ({ name, ...v, roi: v.cost > 0 ? v.settle / v.cost : 0, profit: v.settle - v.cost }))
    .filter(v => v.credit > 0)
    .sort((a, b) => b.credit - a.credit)
    .slice(0, 15);

  if (!top.length) { container.innerHTML = '<div style="padding:20px;color:#94a3b8;text-align:center;">暂无数据</div>'; return; }

  const W = container.clientWidth || 500;
  const ROW_H = 28;
  const PL = 170, PR = 100, PT = 20, PB = 10;
  const H = PT + top.length * ROW_H + PB;
  const cW = W - PL - PR;

  const maxCredit = Math.max(...top.map(p => p.credit));
  const maxROI    = Math.max(...top.map(p => p.roi));

  const rows = top.map((p, i) => {
    const y = PT + i * ROW_H;
    const bw = (p.credit / maxCredit) * (cW * 0.6);
    const roiPct = maxROI > 0 ? p.roi / maxROI : 0;
    const roiColor = p.roi >= 2 ? '#059669' : p.roi >= 1 ? '#2563eb' : '#dc2626';
    const profitColor = p.profit >= 0 ? '#059669' : '#dc2626';
    const bg = i % 2 === 0 ? 'rgba(248,250,252,0.6)' : 'transparent';

    return `
      <rect x="0" y="${y}" width="${W}" height="${ROW_H}" fill="${bg}"/>
      <text x="${PL-8}" y="${y+ROW_H/2+4}" text-anchor="end" font-size="10" fill="#334155">${p.name}</text>
      <rect x="${PL}" y="${y+6}" width="${bw}" height="${ROW_H-12}" rx="3" fill="#2563eb" opacity="0.75"/>
      <text x="${PL+bw+5}" y="${y+ROW_H/2+4}" font-size="9" fill="#475569">${daNum(p.credit)}</text>
      <text x="${W-PR+8}" y="${y+ROW_H/2+4}" font-size="10" fill="${roiColor}" font-weight="700">${daFmt2(p.roi)}</text>
      <text x="${W-8}" y="${y+ROW_H/2+4}" text-anchor="end" font-size="10" fill="${profitColor}" font-weight="600">${daNum(p.profit)}</text>
    `;
  }).join('');

  const header = `
    <text x="${PL + cW*0.3}" y="${PT-6}" text-anchor="middle" font-size="10" fill="#64748b" font-weight="600">过审量</text>
    <text x="${W-PR+8}" y="${PT-6}" font-size="10" fill="#64748b" font-weight="600">ROI</text>
    <text x="${W-8}" y="${PT-6}" text-anchor="end" font-size="10" fill="#64748b" font-weight="600">毛利</text>
  `;

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;">
      ${header}${rows}
    </svg>`;
}

// ─── 8. 周度热力图（产品 × 周） ─────────────────────────────
function renderDAHeatmap() {
  const container = document.getElementById('daHeatmap');

  const WEEK_START_D = new Date('2026-01-05');
  const WEEK_END_D   = new Date('2026-12-31');

  // 构建周标签
  const weekLabels = [];
  for (let w = 1; ; w++) {
    const mon = new Date(WEEK_START_D);
    mon.setDate(WEEK_START_D.getDate() + (w - 1) * 7);
    if (mon > WEEK_END_D) break;
    weekLabels.push(`W${String(w).padStart(2, '0')}`);
  }

  function getWk(dateStr) {
    const normalized = normalizeDateStr(dateStr);
    if (!normalized) return null;
    const d = new Date(normalized.slice(0,4)+'-'+normalized.slice(4,6)+'-'+normalized.slice(6,8));
    if (isNaN(d) || d < WEEK_START_D || d > WEEK_END_D) return null;
    const diff = Math.floor((d - WEEK_START_D) / 86400000);
    return `W${String(Math.floor(diff / 7) + 1).padStart(2, '0')}`;
  }

  const products = [...new Set(filteredData.map(r => normalizeProduct(r['产品名称'])).filter(Boolean))].sort();
  const map = {};
  filteredData.forEach(r => {
    const p = normalizeProduct(r['产品名称']) || '未知';
    const wk = getWk(r['日期']);
    if (!wk) return;
    const k = `${p}|${wk}`;
    if (!map[k]) map[k] = 0;
    map[k] += parseFloat(r['过审量'] || 0);
  });

  // 显示全年所有周次（共52周）
  const displayWeeks = weekLabels;
  if (displayWeeks.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    return;
  }

  const allVals = Object.values(map).filter(v => v > 0);
  if (allVals.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    return;
  }
  const maxVal = Math.max(...allVals, 1);

  const W = container.clientWidth || 900;
  // 合计列固定50px，左侧留位置
  const TOTAL_COL_W = 50;
  const CELL_W = Math.max(Math.floor((W - 120 - TOTAL_COL_W) / displayWeeks.length), 18);
  const CELL_H = 28;
  const PL = 110 + TOTAL_COL_W, PT = 30;  // PL 包含合计列宽
  const totalW = PL + displayWeeks.length * CELL_W + 20;
  const totalH = PT + products.length * CELL_H + 30;

  // 色阶：白→蓝
  function heatColor(v) {
    if (v <= 0) return '#f8fafc';
    const t = Math.pow(v / maxVal, 0.5);
    const r = Math.round(255 - t * (255 - 37));
    const g = Math.round(255 - t * (255 - 99));
    const b = Math.round(255 - t * (255 - 235));
    return `rgb(${r},${g},${b})`;
  }

  // 周表头
  const colHeaders = displayWeeks.map((wk, wi) =>
    `<text x="${PL + wi * CELL_W + CELL_W/2}" y="${PT-8}" text-anchor="middle" font-size="10" fill="#64748b">${wk}</text>`
  ).join('');

  // 行
  const cellRows = products.map((p, pi) => {
    const y = PT + pi * CELL_H;
    const cells = displayWeeks.map((wk, wi) => {
      const v = map[`${p}|${wk}`] || 0;
      const fill = heatColor(v);
      const textColor = v / maxVal > 0.5 ? '#fff' : '#334155';
      return `
        <rect x="${PL + wi*CELL_W}" y="${y}" width="${CELL_W-2}" height="${CELL_H-2}" rx="3" fill="${fill}"/>
        ${v > 0 ? `<text x="${PL + wi*CELL_W + CELL_W/2 - 1}" y="${y + CELL_H/2 + 4}" text-anchor="middle" font-size="9" fill="${textColor}" font-weight="600">${daNum(v)}</text>` : ''}
      `;
    }).join('');
    const rowTotal = displayWeeks.reduce((s, wk) => s + (map[`${p}|${wk}`] || 0), 0);
    // 合计放在产品名和数据列之间
    return `
      <text x="${PL - TOTAL_COL_W - 8}" y="${y + CELL_H/2 + 4}" text-anchor="end" font-size="10" fill="#334155" font-weight="600">${p}</text>
      <rect x="${PL - TOTAL_COL_W}" y="${y}" width="${TOTAL_COL_W - 4}" height="${CELL_H-2}" rx="3" fill="#eff6ff"/>
      <text x="${PL - TOTAL_COL_W/2 - 2}" y="${y + CELL_H/2 + 4}" text-anchor="middle" font-size="9" fill="#2563eb" font-weight="700">${daNum(rowTotal)}</text>
      ${cells}
    `;
  }).join('');

  // 底部列合计
  const colTotals = displayWeeks.map((wk, wi) => {
    const v = products.reduce((s, p) => s + (map[`${p}|${wk}`] || 0), 0);
    return `<text x="${PL + wi*CELL_W + CELL_W/2 - 1}" y="${PT + products.length*CELL_H + 16}" text-anchor="middle" font-size="9" fill="#2563eb" font-weight="600">${v > 0 ? daNum(v) : ''}</text>`;
  }).join('');

  container.innerHTML = `
    <div style="overflow-x:auto;">
      <svg viewBox="0 0 ${totalW} ${totalH}" style="width:${Math.max(totalW, W)}px;display:block;min-width:100%;">
        <text x="${PL - TOTAL_COL_W/2 - 2}" y="${PT-8}" text-anchor="middle" font-size="9" fill="#2563eb" font-weight="700">合计</text>
        ${colHeaders}
        ${cellRows}
        ${colTotals}
      </svg>
    </div>`;
}

// ─── 9. 综合效率矩阵表 ───────────────────────────────────────
function renderDAMatrix() {
  const container = document.getElementById('daMatrix');
  const stats = daGetProductStats();
  if (!stats.length) return;

  const total = stats.reduce((s, p) => ({
    credit: s.credit + p.credit, cost: s.cost + p.cost,
    settle: s.settle + p.settle, call: s.call + p.call,
    connect: s.connect + p.connect, sms: s.sms + p.sms,
    click: s.click + p.click, reg: s.reg + p.reg, apply: s.apply + p.apply
  }), { credit: 0, cost: 0, settle: 0, call: 0, connect: 0, sms: 0, click: 0, reg: 0, apply: 0 });
  total.profit = total.settle - total.cost;
  total.roi = total.cost > 0 ? total.settle / total.cost : 0;

  function metric(p) {
    const reach = p.call > 0 ? p.call : p.sms;
    return {
      clickRate:  reach > 0 ? (p.click / reach * 100).toFixed(2) + '%' : '-',
      regRate:    p.click > 0 ? (p.reg / p.click * 100).toFixed(2) + '%' : '-',
      applyRate:  p.reg > 0 ? (p.apply / p.reg * 100).toFixed(2) + '%' : '-',
      creditRate: p.apply > 0 ? (p.credit / p.apply * 100).toFixed(2) + '%' : '-',
      connectRate:p.call > 0 ? (p.connect / p.call * 100).toFixed(2) + '%' : '-',
      avgPrice:   p.credit > 0 ? (p.settle / p.credit).toFixed(1) : '-',
    };
  }

  const cols = [
    { key: 'name',     label: '产品' },
    { key: 'credit',   label: '过审量',  fmt: v => daNum(v) },
    { key: 'cost',     label: '成本',    fmt: v => daNum(v) },
    { key: 'settle',   label: '结算金额', fmt: v => daNum(v) },
    { key: 'profit',   label: '毛利',    fmt: v => daNum(v), colored: true },
    { key: 'roi',      label: 'ROI',     fmt: v => daFmt2(v), colored: true, threshold: 1 },
    { key: 'avgPrice', label: '过审均价', fmt: v => v + '元', metric: true },
    { key: 'connectRate', label: '接通率', metric: true },
    { key: 'clickRate',   label: '点击率', metric: true },
    { key: 'regRate',     label: '注册率', metric: true },
    { key: 'applyRate',   label: '申完率', metric: true },
    { key: 'creditRate',  label: '过审率', metric: true },
  ];

  const th = cols.map(c =>
    `<th style="padding:10px 14px;text-align:${c.key==='name'?'left':'right'};border-bottom:2px solid #e2e8f0;color:#64748b;font-size:12px;white-space:nowrap;background:#f8fafc;">${c.label}</th>`
  ).join('');

  const rows = [...stats, { ...total, name: '合计', isTotal: true }].map((p, ri) => {
    const m = metric(p);
    const isTotal = p.isTotal;
    const bg = isTotal ? '#f0f9ff' : ri % 2 === 0 ? '#fff' : '#fafafa';
    const fontW = isTotal ? '700' : '400';
    const borderTop = isTotal ? 'border-top:2px solid #2563eb;' : '';

    const tds = cols.map(c => {
      let val, style = '';
      if (c.key === 'name') {
        val = p.name;
        style = `text-align:left;font-weight:600;color:${isTotal?'#2563eb':'#1e293b'};`;
      } else if (c.metric) {
        val = m[c.key] || '-';
        style = 'text-align:right;color:#334155;';
      } else {
        const raw = p[c.key] ?? 0;
        val = c.fmt ? c.fmt(raw) : raw;
        if (c.colored) {
          const threshold = c.threshold ?? 0;
          style = `text-align:right;font-weight:600;color:${raw >= threshold ? '#059669' : '#dc2626'};`;
        } else {
          style = `text-align:right;color:#334155;`;
        }
      }
      return `<td style="padding:9px 14px;border-bottom:1px solid #f1f5f9;${borderTop}${style}font-weight:${fontW};white-space:nowrap;">${val}</td>`;
    }).join('');

    return `<tr style="background:${bg};">${tds}</tr>`;
  }).join('');

  container.innerHTML = `
    <table style="border-collapse:collapse;font-size:12px;width:100%;min-width:900px;">
      <thead><tr>${th}</tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}
