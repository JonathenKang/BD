let allData = [];
let filteredData = [];

// 趋势图表相关全局变量
let selectedMetrics = ['过审量', '点击率', '注册率', '申完率', '过审率', 'ROI'];
let trendGranularity = 'day'; // 'day' or 'week'
let trendSectionExpanded = false;

function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  showLoading(true);
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const text = e.target.result;
      parseCSV(text);
      showNotification('数据加载成功！共 ' + allData.length + ' 条记录', 'success');
      showLoading(false);
    } catch (error) {
      showNotification('文件解析失败：' + error.message, 'error');
      showLoading(false);
    }
  };
  reader.onerror = function() {
    showNotification('文件读取失败', 'error');
    showLoading(false);
  };
  reader.readAsText(file, 'GBK');
}

function parseCSVText(text) {
  const rows = [];
  const normalized = text.replace(/^\uFEFF/, '');
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];

    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\r') {
      if (normalized[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  rows.push(row);

  return rows.filter(r => r.some(value => String(value).trim() !== ''));
}

function parseCSV(text) {
  const rows = parseCSVText(text);
  if (rows.length === 0) return;

  const headers = rows[0].map(header => header.trim());

  allData = rows.slice(1).map(values => {
    const row = {};
    headers.forEach((header, i) => {
      row[header] = values[i] ? values[i].trim() : '';
    });
    return row;
  }).filter(row => Object.values(row).some(value => value !== ''));

  filteredData = allData;
  detailFiltered = [...allData];
  initColumns();
  initFilterOptions();
  renderDetailTable();
  renderStats();
  if (document.getElementById('pivotTab').classList.contains('active')) { renderPivotTable(); renderPivotTrend(); }
}

async function loadData() {
  try {
    showLoading(true);
    const response = await fetch('/api/data');
    if (!response.ok) throw new Error('服务器响应错误');
    allData = await response.json();

    if (allData.length === 0) {
      showEmptyState('暂无数据，请上传CSV文件');
      return;
    }

    filteredData = allData;
    detailFiltered = [...allData];
    initColumns();
    initFilterOptions();
    renderDetailTable();
    renderStats();
    if (document.getElementById('pivotTab').classList.contains('active')) { renderPivotTable(); renderPivotTrend(); }
    showLoading(false);
  } catch (error) {
    console.error('加载数据失败:', error);
    showEmptyState('数据加载失败：' + error.message);
  }
}

function showTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

  if (tabName === 'detail') {
    document.querySelector('.tab:nth-child(1)').classList.add('active');
    document.getElementById('detailTab').classList.add('active');
  } else if (tabName === 'pivot') {
    document.querySelector('.tab:nth-child(2)').classList.add('active');
    document.getElementById('pivotTab').classList.add('active');
    // 不重置状态，保持用户选择
    document.getElementById('pivotRowDim').value = pivotState.rowDim;
    document.getElementById('pivotColDim').value = pivotState.colDim;
    document.getElementById('pivotSortBy').value = pivotState.sortBy;
    initPivotMetricsDropdown();
    if (filteredData.length > 0) { renderPivotTable(); renderPivotTrend(); }
  } else if (tabName === 'weekly') {
    document.querySelector('.tab:nth-child(3)').classList.add('active');
    document.getElementById('weeklyTab').classList.add('active');
    if (filteredData.length > 0) renderWeeklyTrends();
  } else if (tabName === 'weeklyModel') {
    document.querySelector('.tab:nth-child(4)').classList.add('active');
    document.getElementById('weeklyModelTab').classList.add('active');
    if (filteredData.length > 0) renderWeeklyModelTrends();
  } else if (tabName === 'deepAnalysis') {
    document.querySelector('.tab:nth-child(5)').classList.add('active');
    document.getElementById('deepAnalysisTab').classList.add('active');
    if (filteredData.length > 0) renderDeepAnalysis();
  } else if (tabName === 'aiAnalysis') {
    document.querySelector('.tab:nth-child(6)').classList.add('active');
    document.getElementById('aiAnalysisTab').classList.add('active');
  } else if (tabName === 'settings') {
    document.querySelector('.tab:nth-child(7)').classList.add('active');
    document.getElementById('settingsTab').classList.add('active');
  }
}

function saveSettings() {
  // 保存模型关键词
  const text = document.getElementById('modelKeywords').value;
  const parsed = text.split('\n').map(k => k.trim()).filter(k => k);
  const seen = new Set();
  const duplicates = [];
  modelKeywords = parsed.filter(k => {
    if (seen.has(k)) { duplicates.push(k); return false; }
    seen.add(k);
    return true;
  });
  document.getElementById('modelKeywords').value = modelKeywords.join('\n');
  localStorage.setItem('modelKeywords', JSON.stringify(modelKeywords));

  // 保存主体映射表，格式：每行 "原名=标准名"
  const mapText = document.getElementById('subjectMapInput').value;
  subjectMap = {};
  mapText.split('\n').forEach(line => {
    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const k = line.slice(0, eqIdx).trim();
      const v = line.slice(eqIdx + 1).trim();
      if (k && v) subjectMap[k] = v;
    }
  });
  localStorage.setItem('subjectMap', JSON.stringify(subjectMap));

  // 保存主体显示顺序
  const orderText = document.getElementById('subjectOrderInput').value;
  subjectOrder = orderText.split('\n').map(s => s.trim()).filter(s => s);
  localStorage.setItem('subjectOrder', JSON.stringify(subjectOrder));

  // 保存产品名称映射表，格式：每行 "原名=标准名"
  const productMapText = document.getElementById('productMapInput').value;
  productMap = {};
  productMapText.split('\n').forEach(line => {
    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const k = line.slice(0, eqIdx).trim();
      const v = line.slice(eqIdx + 1).trim();
      if (k && v) productMap[k] = v;
    }
  });
  localStorage.setItem('productMap', JSON.stringify(productMap));

  // 保存AI配置
  const aiConfig = {
    baseURL: document.getElementById('aiBaseURL').value.trim(),
    apiKey: document.getElementById('aiAPIKey').value.trim(),
    model: document.getElementById('aiModel').value.trim()
  };
  localStorage.setItem('aiConfig', JSON.stringify(aiConfig));

  if (duplicates.length > 0) {
    showNotification(`设置已保存！已移除 ${duplicates.length} 个重复关键词`, 'success');
  } else {
    showNotification('设置已保存！', 'success');
  }

  if (allData.length > 0) {
    initFilterOptions();
    renderDetailTable();
    if (document.getElementById('pivotTab').classList.contains('active')) { renderPivotTable(); renderPivotTrend(); }
  }
}

function autoFillSubjectOrder() {
  if (allData.length === 0) {
    showNotification('请先加载数据', 'error');
    return;
  }
  const subjects = [...new Set(allData.map(r => extractModelSubject(r['模型名称'] || '')))].filter(s => s && s !== '-').sort();
  document.getElementById('subjectOrderInput').value = subjects.join('\n');
  showNotification(`已自动填充 ${subjects.length} 个主体`, 'success');
}

// 产品名称标准化（应用映射表）
function normalizeProduct(productName) {
  if (!productName) return productName;
  return productMap[productName] || productName;
}

// 按用户定义的顺序排序主体列表
function sortSubjectsByOrder(subjects) {
  if (!subjectOrder || subjectOrder.length === 0) {
    return subjects.sort();
  }
  const orderMap = {};
  subjectOrder.forEach((s, i) => { orderMap[s] = i; });
  return subjects.sort((a, b) => {
    const aIdx = orderMap[a] !== undefined ? orderMap[a] : 9999;
    const bIdx = orderMap[b] !== undefined ? orderMap[b] : 9999;
    if (aIdx !== bIdx) return aIdx - bIdx;
    return a.localeCompare(b);
  });
}

function loadSettings() {
  const saved = localStorage.getItem('modelKeywords');
  if (saved) {
    modelKeywords = JSON.parse(saved);
    document.getElementById('modelKeywords').value = modelKeywords.join('\n');
  }
  const savedMap = localStorage.getItem('subjectMap');
  if (savedMap) {
    subjectMap = JSON.parse(savedMap);
    const lines = Object.entries(subjectMap).map(([k, v]) => `${k}=${v}`).join('\n');
    document.getElementById('subjectMapInput').value = lines;
  }
  const savedOrder = localStorage.getItem('subjectOrder');
  if (savedOrder) {
    subjectOrder = JSON.parse(savedOrder);
    document.getElementById('subjectOrderInput').value = subjectOrder.join('\n');
  }
  const savedProductMap = localStorage.getItem('productMap');
  if (savedProductMap) {
    productMap = JSON.parse(savedProductMap);
    const lines = Object.entries(productMap).map(([k, v]) => `${k}=${v}`).join('\n');
    document.getElementById('productMapInput').value = lines;
  }
  // 读取AI配置
  const savedAiConfig = localStorage.getItem('aiConfig');
  if (savedAiConfig) {
    const cfg = JSON.parse(savedAiConfig);
    document.getElementById('aiBaseURL').value = cfg.baseURL || '';
    document.getElementById('aiAPIKey').value = cfg.apiKey || '';
    document.getElementById('aiModel').value = cfg.model || '';
  }
}

function sum(field) {
  return detailFiltered.reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
}

function fmt(n) {
  return Math.round(n).toLocaleString();
}

function renderStats() {
  const totalSettle = sum('结算金额');
  const totalCost = sum('成本');
  const totalCredit = sum('过审量');
  const avgROI = totalCost > 0 ? (totalSettle / totalCost).toFixed(2) : '-';
  const avgPrice = totalCredit > 0 ? (totalSettle / totalCredit).toFixed(2) : '-';

  document.getElementById('totalSms').textContent     = fmt(sum('短信到达量'));
  document.getElementById('totalCall').textContent    = fmt(sum('外呼量'));
  document.getElementById('totalConnect').textContent = fmt(sum('接通量'));
  document.getElementById('totalClick').textContent   = fmt(sum('点击'));
  document.getElementById('totalReg').textContent     = fmt(sum('注册量'));
  document.getElementById('totalApply').textContent   = fmt(sum('申完量'));
  document.getElementById('totalCredit').textContent  = fmt(totalCredit);
  document.getElementById('avgPrice').textContent     = avgPrice;
  document.getElementById('totalCost').textContent    = fmt(totalCost);
  document.getElementById('totalSettle').textContent  = fmt(totalSettle);
  document.getElementById('avgROI').textContent       = avgROI;
}

let displayColumns = [];
let modelKeywords = [];
let subjectMap = {}; // 模糊主体名 → 标准主体名，从 localStorage 读取
let subjectOrder = []; // 主体显示顺序，从 localStorage 读取
let productMap = {}; // 原始产品名 → 标准产品名，从 localStorage 读取
let currentPage = 1;
let pageSize = 20;
let detailFiltered = [];
let colKeyMap = {}; // 显示名 → 原始key

const REMOVE_COLS  = new Set(['数据源', '注册/接通', '模型上线日期', '申完/接通']);
const RENAME_MAP   = { '注册/点击': '注册率', '申完/注册': '申完率', '过审/申完': '过审率' };
const MOVE_TO_END  = ['成本', '结算金额', 'ROI'];

function buildColKeyMap() {
  // 根据 displayColumns 重建 colKeyMap
  colKeyMap = {};
  const reverseRename = Object.fromEntries(Object.entries(RENAME_MAP).map(([k, v]) => [v, k]));
  displayColumns.forEach(name => {
    if (name === '模型主体' || name === '得分') {
      colKeyMap[name] = null;
    } else {
      colKeyMap[name] = reverseRename[name] || name;
    }
  });
}

function buildDefaultColumns(dataKeys) {
  const cols = [];
  colKeyMap = {};
  dataKeys.forEach(key => {
    if (REMOVE_COLS.has(key)) return;
    if (MOVE_TO_END.includes(key)) return;
    const name = RENAME_MAP[key] || key;
    colKeyMap[name] = key;
    cols.push(name);
    if (key === '模型名称') {
      colKeyMap['模型主体'] = null;
      colKeyMap['得分'] = null;
      cols.push('模型主体', '得分');
    }
  });
  MOVE_TO_END.forEach(key => {
    const name = RENAME_MAP[key] || key;
    colKeyMap[name] = key;
    cols.push(name);
  });
  return cols;
}

function initColumns() {
  if (allData.length === 0) return;
  const dataKeys = Object.keys(allData[0]);
  const defaultCols = buildDefaultColumns(dataKeys);

  // 尝试从 localStorage 恢复列顺序
  const saved = localStorage.getItem('displayColumns');
  if (saved) {
    const savedCols = JSON.parse(saved);
    const valid = savedCols.filter(c => defaultCols.includes(c));
    const missing = defaultCols.filter(c => !valid.includes(c));
    let merged = [...valid, ...missing];
    // 强制把 成本/结算金额/ROI 移到末尾
    const endCols = ['成本', '结算金额', 'ROI'].filter(c => merged.includes(c));
    merged = merged.filter(c => !endCols.includes(c));
    displayColumns = [...merged, ...endCols];
  } else {
    displayColumns = defaultCols;
  }

  buildColKeyMap();
  saveDisplayColumns();
}

function saveDisplayColumns() {
  localStorage.setItem('displayColumns', JSON.stringify(displayColumns));
}

function initFilterOptions() {
  const products = [...new Set(filteredData.map(r => normalizeProduct(r['产品名称'])).filter(Boolean))].sort();
  const taskTypes = [...new Set(filteredData.map(r => r['任务类型']).filter(Boolean))].sort();
  const scores = [...new Set(filteredData.map(r => extractScore(r['模型名称'] || '')).filter(Boolean))].sort();

  // 提取所有模型主体，包括未识别的（-）
  const subjects = [...new Set(filteredData.map(r => extractModelSubject(r['模型名称'] || '')))].sort();
  populateSubjectOptions(subjects);

  const sel = (id, opts) => {
    const el = document.getElementById(id);
    const cur = el.value;
    el.innerHTML = `<option value="">全部${el.options[0].text.replace('全部','')}</option>` +
      opts.map(o => `<option value="${o}" ${o === cur ? 'selected' : ''}>${o}</option>`).join('');
  };

  sel('filterProduct', products);
  sel('filterTaskType', taskTypes);
  sel('filterScore', scores);
}

function extractModelSubject(modelName) {
  if (!modelName) return '-';

  let raw = null;

  // 查找 dk- 或 DK- 的位置
  const dkIndex = modelName.search(/[_-](?:dk|DK)-/i);
  if (dkIndex !== -1) {
    const startIndex = modelName.indexOf('-', dkIndex + 1) + 1;
    const afterDk = modelName.substring(startIndex);
    // 取 dk- 后面的部分，按 - 分割
    const parts = afterDk.split('-');

    // 判断：第二段是 ruleX 格式，且第三段是8位日期，则拼接三段
    if (parts.length >= 3 && /^rule[A-Z]$/i.test(parts[1]) && /^\d{8}$/.test(parts[2])) {
      raw = parts[0] + '-' + parts[1] + parts[2];
    } else if (parts.length >= 2) {
      raw = parts[0] + '-' + parts[1];
    } else if (parts.length === 1) {
      raw = parts[0];
    }
  }

  if (!raw) {
    // 没有 dk- 标识，从配置关键词中匹配
    for (const keyword of modelKeywords) {
      if (modelName.includes(keyword)) {
        raw = keyword;
        break;
      }
    }
  }

  if (!raw) return '-';

  // 查映射表，有映射就用标准名
  return subjectMap[raw] || raw;
}

function extractScore(modelName) {
  // 找到 -F- 或 -TAG- 之后的片段，连续收集只含 ABCDE 的部分并合并
  const match = modelName.match(/(?:-F-|-TAG-)([^_]+)/);
  if (!match) return 'All';

  const segments = match[1].split('-');
  let score = '';
  for (const seg of segments) {
    if (/^[ABCDE]+$/.test(seg)) {
      score += seg;
    } else {
      break;
    }
  }
  return score || 'All';
}

function applyDetailFilter() {
  const search    = document.getElementById('searchModel').value.toLowerCase();
  const product   = document.getElementById('filterProduct').value;
  const taskType  = document.getElementById('filterTaskType').value;
  const score     = document.getElementById('filterScore').value;
  const hideZero  = document.getElementById('hideZeroData').checked;
  const startDate = (document.getElementById('detailStartDate').value || '').replace(/-/g, '');
  const endDate   = (document.getElementById('detailEndDate').value || '').replace(/-/g, '');

  detailFiltered = filteredData.filter(row => {
    const modelName = row['模型名称'] || '';
    if (search   && !modelName.toLowerCase().includes(search)) return false;
    if (product  && normalizeProduct(row['产品名称']) !== product) return false;
    if (taskType && row['任务类型'] !== taskType)              return false;
    if (score    && extractScore(modelName) !== score)         return false;

    if (startDate || endDate) {
      const d = String(row['日期'] || '').replace(/-/g, '');
      if (startDate && d < startDate) return false;
      if (endDate   && d > endDate)   return false;
    }

    // 模型主体筛选
    if (selectedSubjects.length > 0) {
      const modelSubject = extractModelSubject(modelName);
      if (!selectedSubjects.includes(modelSubject)) return false;
    }

    // 隐藏无效数据：短信到达量、外呼量、接通量、点击、注册量、申完量、过审量全为0
    if (hideZero) {
      const sms = parseFloat(row['短信到达量'] || 0);
      const call = parseFloat(row['外呼量'] || 0);
      const connect = parseFloat(row['接通量'] || 0);
      const click = parseFloat(row['点击'] || 0);
      const reg = parseFloat(row['注册量'] || 0);
      const apply = parseFloat(row['申完量'] || 0);
      const credit = parseFloat(row['过审量'] || 0);

      if (sms === 0 && call === 0 && connect === 0 && click === 0 && reg === 0 && apply === 0 && credit === 0) {
        return false;
      }
    }

    return true;
  });

  updateCascadeOptions(product, taskType);
  currentPage = 1;
  renderDetailTable();
  renderStats();
  renderDetailTrend();
}

function updateCascadeOptions(selectedProduct, selectedTaskType) {
  // 按产品筛选后的数据 → 决定任务类型选项
  const byProduct = selectedProduct
    ? filteredData.filter(r => normalizeProduct(r['产品名称']) === selectedProduct)
    : filteredData;

  // 再按任务类型筛选 → 决定得分选项
  const byBoth = selectedTaskType
    ? byProduct.filter(r => r['任务类型'] === selectedTaskType)
    : byProduct;

  const taskTypes = [...new Set(byProduct.map(r => r['任务类型']).filter(Boolean))].sort();
  const scores    = [...new Set(byBoth.map(r => extractScore(r['模型名称'] || '')).filter(Boolean))].sort();

  const refresh = (id, opts, curVal) => {
    const el = document.getElementById(id);
    const placeholder = el.options[0]?.text || '';
    el.innerHTML = `<option value="">${placeholder}</option>` +
      opts.map(o => `<option value="${o}" ${o === curVal ? 'selected' : ''}>${o}</option>`).join('');
    // 如果当前选中值在新选项中不存在，则清空
    if (curVal && !opts.includes(curVal)) el.value = '';
  };

  refresh('filterTaskType', taskTypes, selectedTaskType);
  refresh('filterScore',    scores,    document.getElementById('filterScore').value);
}

function resetDetailFilter() {
  document.getElementById('searchModel').value     = '';
  document.getElementById('filterProduct').value   = '';
  document.getElementById('filterTaskType').value  = '';
  document.getElementById('filterScore').value     = '';
  document.getElementById('detailStartDate').value = '';
  document.getElementById('detailEndDate').value   = '';

  // 清空模型主体选择
  selectedSubjects = [];
  const checkboxes = document.querySelectorAll('#subjectOptions input[type="checkbox"]');
  checkboxes.forEach(cb => cb.checked = false);
  document.getElementById('subjectBtnText').textContent = '全部模型主体';

  detailFiltered = [...filteredData];
  initFilterOptions(); // 还原所有选项
  currentPage = 1;
  renderDetailTable();
  renderStats();
}

function renderDetailTable() {
  const table = document.getElementById('detailTable');
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');

  if (filteredData.length === 0) {
    // 无数据时清空表格，避免旧表头/列宽造成列重叠
    thead.innerHTML = '';
    tbody.innerHTML = '';
    return;
  }
  if (detailFiltered.length === 0) detailFiltered = [...filteredData];

  // 过滤无效列宽（历史残留或异常值会导致列挤压重叠）
  Object.keys(colWidths).forEach(k => {
    const w = Number(colWidths[k]);
    if (!Number.isFinite(w) || w < 60 || w > 1200) delete colWidths[k];
  });

  thead.innerHTML = '<tr>' + displayColumns.map((h, i) => {
    const w = colWidths[h] ? `style="width:${colWidths[h]}px"` : '';
    return `<th class="${h === '模型名称' ? 'col-model' : ''}" data-col="${h}" ${w}>
      <span class="th-label">${h}</span>
      <span class="col-resizer" onmousedown="startResize(event, '${h}')"></span>
    </th>`;
  }).join('') + '</tr>';
  applyColWidths();

  const totalPages = Math.ceil(detailFiltered.length / pageSize);
  const start = (currentPage - 1) * pageSize;
  const pageData = detailFiltered.slice(start, start + pageSize);

  tbody.innerHTML = pageData.map(row => {
    const modelName = row['模型名称'] || '';
    const modelSubject = extractModelSubject(modelName);
    const score = extractScore(modelName);

    return '<tr>' + displayColumns.map(h => {
      if (h === '模型名称') {
        return `<td class="col-model" title="${modelName}">${modelName}</td>`;
      }
      if (h === '模型主体') return `<td>${modelSubject}</td>`;
      if (h === '得分') return `<td>${score}</td>`;
      const key = colKeyMap[h] || h;
      const val = row[key];
      return `<td>${val !== undefined && val !== '' ? val : '-'}</td>`;
    }).join('') + '</tr>';
  }).join('');

  renderPagination(totalPages, detailFiltered.length);
}

function renderPagination(totalPages, total) {
  let pagination = document.getElementById('pagination');
  if (!pagination) {
    pagination = document.createElement('div');
    pagination.id = 'pagination';
    document.getElementById('detailTab').appendChild(pagination);
  }

  pagination.innerHTML = `
    <button onclick="changePage(1)" ${currentPage === 1 ? 'disabled' : ''}>«</button>
    <button onclick="changePage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''}>‹</button>
    <span>第 ${currentPage} / ${totalPages} 页 &nbsp;（共 ${total} 条）</span>
    <button onclick="changePage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''}>›</button>
    <button onclick="changePage(${totalPages})" ${currentPage === totalPages ? 'disabled' : ''}>»</button>
  `;
}

function changePage(page) {
  currentPage = page;
  renderDetailTable();
  document.querySelector('.table-container').scrollTop = 0;
}

function setPageSize(size) {
  pageSize = size;
  currentPage = 1;
  document.querySelectorAll('.page-size-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.textContent) === size);
  });
  renderDetailTable();
}

// 列宽管理
let colWidths = {};

function loadColWidths() {
  const saved = localStorage.getItem('colWidths');
  if (saved) colWidths = JSON.parse(saved);
}

function saveColWidths() {
  localStorage.setItem('colWidths', JSON.stringify(colWidths));
}

function applyColWidths() {
  const table = document.getElementById('detailTable');
  table.querySelectorAll('th[data-col]').forEach(th => {
    const col = th.getAttribute('data-col');
    if (colWidths[col]) th.style.width = colWidths[col] + 'px';
  });
}

// 拖拽调整列宽
let resizing = null;

function startResize(e, colName) {
  e.preventDefault();
  const th = e.target.closest('th');
  const startX = e.clientX;
  const startW = th.offsetWidth;

  resizing = { colName, th, startX, startW };

  document.addEventListener('mousemove', onResize);
  document.addEventListener('mouseup', stopResize);
}

function onResize(e) {
  if (!resizing) return;
  const newW = Math.max(40, resizing.startW + e.clientX - resizing.startX);
  resizing.th.style.width = newW + 'px';
}

function stopResize() {
  if (!resizing) return;
  colWidths[resizing.colName] = resizing.th.offsetWidth;
  saveColWidths();
  resizing = null;
  document.removeEventListener('mousemove', onResize);
  document.removeEventListener('mouseup', stopResize);
}

// ========== 数据透视 ==========

// ---- 列宽持久化 ----
let pivotColWidths = {};
function loadPivotColWidths() {
  try { pivotColWidths = JSON.parse(localStorage.getItem('pivotColWidths') || '{}'); } catch(e) {}
}
function savePivotColWidths() {
  localStorage.setItem('pivotColWidths', JSON.stringify(pivotColWidths));
}
loadPivotColWidths();

// ---- 列宽拖拽 ----
let pivotResizing = null;

function startPivotResize(e, colKey) {
  e.preventDefault();
  const th = e.target.closest('th');
  pivotResizing = { colKey, th, startX: e.clientX, startW: th.offsetWidth };
  document.addEventListener('mousemove', onPivotResize);
  document.addEventListener('mouseup', stopPivotResize);
}

function onPivotResize(e) {
  if (!pivotResizing) return;
  const delta = e.clientX - pivotResizing.startX;
  const newW = Math.max(40, pivotResizing.startW + delta);
  pivotResizing.th.style.width = newW + 'px';
  // 联动：同产品下其他指标列同步 delta
  const parts = pivotResizing.colKey.split('__');
  if (parts.length === 2) {
    const [prod, metric] = parts;
    pivotState.metrics.filter(m => m !== metric).forEach(m => {
      const linkedKey = prod + '__' + m;
      const linkedTh = document.querySelector(`th[data-pivot-col="${linkedKey}"]`);
      if (linkedTh) {
        const base = pivotColWidths[linkedKey] || 70;
        linkedTh.style.width = Math.max(40, base + delta) + 'px';
      }
    });
  }
}

function stopPivotResize() {
  if (!pivotResizing) return;
  const delta = pivotResizing.th.offsetWidth - pivotResizing.startW;
  pivotColWidths[pivotResizing.colKey] = pivotResizing.th.offsetWidth;
  // 保存联动列宽
  const parts = pivotResizing.colKey.split('__');
  if (parts.length === 2) {
    const [prod, metric] = parts;
    pivotState.metrics.filter(m => m !== metric).forEach(m => {
      const linkedKey = prod + '__' + m;
      pivotColWidths[linkedKey] = Math.max(40, (pivotColWidths[linkedKey] || 70) + delta);
    });
  }
  savePivotColWidths();
  pivotResizing = null;
  document.removeEventListener('mousemove', onPivotResize);
  document.removeEventListener('mouseup', stopPivotResize);
}

let pivotState = {
  rowDim: 'subject',
  colDim: 'product',
  metrics: ['credit', 'roi'],
  sortBy: 'credit',
  weekStart: null,  // null = 不限
  weekEnd: null
};

let pivotCurrentPage = 1;
let pivotPageSize = 20;

const PIVOT_METRICS_DEF = [
  { key:'sms',        label:'到达量' },
  { key:'call',       label:'外呼量' },
  { key:'connect',    label:'接通量' },
  { key:'click',      label:'点击' },
  { key:'reg',        label:'注册量' },
  { key:'apply',      label:'申完量' },
  { key:'credit',     label:'过审量' },
  { key:'roi',        label:'ROI' },
  { key:'cost',       label:'成本' },
  { key:'settle',     label:'结算金额' },
  { key:'profit',     label:'毛利' },
  { key:'clickRate',  label:'点击率' },
  { key:'regRate',    label:'注册率' },
  { key:'applyRate',  label:'申完率' },
  { key:'creditRate', label:'过审率' },
  { key:'avgPrice',   label:'均价' },
  { key:'costShare',  label:'成本占比', colOnly: true },
];

// ---- 工具 ----

function getPivotDimValue(row, dim) {
  if (dim === 'product')  return normalizeProduct(row['产品名称']) || '未知';
  if (dim === 'subject')  return extractModelSubject(row['模型名称'] || '') || '-';
  if (dim === 'taskType') return row['任务类型'] || '未知';
  if (dim === 'date') {
    const d = normalizeDateStr(row['日期'] || '');
    if (!d) return null;
    return d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8);
  }
  if (dim === 'week') {
    const wInfo = getCustomWeekLabel(row['日期'] || '');
    return wInfo ? wInfo.label : null;
  }
  return null;
}

function buildPivotData() {
  const { rowDim, colDim, sortBy, weekStart, weekEnd } = pivotState;
  const cells = {};   // rowKey -> colKey -> aggObj
  const rowKeySet = new Set();
  const colKeySet = new Set();

  const sourceData = (weekStart || weekEnd)
    ? filteredData.filter(row => {
        const wInfo = getCustomWeekLabel(row['日期'] || '');
        if (!wInfo) return false;
        if (weekStart && wInfo.label < weekStart) return false;
        if (weekEnd && wInfo.label > weekEnd) return false;
        return true;
      })
    : filteredData;

  sourceData.forEach(row => {
    const rk = getPivotDimValue(row, rowDim);
    if (rk === null || rk === undefined) return;
    const ck = colDim === 'none' ? '__total__' : getPivotDimValue(row, colDim);
    if (ck === null || ck === undefined) return;

    rowKeySet.add(rk);
    if (colDim !== 'none') colKeySet.add(ck);

    if (!cells[rk]) cells[rk] = {};
    if (!cells[rk][ck]) cells[rk][ck] = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
    aggAdd(cells[rk][ck], aggSumRow([row]));
  });

  let rowKeys = [...rowKeySet];

  // 排序
  if (rowDim === 'date') {
    rowKeys.sort();
  } else if (rowDim === 'week') {
    rowKeys.sort();
  } else if (rowDim === 'subject') {
    rowKeys = sortSubjectsByOrder(rowKeys);
  } else {
    rowKeys.sort((a, b) => {
      const sa = cells[a] || {};
      const sb = cells[b] || {};
      const getTotal = (c) => {
        let t = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
        Object.values(c).forEach(v => aggAdd(t, v));
        return t;
      };
      const ta = getTotal(sa), tb = getTotal(sb);
      if (sortBy === 'credit')  return tb.credit - ta.credit;
      if (sortBy === 'cost')    return tb.cost - ta.cost;
      if (sortBy === 'settle')  return tb.settle - ta.settle;
      if (sortBy === 'roi')     return (tb.cost>0?tb.settle/tb.cost:0) - (ta.cost>0?ta.settle/ta.cost:0);
      if (sortBy === 'profit')  return (tb.settle-tb.cost) - (ta.settle-ta.cost);
      return 0;
    });
  }

  let colKeys = colDim === 'none' ? [] : [...colKeySet];
  if (colDim === 'week') colKeys.sort();
  else if (colDim !== 'none') {
    // 按列合计过审量降序
    colKeys.sort((a, b) => {
      const va = rowKeys.reduce((s, rk) => s + (cells[rk]?.[a]?.credit||0), 0);
      const vb = rowKeys.reduce((s, rk) => s + (cells[rk]?.[b]?.credit||0), 0);
      return vb - va;
    });
  }

  // 总计行
  const grandTotal = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
  rowKeys.forEach(rk => {
    const rowCells = cells[rk] || {};
    const colsToSum = colDim === 'none' ? Object.values(rowCells) : Object.values(rowCells);
    colsToSum.forEach(c => aggAdd(grandTotal, c));
  });

  return { rowKeys, colKeys, cells, grandTotal };
}

function computeMetricValue(agg, key) {
  if (!agg) return null;
  if (key === 'profit')     return agg.settle - agg.cost;
  if (key === 'roi')        return agg.cost > 0 ? agg.settle / agg.cost : null;
  if (key === 'clickRate')  return agg.sms > 0 ? agg.click / agg.sms : null;
  if (key === 'regRate')    return agg.click > 0 ? agg.reg / agg.click : null;
  if (key === 'applyRate')  return agg.reg > 0 ? agg.apply / agg.reg : null;
  if (key === 'creditRate') return agg.apply > 0 ? agg.credit / agg.apply : null;
  if (key === 'avgPrice')   return agg.credit > 0 ? agg.settle / agg.credit : null;
  return agg[key] !== undefined ? agg[key] : null;
}

function renderPivotMetricCell(agg, key, isTotal, colTotalCost) {
  // 成本占比：需要列合计成本作为分母
  if (key === 'costShare') {
    if (!agg || !agg.cost || agg.cost <= 0 || !colTotalCost || colTotalCost <= 0) return '<td>-</td>';
    const pct = (agg.cost / colTotalCost * 100).toFixed(1) + '%';
    const fw = isTotal ? 'font-weight:700;' : '';
    return `<td style="text-align:center;${fw}">${pct}</td>`;
  }

  const val = computeMetricValue(agg, key);
  if (val === null || val === undefined) return '<td>-</td>';

  const rateKeys = ['clickRate','regRate','applyRate','creditRate'];
  const moneyKeys = ['cost','settle','profit'];

  // 判断是否有测试过：ROI不为null说明有成本数据，即测试过
  const hasTested = agg && computeMetricValue(agg, 'roi') !== null;

  let display;
  if (rateKeys.includes(key)) {
    display = (val * 100).toFixed(2) + '%';
  } else if (key === 'roi') {
    display = val.toFixed(2);
  } else if (key === 'avgPrice') {
    display = val.toFixed(2);
  } else if (moneyKeys.includes(key)) {
    const rounded = Math.round(val);
    display = rounded === 0 && !isTotal ? '-' : rounded.toLocaleString();
  } else {
    const rounded = Math.round(val);
    // 过审量特殊处理：如果有测试过（ROI不为null），即使为0也显示0
    if (key === 'credit' && hasTested) {
      display = rounded.toLocaleString();
    } else {
      display = rounded === 0 && !isTotal ? '-' : rounded.toLocaleString();
    }
  }

  let colorStyle = '';
  if (key === 'profit') colorStyle = val >= 0 ? 'color:#059669;' : 'color:#dc2626;';
  if (key === 'roi')    colorStyle = (val >= 1) ? 'color:#059669;' : 'color:#dc2626;';
  // 过审量颜色跟随ROI
  if (key === 'credit' && agg) {
    const roiVal = computeMetricValue(agg, 'roi');
    if (roiVal !== null) {
      colorStyle = (roiVal >= 1) ? 'color:#059669;' : 'color:#dc2626;';
    }
  }

  const fw = isTotal ? 'font-weight:700;' : '';
  return `<td style="text-align:center;${colorStyle}${fw}">${display}</td>`;
}

function renderPivotTable(page) {
  const container = document.getElementById('pivotTableContainer');
  if (!container) return;
  if (filteredData.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">请先加载数据</div>';
    return;
  }

  initPivotWeekSelects();

  const { rowDim, colDim, metrics, sortBy } = pivotState;
  const { rowKeys: allRowKeys, colKeys, cells, grandTotal } = buildPivotData();

  const totalRows = allRowKeys.length;
  const limited = totalRows > pivotPageSize;
  if (page !== undefined) pivotCurrentPage = page;
  // 切换维度/筛选时重置到第1页
  if (page === undefined) pivotCurrentPage = 1;
  const totalPages = Math.max(1, Math.ceil(totalRows / pivotPageSize));
  if (pivotCurrentPage > totalPages) pivotCurrentPage = totalPages;
  const rowKeys = allRowKeys.slice((pivotCurrentPage - 1) * pivotPageSize, pivotCurrentPage * pivotPageSize);

  // 日期提示
  const dateWarning = document.getElementById('pivotDateWarning');
  if (dateWarning) dateWarning.style.display = rowDim === 'date' ? '' : 'none';

  // 决定最终指标列表（展开模式去掉转化率；colOnly指标在无列维度时隐藏）
  const activeMetrics = PIVOT_METRICS_DEF.filter(m => {
    if (m.noExpand && colDim !== 'none') return false;
    if (m.colOnly && colDim === 'none') return false;
    return metrics.includes(m.key);
  });

  // ---- 构建表头 ----
  let thead = '';
  const firstColLabel = { product:'产品', subject:'模型主体', taskType:'任务类型', date:'日期', week:'周次' }[rowDim] || '行标签';

  if (colDim === 'none') {
    // 单行表头
    const rowW = pivotColWidths['__row__'] || 240;
    thead = `<tr>
      <th data-pivot-col="__row__" style="position:relative;text-align:left;width:${rowW}px;min-width:40px;">
        ${firstColLabel}
        <span class="col-resizer" onmousedown="startPivotResize(event,'__row__')"></span>
      </th>
      ${activeMetrics.map(m => {
        const key = 'metric_' + m.key;
        const w = pivotColWidths[key] || 70;
        return `<th data-pivot-col="${key}" style="position:relative;width:${w}px;min-width:40px;">${m.label}<span class="col-resizer" onmousedown="startPivotResize(event,'${key}')"></span></th>`;
      }).join('')}
    </tr>`;
  } else {
    // 两行表头：第一行合并列，第二行指标子列
    const colLabel = { product:'产品', subject:'模型主体', taskType:'任务类型', week:'周次' }[colDim] || colDim;
    const span = activeMetrics.length;
    const rowW = pivotColWidths['__row__'] || 240;
    thead = `<tr>
      <th rowspan="2" data-pivot-col="__row__" style="position:relative;text-align:left;width:${rowW}px;min-width:40px;">
        ${firstColLabel}
        <span class="col-resizer" onmousedown="startPivotResize(event,'__row__')"></span>
      </th>
      ${colKeys.map(ck => `<th colspan="${span}" class="pivot-col-group">${ck}</th>`).join('')}
      <th colspan="${span}" class="pivot-col-total">合计</th>
    </tr>
    <tr>
      ${colKeys.flatMap(ck => activeMetrics.map(m => {
        const key = ck + '__' + m.key;
        const w = pivotColWidths[key] || 70;
        return `<th data-pivot-col="${key}" style="position:relative;width:${w}px;min-width:40px;">${m.label}<span class="col-resizer" onmousedown="startPivotResize(event,'${key}')"></span></th>`;
      })).join('')}
      ${activeMetrics.map(m => {
        const key = '__total__' + m.key;
        const w = pivotColWidths[key] || 70;
        return `<th data-pivot-col="${key}" class="pivot-col-total" style="position:relative;width:${w}px;min-width:40px;">${m.label}<span class="col-resizer" onmousedown="startPivotResize(event,'${key}')"></span></th>`;
      }).join('')}
    </tr>`;
  }

  // ---- 构建数据行 ----
  // 预计算各列合计（用于成本占比）
  const colTotalMap = {};
  if (colDim !== 'none') {
    colKeys.forEach(ck => {
      const ct = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
      allRowKeys.forEach(rk => { if (cells[rk]?.[ck]) aggAdd(ct, cells[rk][ck]); });
      colTotalMap[ck] = ct;
    });
  }

  const dataRows = rowKeys.map((rk, ri) => {
    const bg = ri % 2 === 0 ? '' : 'background:#fafbff;';
    if (colDim === 'none') {
      const agg = cells[rk]?.['__total__'] || null;
      return `<tr style="${bg}">
        <td style="font-weight:500;white-space:nowrap;">${rk}</td>
        ${activeMetrics.map(m => renderPivotMetricCell(agg, m.key, false)).join('')}
      </tr>`;
    } else {
      const rowTotal = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
      const colCells = colKeys.map(ck => {
        const agg = cells[rk]?.[ck] || null;
        if (agg) aggAdd(rowTotal, agg);
        const colTotalCost = colTotalMap[ck]?.cost || 0;
        return activeMetrics.map(m => renderPivotMetricCell(agg, m.key, false, m.key === 'costShare' ? colTotalCost : undefined)).join('');
      });
      return `<tr style="${bg}">
        <td style="font-weight:500;white-space:nowrap;">${rk}</td>
        ${colCells.join('')}
        ${activeMetrics.map(m => renderPivotMetricCell(rowTotal, m.key, false)).join('')}
      </tr>`;
    }
  }).join('');

  // ---- 总计行 ----
  let totalRow = '';
  if (colDim === 'none') {
    totalRow = `<tr class="pivot-grand-total">
      <td style="white-space:nowrap;">总计</td>
      ${activeMetrics.map(m => renderPivotMetricCell(grandTotal, m.key, true)).join('')}
    </tr>`;
  } else {
    const colTotals = colKeys.map(ck => {
      const ct = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
      allRowKeys.forEach(rk => { if (cells[rk]?.[ck]) aggAdd(ct, cells[rk][ck]); });
      return activeMetrics.map(m => renderPivotMetricCell(ct, m.key, true)).join('');
    });
    totalRow = `<tr class="pivot-grand-total">
      <td style="white-space:nowrap;">总计</td>
      ${colTotals.join('')}
      ${activeMetrics.map(m => renderPivotMetricCell(grandTotal, m.key, true)).join('')}
    </tr>`;
  }

  container.innerHTML = `
    <table class="pivot-table">
      <thead>${thead}</thead>
      <tbody>${dataRows}${totalRow}</tbody>
    </table>`;

  // 拖拽横向滚动
  const wrap = document.querySelector('.pivot-table-wrap');
  if (wrap && !wrap._dragScrollBound) {
    wrap._dragScrollBound = true;
    let isDown = false, startX, scrollLeft;
    wrap.addEventListener('mousedown', e => {
      if (e.target.closest('.col-resizer')) return;
      isDown = true; wrap.style.cursor = 'grabbing';
      startX = e.pageX - wrap.offsetLeft; scrollLeft = wrap.scrollLeft;
    });
    wrap.addEventListener('mouseleave', () => { isDown = false; wrap.style.cursor = 'grab'; });
    wrap.addEventListener('mouseup', () => { isDown = false; wrap.style.cursor = 'grab'; });
    wrap.addEventListener('mousemove', e => {
      if (!isDown) return; e.preventDefault();
      wrap.scrollLeft = scrollLeft - (e.pageX - wrap.offsetLeft - startX);
    });
  }

  // ---- 翻页控件 ----
  const pagination = document.getElementById('pivotPagination');
  if (pagination) {
    pagination.style.display = 'flex';
    pagination.innerHTML = `
      <div class="page-size-btns">
        <span>每页</span>
        <button class="page-size-btn ${pivotPageSize===10?'active':''}" onclick="setPivotPageSize(10)">10</button>
        <button class="page-size-btn ${pivotPageSize===20?'active':''}" onclick="setPivotPageSize(20)">20</button>
        <button class="page-size-btn ${pivotPageSize===50?'active':''}" onclick="setPivotPageSize(50)">50</button>
        <span>条</span>
      </div>
      ${totalPages > 1 ? `
        <button onclick="changePivotPage(1)" ${pivotCurrentPage === 1 ? 'disabled' : ''}>«</button>
        <button onclick="changePivotPage(${pivotCurrentPage - 1})" ${pivotCurrentPage === 1 ? 'disabled' : ''}>‹</button>
        <span>第 ${pivotCurrentPage} / ${totalPages} 页 &nbsp;（共 ${totalRows} 行）</span>
        <button onclick="changePivotPage(${pivotCurrentPage + 1})" ${pivotCurrentPage === totalPages ? 'disabled' : ''}>›</button>
        <button onclick="changePivotPage(${totalPages})" ${pivotCurrentPage === totalPages ? 'disabled' : ''}>»</button>
      ` : `<span>共 ${totalRows} 行</span>`}
    `;
  }
}

function changePivotPage(page) {
  renderPivotTable(page);
  document.querySelector('.pivot-table-wrap').scrollTop = 0;
}

function setPivotPageSize(size) {
  pivotPageSize = size;
  pivotCurrentPage = 1;
  renderPivotTable();
}

function initPivotMetricsDropdown() {
  const container = document.getElementById('pivotMetricsOptions');
  if (!container) return;
  // 只放非 noExpand 指标到多选列表（转化率自动随展开模式控制）
  const selectable = PIVOT_METRICS_DEF.filter(m => !m.noExpand);
  container.innerHTML = selectable.map(m => `
    <label class="multi-select-option">
      <input type="checkbox" value="${m.key}" ${pivotState.metrics.includes(m.key) ? 'checked' : ''}
        onchange="onPivotMetricChange()">
      <span>${m.label}</span>
    </label>
  `).join('');
  updatePivotMetricsBtnText();
}

function onPivotMetricChange() {
  const checked = [...document.querySelectorAll('#pivotMetricsOptions input:checked')].map(cb => cb.value);
  pivotState.metrics = checked.length > 0 ? checked : pivotState.metrics;
  updatePivotMetricsBtnText();
  renderPivotTable();
}

function updatePivotMetricsBtnText() {
  const btn = document.getElementById('pivotMetricsBtnText');
  if (!btn) return;
  const selectable = PIVOT_METRICS_DEF.filter(m => !m.noExpand);
  const selected = selectable.filter(m => pivotState.metrics.includes(m.key));
  btn.textContent = selected.length === selectable.length ? '全部指标' : `已选 ${selected.length} 项`;
}

function togglePivotMetricsDropdown() {
  const dd = document.getElementById('pivotMetricsDropdown');
  const btn = document.getElementById('pivotMetricsBtn');
  const showing = dd.style.display !== 'none' && dd.style.display !== '';
  dd.style.display = showing ? 'none' : 'block';
  if (btn) btn.classList.toggle('active', !showing);
}

// 点击外部关闭
document.addEventListener('click', function(e) {
  const wrap = document.querySelector('.pivot-metrics-btn-wrap');
  if (wrap && !wrap.contains(e.target)) {
    const dd = document.getElementById('pivotMetricsDropdown');
    if (dd) dd.style.display = 'none';
    const btn = document.getElementById('pivotMetricsBtn');
    if (btn) btn.classList.remove('active');
  }
});

function pivotSelectAllMetrics() {
  document.querySelectorAll('#pivotMetricsOptions input').forEach(cb => cb.checked = true);
  onPivotMetricChange();
}

function pivotClearMetrics() {
  document.querySelectorAll('#pivotMetricsOptions input').forEach(cb => cb.checked = false);
  // 至少保留过审量
  const creditCb = document.querySelector('#pivotMetricsOptions input[value="credit"]');
  if (creditCb) creditCb.checked = true;
  onPivotMetricChange();
}

function onPivotCtrlChange() {
  const rowSel = document.getElementById('pivotRowDim');
  const colSel = document.getElementById('pivotColDim');
  const sortSel = document.getElementById('pivotSortBy');
  if (!rowSel) return;

  const newRow = rowSel.value;
  let newCol = colSel ? colSel.value : 'none';

  if (newCol !== 'none' && newCol === newRow) {
    alert('行维度和列维度不能相同，已自动重置列维度');
    colSel.value = 'none';
    newCol = 'none';
  }

  pivotState.rowDim = newRow;
  pivotState.colDim = newCol;
  pivotState.sortBy = sortSel ? sortSel.value : 'credit';
  // 切换维度时重置周筛选
  pivotState.weekStart = null;
  pivotState.weekEnd = null;
  renderPivotTable();
}

function resetPivotFilters() {
  pivotState.rowDim = 'subject';
  pivotState.colDim = 'product';
  pivotState.metrics = ['credit', 'roi'];
  pivotState.sortBy = 'credit';
  pivotState.weekStart = null;
  pivotState.weekEnd = null;
  document.getElementById('pivotRowDim').value = 'subject';
  document.getElementById('pivotColDim').value = 'product';
  document.getElementById('pivotSortBy').value = 'credit';
  document.getElementById('pivotWeekStart').value = '';
  document.getElementById('pivotWeekEnd').value = '';
  initPivotMetricsDropdown();
  renderPivotTable();
  renderPivotTrend();
}

// ---- 周次筛选 ----

function getAllPivotWeeks() {
  const weekSet = new Set();
  filteredData.forEach(row => {
    const wInfo = getCustomWeekLabel(row['日期'] || '');
    if (wInfo) weekSet.add(wInfo.label);
  });
  return [...weekSet].sort();
}

function getWeekMonday(weekLabel) {
  const num = parseInt(weekLabel.replace('W', ''), 10);
  if (isNaN(num)) return '';
  const mon = new Date(WEEK_START);
  mon.setDate(WEEK_START.getDate() + (num - 1) * 7);
  return mon.toISOString().slice(0, 10);
}

function initPivotWeekSelects() {
  const weeks = getAllPivotWeeks();
  const startSel = document.getElementById('pivotWeekStart');
  const endSel = document.getElementById('pivotWeekEnd');
  if (!startSel || !endSel) return;
  const curStart = startSel.value;
  const curEnd = endSel.value;
  const opts = '<option value="">全部</option>' +
    weeks.map(w => {
      const mon = getWeekMonday(w);
      const d = mon ? new Date(mon) : null;
      const label = d ? `${w} · ${d.getMonth() + 1}/${d.getDate()}` : w;
      return `<option value="${w}">${label}</option>`;
    }).join('');
  startSel.innerHTML = opts;
  endSel.innerHTML = opts;
  if (curStart && weeks.includes(curStart)) startSel.value = curStart;
  if (curEnd && weeks.includes(curEnd)) endSel.value = curEnd;
}

function onPivotWeekChange() {
  pivotState.weekStart = document.getElementById('pivotWeekStart').value || null;
  pivotState.weekEnd = document.getElementById('pivotWeekEnd').value || null;
  renderPivotTable();
}
function exportPivotCSV() {
  const { rowDim, colDim, metrics } = pivotState;
  const { rowKeys, colKeys, cells, grandTotal } = buildPivotData(); // 不截断

  const activeMetrics = PIVOT_METRICS_DEF.filter(m => {
    if (m.noExpand && colDim !== 'none') return false;
    if (m.colOnly && colDim === 'none') return false;
    return metrics.includes(m.key);
  });

  const firstColLabel = { product:'产品', subject:'模型主体', taskType:'任务类型', date:'日期', week:'周次' }[rowDim] || '行标签';

  const csvRows = [];

  if (colDim === 'none') {
    csvRows.push([firstColLabel, ...activeMetrics.map(m => m.label)].join(','));
    rowKeys.forEach(rk => {
      const agg = cells[rk]?.['__total__'] || {};
      const vals = activeMetrics.map(m => {
        const v = computeMetricValue(agg, m.key);
        if (v === null || v === undefined) return '';
        const rateKeys = ['clickRate','regRate','applyRate','creditRate'];
        if (rateKeys.includes(m.key)) return (v * 100).toFixed(2) + '%';
        if (m.key === 'roi') return v.toFixed(2);
        return Math.round(v);
      });
      csvRows.push([rk, ...vals].join(','));
    });
    // 总计行
    const gVals = activeMetrics.map(m => {
      const v = computeMetricValue(grandTotal, m.key);
      if (v === null || v === undefined) return '';
      const rateKeys = ['clickRate','regRate','applyRate','creditRate'];
      if (rateKeys.includes(m.key)) return (v * 100).toFixed(2) + '%';
      if (m.key === 'roi') return v.toFixed(2);
      return Math.round(v);
    });
    csvRows.push(['总计', ...gVals].join(','));
  } else {
    // 展开模式：列头用 "列值_指标"
    const subHeaders = colKeys.flatMap(ck => activeMetrics.map(m => `${ck}_${m.label}`));
    subHeaders.push(...activeMetrics.map(m => `合计_${m.label}`));
    csvRows.push([firstColLabel, ...subHeaders].join(','));

    // 预计算各列合计（用于成本占比）
    const colTotalMap = {};
    colKeys.forEach(ck => {
      const ct = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
      rowKeys.forEach(rk => { if (cells[rk]?.[ck]) aggAdd(ct, cells[rk][ck]); });
      colTotalMap[ck] = ct;
    });

    rowKeys.forEach(rk => {
      const rowTotal = { sms:0, call:0, connect:0, click:0, reg:0, apply:0, credit:0, cost:0, settle:0 };
      const colVals = colKeys.flatMap(ck => {
        const agg = cells[rk]?.[ck] || {};
        if (cells[rk]?.[ck]) aggAdd(rowTotal, cells[rk][ck]);
        const colTotalCost = colTotalMap[ck]?.cost || 0;
        return activeMetrics.map(m => {
          if (m.key === 'costShare') {
            if (!agg.cost || agg.cost <= 0 || colTotalCost <= 0) return '';
            return (agg.cost / colTotalCost * 100).toFixed(1) + '%';
          }
          const v = computeMetricValue(agg, m.key);
          if (v === null || v === undefined) return '';
          if (m.key === 'roi') return v.toFixed(2);
          return Math.round(v);
        });
      });
      const totalVals = activeMetrics.map(m => {
        if (m.key === 'costShare') return '';
        const v = computeMetricValue(rowTotal, m.key);
        if (v === null || v === undefined) return '';
        if (m.key === 'roi') return v.toFixed(2);
        return Math.round(v);
      });
      csvRows.push([rk, ...colVals, ...totalVals].join(','));
    });

    // 总计行
    const colTotalVals = colKeys.flatMap(ck => {
      const ct = colTotalMap[ck];
      return activeMetrics.map(m => {
        if (m.key === 'costShare') return '';
        const v = computeMetricValue(ct, m.key);
        if (v === null || v === undefined) return '';
        if (m.key === 'roi') return v.toFixed(2);
        return Math.round(v);
      });
    });
    const gVals = activeMetrics.map(m => {
      if (m.key === 'costShare') return '';
      const v = computeMetricValue(grandTotal, m.key);
      if (v === null || v === undefined) return '';
      if (m.key === 'roi') return v.toFixed(2);
      return Math.round(v);
    });
    csvRows.push(['总计', ...colTotalVals, ...gVals].join(','));
  }

  const csvContent = '\uFEFF' + csvRows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.setAttribute('href', URL.createObjectURL(blob));
  const rowLabel = { product:'产品', subject:'模型主体', taskType:'任务类型', date:'日期', week:'周次' }[rowDim];
  const colLabel = colDim === 'none' ? '不展开' : { product:'产品', subject:'模型主体', taskType:'任务类型', week:'周次' }[colDim];
  link.setAttribute('download', `数据透视_${rowLabel}×${colLabel}_${new Date().toISOString().slice(0,10)}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ========== 透视趋势图 ==========

// 趋势图筛选状态：null 表示全选
let trendSelectedProducts = null;
let trendSelectedSubjects = null;

function buildPivotWeeklyData() {
  const map = {}; // "产品|主体" -> { weekLabel -> {credit, cost, settle} }
  filteredData.forEach(r => {
    const subj = extractModelSubject(r['模型名称'] || '');
    if (!subj || subj === '-') return;
    const prod = normalizeProduct(r['产品名称']) || '未知';
    const wInfo = getCustomWeekLabel(r['日期']);
    if (!wInfo) return;
    const key = prod + '|' + subj;
    if (!map[key]) map[key] = {};
    if (!map[key][wInfo.label]) map[key][wInfo.label] = { credit: 0, cost: 0, settle: 0 };
    map[key][wInfo.label].credit += parseFloat(r['过审量'] || 0);
    map[key][wInfo.label].cost   += parseFloat(r['成本'] || 0);
    map[key][wInfo.label].settle += parseFloat(r['结算金额'] || 0);
  });
  const allKeys = Object.keys(map).sort((a, b) => {
    const [pA, sA] = a.split('|'), [pB, sB] = b.split('|');
    if (pA !== pB) return pA.localeCompare(pB);
    const orderMap = {};
    (subjectOrder || []).forEach((s, i) => { orderMap[s] = i; });
    const iA = orderMap[sA] !== undefined ? orderMap[sA] : 9999;
    const iB = orderMap[sB] !== undefined ? orderMap[sB] : 9999;
    if (iA !== iB) return iA - iB;
    return sA.localeCompare(sB);
  });
  return { map, allKeys };
}

// 构建产品下拉列表
function buildTrendProductUI(allKeys) {
  const list = document.getElementById('trendProductList');
  if (!list) return;
  const products = [...new Set(allKeys.map(k => k.split('|')[0]))].sort();
  const prevSel = trendSelectedProducts ? new Set(trendSelectedProducts) : null;
  list.innerHTML = products.map(p => {
    const checked = !prevSel || prevSel.has(p);
    return `<label style="font-size:12px;cursor:pointer;display:block;padding:4px 6px;border-radius:4px;">
      <input type="checkbox" class="trend-product-cb" value="${p}" ${checked ? 'checked' : ''} style="margin-right:6px;">${p}
    </label>`;
  }).join('');
  const sa = document.getElementById('trendProductSelectAll');
  if (sa) sa.checked = !prevSel || products.every(p => prevSel.has(p));
  updateTrendProductBtnText();
}

// 构建主体下拉列表
function buildTrendSubjectUI(allKeys) {
  const list = document.getElementById('trendSubjectList');
  if (!list) return;
  const subjects = [...new Set(allKeys.map(k => k.split('|')[1]))];
  const sorted = sortSubjectsByOrder(subjects);
  const prevSel = trendSelectedSubjects ? new Set(trendSelectedSubjects) : null;
  list.innerHTML = sorted.map(s => {
    const checked = !prevSel || prevSel.has(s);
    return `<label style="font-size:12px;cursor:pointer;display:block;padding:4px 6px;border-radius:4px;">
      <input type="checkbox" class="trend-subject-cb" value="${s}" ${checked ? 'checked' : ''} style="margin-right:6px;">${s}
    </label>`;
  }).join('');
  const sa = document.getElementById('trendSubjectSelectAll');
  if (sa) sa.checked = !prevSel || sorted.every(s => prevSel.has(s));
  updateTrendSubjectBtnText();
}

function updateTrendProductBtnText() {
  const btn = document.getElementById('trendProductBtnText');
  if (!btn) return;
  btn.textContent = !trendSelectedProducts ? '全部产品' : `已选 ${trendSelectedProducts.length} 个产品`;
}

function updateTrendSubjectBtnText() {
  const btn = document.getElementById('trendSubjectBtnText');
  if (!btn) return;
  btn.textContent = !trendSelectedSubjects ? '全部主体' : `已选 ${trendSelectedSubjects.length} 个主体`;
}

function toggleTrendProductDropdown() {
  const dd = document.getElementById('trendProductDropdown');
  if (!dd) return;
  const isHidden = dd.style.display === 'none' || dd.style.display === '';
  dd.style.display = isHidden ? 'flex' : 'none';
  if (!isHidden) return;
  dd.style.flexDirection = 'column';
}

function toggleTrendSubjectDropdown() {
  const dd = document.getElementById('trendSubjectDropdown');
  if (!dd) return;
  const isHidden = dd.style.display === 'none' || dd.style.display === '';
  dd.style.display = isHidden ? 'flex' : 'none';
  if (!isHidden) return;
  dd.style.flexDirection = 'column';
}

function toggleAllTrendProducts() {
  const checked = document.getElementById('trendProductSelectAll').checked;
  document.querySelectorAll('.trend-product-cb').forEach(cb => { cb.checked = checked; });
}

function toggleAllTrendSubjects() {
  const checked = document.getElementById('trendSubjectSelectAll').checked;
  document.querySelectorAll('.trend-subject-cb').forEach(cb => { cb.checked = checked; });
}

// 点击外部关闭产品/主体下拉
document.addEventListener('click', function(e) {
  const pc = document.getElementById('trendProductContainer');
  if (pc && !pc.contains(e.target)) {
    const dd = document.getElementById('trendProductDropdown');
    if (dd) dd.style.display = 'none';
  }
  const sc = document.getElementById('trendSubjectContainer');
  if (sc && !sc.contains(e.target)) {
    const dd = document.getElementById('trendSubjectDropdown');
    if (dd) dd.style.display = 'none';
  }
});

function applyTrendFilter() {
  // 读取产品选择
  const prodChecked = [...document.querySelectorAll('.trend-product-cb:checked')].map(cb => cb.value);
  const prodAll = [...document.querySelectorAll('.trend-product-cb')].map(cb => cb.value);
  trendSelectedProducts = prodChecked.length === prodAll.length ? null : prodChecked;

  // 读取主体选择
  const subjChecked = [...document.querySelectorAll('.trend-subject-cb:checked')].map(cb => cb.value);
  const subjAll = [...document.querySelectorAll('.trend-subject-cb')].map(cb => cb.value);
  trendSelectedSubjects = subjChecked.length === subjAll.length ? null : subjChecked;

  // 关闭下拉
  const pd = document.getElementById('trendProductDropdown');
  const sd = document.getElementById('trendSubjectDropdown');
  if (pd) pd.style.display = 'none';
  if (sd) sd.style.display = 'none';

  updateTrendProductBtnText();
  updateTrendSubjectBtnText();

  const { map, allKeys } = buildPivotWeeklyData();
  _drawBothPivotCharts(map, allKeys);
}

function renderPivotTrend() {
  const creditEl = document.getElementById('pivotTrendChart');
  const roiEl    = document.getElementById('pivotRoiTrendChart');
  if (!creditEl) return;
  if (filteredData.length === 0) {
    if (creditEl) creditEl.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">请先加载数据</div>';
    if (roiEl)    roiEl.innerHTML    = '<div style="text-align:center;padding:40px;color:#94a3b8;">请先加载数据</div>';
    return;
  }
  const { map, allKeys } = buildPivotWeeklyData();
  // 重置失效的筛选项
  if (trendSelectedProducts) {
    const allProds = [...new Set(allKeys.map(k => k.split('|')[0]))];
    trendSelectedProducts = trendSelectedProducts.filter(p => allProds.includes(p));
    if (trendSelectedProducts.length === 0) trendSelectedProducts = null;
  }
  if (trendSelectedSubjects) {
    const allSubjs = [...new Set(allKeys.map(k => k.split('|')[1]))];
    trendSelectedSubjects = trendSelectedSubjects.filter(s => allSubjs.includes(s));
    if (trendSelectedSubjects.length === 0) trendSelectedSubjects = null;
  }
  buildTrendProductUI(allKeys);
  buildTrendSubjectUI(allKeys);
  // 保存到全局供下拉框回调使用
  window._lastTrendMap = map;
  window._lastTrendKeys = allKeys;
  _drawBothPivotCharts(map, allKeys);
}

function _drawBothPivotCharts(map, allKeys) {
  // 按产品和主体筛选
  let activeKeys = allKeys;
  if (trendSelectedProducts && trendSelectedProducts.length > 0) {
    activeKeys = activeKeys.filter(k => trendSelectedProducts.includes(k.split('|')[0]));
  }
  if (trendSelectedSubjects && trendSelectedSubjects.length > 0) {
    activeKeys = activeKeys.filter(k => trendSelectedSubjects.includes(k.split('|')[1]));
  }
  const weekSet = new Set();
  activeKeys.forEach(k => Object.keys(map[k] || {}).forEach(w => weekSet.add(w)));
  const allWeeks = [...weekSet].sort();

  drawPivotLineChart('pivotTrendChart', activeKeys, allWeeks, map,
    d => d.credit > 0 ? d.credit : null,
    v => Math.abs(v) >= 1e4 ? (v / 1e4).toFixed(1) + 'w' : Math.round(v).toLocaleString(),
    '过审量', false);

  drawPivotLineChart('pivotRoiTrendChart', activeKeys, allWeeks, map,
    d => d.cost > 0 ? d.settle / d.cost : null,
    v => v.toFixed(2),
    'ROI', true, 'roiScaleMode');
}

function drawPivotLineChart(containerId, keys, allWeeks, map, getValue, fmtVal, yLabel, showBaseline, scaleModeElId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (keys.length === 0 || allWeeks.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">请选择至少一个组合</div>';
    return;
  }

  // 压缩方法
  const scaleMode = scaleModeElId ? (document.getElementById(scaleModeElId)?.value || 'linear') : 'linear';
  function compress(v) {
    if (v === null || v <= 0) return null;
    if (scaleMode === 'ln')   return Math.log(v + 1);
    if (scaleMode === 'sqrt') return Math.sqrt(v);
    if (scaleMode === 'cbrt') return Math.cbrt(v);
    return v;
  }
  function decompress(cv) {
    if (scaleMode === 'ln')   return Math.exp(cv) - 1;
    if (scaleMode === 'sqrt') return cv * cv;
    if (scaleMode === 'cbrt') return cv * cv * cv;
    return cv;
  }

  const COLORS = ['#2563eb','#ea580c','#7c3aed','#059669','#db2777','#0891b2','#d97706','#64748b','#dc2626','#0d9488',
                  '#4f46e5','#b45309','#0369a1','#15803d','#9333ea','#c2410c','#0e7490','#be123c','#047857','#1d4ed8',
                  '#92400e','#065f46','#7e22ce','#b91c1c','#0f766e','#1e40af','#78350f','#14532d','#6b21a8','#991b1b'];

  const W = container.clientWidth || 900;
  const H = 300;
  const PL = 72, PR = 30, PT = 30, PB = 44;
  const cW = W - PL - PR, cH = H - PT - PB;
  const n = allWeeks.length;
  const xS = n > 1 ? cW / (n - 1) : cW / 2;
  const xp = i => PL + i * xS;

  // 收集所有有效值确定 y 轴范围
  const allVals = keys.flatMap(k => allWeeks.map(w => {
    const d = (map[k] || {})[w];
    return d ? getValue(d) : null;
  })).filter(v => v !== null && v > 0);

  if (allVals.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    return;
  }

  // 压缩后的值域
  const allCVals = allVals.map(compress).filter(v => v !== null);
  let minC = Math.min(...allCVals);
  let maxC = Math.max(...allCVals);
  if (showBaseline) {
    const c1 = compress(1);
    minC = Math.min(minC, c1);
    maxC = Math.max(maxC, c1);
  }
  const spanC = maxC - minC || 1;
  // yp 接受原始值，内部压缩后映射
  const yp = v => {
    const cv = compress(v);
    if (cv === null) return PT;
    return PT + cH - ((cv - minC) / spanC) * cH;
  };

  const Y_TICKS = 5;
  const grid = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
    const y = PT + (cH / Y_TICKS) * i;
    const cv = maxC - (spanC / Y_TICKS) * i;
    const v = decompress(cv);
    return `<line x1="${PL}" y1="${y}" x2="${PL + cW}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>
             <text x="${PL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${fmtVal(v)}</text>`;
  }).join('');

  // ROI = 1 基准线
  const baselineEl = showBaseline && compress(1) > minC && compress(1) < maxC
    ? `<line x1="${PL}" y1="${yp(1)}" x2="${PL + cW}" y2="${yp(1)}" stroke="#f59e0b" stroke-width="1" stroke-dasharray="4,3"/>
       <text x="${PL + 4}" y="${yp(1) - 4}" font-size="10" fill="#f59e0b">ROI=1</text>`
    : '';

  const xTicks = allWeeks.map((w, i) => `
    <line x1="${xp(i)}" y1="${PT + cH}" x2="${xp(i)}" y2="${PT + cH + 4}" stroke="#cbd5e1"/>
    <text x="${xp(i)}" y="${PT + cH + 16}" text-anchor="middle" font-size="10" fill="#94a3b8">${w}</text>
  `).join('');

  const lines = keys.map((key, ki) => {
    const color = COLORS[ki % COLORS.length];
    const [prod, subj] = key.split('|');
    const vals = allWeeks.map(w => {
      const d = (map[key] || {})[w];
      return d ? getValue(d) : null;
    });
    let pathD = '';
    vals.forEach((v, i) => {
      if (v === null || v <= 0) return;
      pathD += (pathD === '' ? 'M' : 'L') + `${xp(i)},${yp(v)}`;
    });
    const dots = vals.map((v, i) => {
      if (v === null || v <= 0) return '';
      return `<circle cx="${xp(i)}" cy="${yp(v)}" r="3" fill="${color}" stroke="white" stroke-width="1.5"/>
              <text x="${xp(i)}" y="${yp(v) - 7}" text-anchor="middle" font-size="9" fill="${color}" font-weight="600">${fmtVal(v)}</text>`;
    }).join('');
    // 加透明宽路径用于 hover 检测
    const hoverPath = pathD ? `<path d="${pathD}" fill="none" stroke="transparent" stroke-width="12" style="cursor:pointer;" onmouseover="showLineTooltip(event,'${prod}','${subj}','${color}')" onmouseout="hideLineTooltip()"/>` : '';
    return pathD ? `${hoverPath}<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" style="pointer-events:none;"/>${dots}` : '';
  }).join('');

  // 图例
  const perRow = Math.max(1, Math.floor(cW / 200));
  const legendRows = Math.ceil(keys.length / perRow);
  const legendStep = cW / perRow;
  const legend = keys.map((key, ki) => {
    const color = COLORS[ki % COLORS.length];
    const [prod, subj] = key.split('|');
    const label = prod + ' / ' + subj;
    const row = Math.floor(ki / perRow);
    const col = ki % perRow;
    const lx = PL + col * legendStep;
    const ly = H + 14 + row * 16;
    return `<circle cx="${lx + 5}" cy="${ly}" r="4" fill="${color}"/>
            <text x="${lx + 13}" y="${ly + 4}" font-size="9" fill="#475569">${label}</text>`;
  }).join('');

  const totalH = H + legendRows * 16 + 20;

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${totalH}" style="width:100%;display:block;">
      ${grid}
      ${baselineEl}
      ${lines}
      <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT + cH}" stroke="#e2e8f0"/>
      <line x1="${PL}" y1="${PT + cH}" x2="${PL + cW}" y2="${PT + cH}" stroke="#e2e8f0"/>
      ${xTicks}
      <text x="${PL - 55}" y="${PT + cH / 2}" text-anchor="middle" font-size="11" fill="#475569" font-weight="600"
        transform="rotate(-90 ${PL - 55} ${PT + cH / 2})">${yLabel}</text>
      ${legend}
    </svg>`;
}

function showLineTooltip(e, prod, subj, color) {
  let tip = document.getElementById('lineTooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'lineTooltip';
    tip.style.cssText = 'position:fixed;pointer-events:none;background:rgba(30,41,59,0.92);color:white;padding:8px 12px;border-radius:8px;font-size:12px;line-height:1.6;z-index:9999;box-shadow:0 4px 12px rgba(0,0,0,0.3);max-width:260px;';
    document.body.appendChild(tip);
  }
  tip.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:6px;vertical-align:middle;"></span><strong>${prod}</strong><br><span style="padding-left:16px;color:#cbd5e1;">${subj}</span>`;
  tip.style.display = 'block';
  tip.style.left = (e.clientX + 14) + 'px';
  tip.style.top  = (e.clientY - 10) + 'px';
}

function hideLineTooltip() {
  const tip = document.getElementById('lineTooltip');
  if (tip) tip.style.display = 'none';
}

// ---- 保留的聚合工具函数（复用）----

// 模型主体多选功能
let selectedSubjects = [];

function aggSumRow(rows) {
  const s = { sms: 0, call: 0, connect: 0, click: 0, reg: 0, apply: 0, credit: 0, cost: 0, settle: 0 };
  rows.forEach(r => {
    s.sms     += parseFloat(r['短信到达量'] || 0);
    s.call    += parseFloat(r['外呼量']     || 0);
    s.connect += parseFloat(r['接通量']     || 0);
    s.click   += parseFloat(r['点击']       || 0);
    s.reg     += parseFloat(r['注册量']     || 0);
    s.apply   += parseFloat(r['申完量']     || 0);
    s.credit  += parseFloat(r['过审量']     || 0);
    s.cost    += parseFloat(r['成本']       || 0);
    s.settle  += parseFloat(r['结算金额']   || 0);
  });
  return s;
}

function aggAdd(a, b) {
  Object.keys(b).forEach(k => a[k] = (a[k] || 0) + (b[k] || 0));
}

loadSettings();
loadColWidths();
loadData();

// 同步 date input 的 value attribute，让 CSS :not([value]) 选择器生效
['detailStartDate', 'detailEndDate'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('change', () => {
    if (el.value) el.setAttribute('value', el.value);
    else el.removeAttribute('value');
  });
});

function toggleSubjectDropdown() {
  const dropdown = document.getElementById('subjectDropdown');
  const btn = document.querySelector('.multi-select-btn');
  dropdown.classList.toggle('show');
  btn.classList.toggle('active');
}

function filterSubjectOptions() {
  const search = document.getElementById('subjectSearch').value.toLowerCase();
  const options = document.querySelectorAll('.multi-select-option');
  options.forEach(opt => {
    const text = opt.textContent.toLowerCase();
    opt.style.display = text.includes(search) ? 'flex' : 'none';
  });
}

function selectAllSubjects() {
  const checkboxes = document.querySelectorAll('#subjectOptions input[type="checkbox"]');
  checkboxes.forEach(cb => cb.checked = true);
  updateSelectedSubjects();
}

function clearAllSubjects() {
  const checkboxes = document.querySelectorAll('#subjectOptions input[type="checkbox"]');
  checkboxes.forEach(cb => cb.checked = false);
  updateSelectedSubjects();
}

function updateSelectedSubjects() {
  const checkboxes = document.querySelectorAll('#subjectOptions input[type="checkbox"]:checked');
  selectedSubjects = Array.from(checkboxes).map(cb => cb.value);
  
  const btnText = document.getElementById('subjectBtnText');
  if (selectedSubjects.length === 0) {
    btnText.textContent = '全部模型主体';
  } else if (selectedSubjects.length === 1) {
    btnText.textContent = selectedSubjects[0];
  } else {
    btnText.textContent = `已选 ${selectedSubjects.length} 个`;
  }
}

function applySubjectFilter() {
  updateSelectedSubjects();
  toggleSubjectDropdown();
  applyDetailFilter();
}

function populateSubjectOptions(subjects) {
  const container = document.getElementById('subjectOptions');
  container.innerHTML = '';

  const sorted = sortSubjectsByOrder(subjects);
  sorted.forEach(subject => {
    const label = document.createElement('label');
    label.className = 'multi-select-option';
    label.innerHTML = `
      <input type="checkbox" value="${subject}" onchange="updateSelectedSubjects()">
      <span>${subject}</span>
    `;
    container.appendChild(label);
  });
}

// 点击外部关闭下拉框
document.addEventListener('click', function(e) {
  const wrapper = document.querySelector('.multi-select-wrapper');
  if (wrapper && !wrapper.contains(e.target)) {
    const dropdown = document.getElementById('subjectDropdown');
    const btn = document.querySelector('.multi-select-btn');
    if (dropdown) dropdown.classList.remove('show');
    if (btn) btn.classList.remove('active');
  }
});

// 辅助函数：显示加载状态
function showLoading(show) {
  let loader = document.getElementById('globalLoader');
  if (!loader) {
    loader = document.createElement('div');
    loader.id = 'globalLoader';
    loader.className = 'global-loader';
    loader.innerHTML = '<div class="loader-spinner"></div><div class="loader-text">加载中...</div>';
    document.body.appendChild(loader);
  }
  loader.style.display = show ? 'flex' : 'none';
}

// 辅助函数：显示空状态
function showEmptyState(message) {
  const detailTab = document.getElementById('detailTab');
  const emptyDiv = document.createElement('div');
  emptyDiv.className = 'empty-state';
  emptyDiv.innerHTML = `<div class="empty-icon">📭</div><div class="empty-text">${message}</div>`;
  detailTab.insertBefore(emptyDiv, detailTab.firstChild);
}

// ─── 周度趋势 ──────────────────────────────────────────────

// 将各种格式的日期统一为 YYYYMMDD 纯数字字符串
function normalizeDateStr(raw) {
  const d = String(raw || '').replace(/[-\/\.]/g, '').trim();
  if (d.length === 8 && /^\d{8}$/.test(d)) return d;
  const m = String(raw || '').match(/(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (m) return m[1] + m[2].padStart(2,'0') + m[3].padStart(2,'0');
  return '';
}

// 自定义周次：以 2026-01-05（周一）为第1周，每7天一周
const WEEK_START = new Date('2026-01-05');
const WEEK_END   = new Date('2026-12-31');

function getCustomWeekLabel(dateStr) {
  const s = String(dateStr || '').trim();
  if (!s) return null;
  // 支持 YYYY-MM-DD 和 YYYYMMDD 两种格式
  const normalized = normalizeDateStr(s);
  if (!normalized) return null;
  const d = new Date(normalized.slice(0, 4) + '-' + normalized.slice(4, 6) + '-' + normalized.slice(6, 8));
  if (isNaN(d)) return null;
  if (d < WEEK_START || d > WEEK_END) return null;
  const diffDays = Math.floor((d - WEEK_START) / 86400000);
  const weekNum = Math.floor(diffDays / 7) + 1;
  const monday = new Date(WEEK_START);
  monday.setDate(WEEK_START.getDate() + (weekNum - 1) * 7);
  return {
    label: `W${String(weekNum).padStart(2, '0')}`,
    sortKey: String(weekNum).padStart(2, '0'),
    monday: monday.toISOString().slice(0, 10)
  };
}

function aggregateWeeklyByProduct() {
  const byProdWeek = {};
  filteredData.forEach(r => {
    const prod = normalizeProduct(r['产品名称']) || '未知';
    const wInfo = getCustomWeekLabel(r['日期']);
    if (!wInfo) return;
    const key = `${prod}|${wInfo.sortKey}`;
    if (!byProdWeek[key]) {
      byProdWeek[key] = { product: prod, week: wInfo.label, sortKey: wInfo.sortKey, monday: wInfo.monday, credit: 0, settle: 0, cost: 0 };
    }
    byProdWeek[key].credit += parseFloat(r['过审量']) || 0;
    byProdWeek[key].settle += parseFloat(r['结算金额']) || 0;
    byProdWeek[key].cost   += parseFloat(r['成本']) || 0;
  });
  Object.values(byProdWeek).forEach(v => { v.profit = v.settle - v.cost; });

  const sorted = Object.values(byProdWeek).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const products = [...new Set(sorted.map(v => v.product))];
  const result = {};
  products.forEach(p => { result[p] = sorted.filter(v => v.product === p); });
  return result;
}

function renderWeeklyTrends() {
  const data = aggregateWeeklyByProduct();
  let allProducts = Object.keys(data);

  // 每次渲染都更新筛选 UI（保留已选状态）
  const prevSelected = selectedWeeklyProducts ? new Set(selectedWeeklyProducts) : null;
  buildProductFilterUI(allProducts);
  if (prevSelected) {
    selectedWeeklyProducts = allProducts.filter(p => prevSelected.has(p));
    document.querySelectorAll('.product-checkbox').forEach(cb => {
      cb.checked = prevSelected.has(cb.value);
    });
    const btn = document.getElementById('productFilterBtn');
    if (selectedWeeklyProducts.length === allProducts.length) {
      selectedWeeklyProducts = null;
      btn.textContent = '全部产品 ▾';
      document.getElementById('selectAllProducts').checked = true;
    } else {
      btn.textContent = `已选 ${selectedWeeklyProducts.length} 个产品 ▾`;
      document.getElementById('selectAllProducts').checked = false;
    }
  }

  // 应用产品筛选
  let products = selectedWeeklyProducts && selectedWeeklyProducts.length > 0
    ? allProducts.filter(p => selectedWeeklyProducts.includes(p))
    : allProducts;

  // 所有周次，按 sortKey 排序，不过滤首尾
  let allWeeks = [...new Map(
    Object.values(data).flat().map(v => [v.sortKey, v.week])
  ).entries()].sort((a, b) => a[0].localeCompare(b[0])).map(e => e[1]);

  if (allWeeks.length === 0) {
    document.getElementById('weeklyCredit').innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    document.getElementById('weeklyProfit').innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    return;
  }

  const COLORS = ['#2563eb','#ea580c','#7c3aed','#059669','#db2777','#0891b2','#d97706','#64748b','#dc2626','#0d9488'];

  function fmtNum(v) {
    if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1) + 'w';
    return Math.round(v).toLocaleString();
  }

  function drawLineChart(containerId, getValue, yLabel, showZeroLine) {
    const container = document.getElementById(containerId);
    const W = container.clientWidth || 600;
    const H = 300;
    const PL = 72, PR = 30, PT = 30, PB = 44;
    const cW = W - PL - PR, cH = H - PT - PB;
    const n = allWeeks.length;
    const xS = n > 1 ? cW / (n - 1) : cW / 2;

    const allVals = products.flatMap(p => (data[p] || []).map(v => getValue(v)));
    const maxV = Math.max(...allVals, 1);
    const minV = Math.min(...allVals, 0);
    const range = maxV - minV || 1;

    const xp = i => PL + i * xS;
    const yp = v => PT + cH - ((v - minV) / range) * cH;

    // Grid lines
    const Y_TICKS = 5;
    const grid = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
      const y = PT + (cH / Y_TICKS) * i;
      const v = maxV - (range / Y_TICKS) * i;
      return `<line x1="${PL}" y1="${y}" x2="${PL + cW}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>
               <text x="${PL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${fmtNum(v)}</text>`;
    }).join('');

    // Zero line
    const zeroLine = showZeroLine && minV < 0 && maxV > 0
      ? `<line x1="${PL}" y1="${yp(0)}" x2="${PL + cW}" y2="${yp(0)}" stroke="#fca5a5" stroke-width="1.5" stroke-dasharray="5,3"/>
         <text x="${PL + cW + 4}" y="${yp(0) + 4}" font-size="10" fill="#ef4444">0</text>`
      : '';

    // X ticks
    const xTicks = allWeeks.map((w, i) => `
      <line x1="${xp(i)}" y1="${PT + cH}" x2="${xp(i)}" y2="${PT + cH + 4}" stroke="#cbd5e1"/>
      <text x="${xp(i)}" y="${PT + cH + 16}" text-anchor="middle" font-size="10" fill="#94a3b8">${w}</text>
    `).join('');

    // Lines
    const lines = products.map((prod, pi) => {
      const color = COLORS[pi % COLORS.length];
      const prodData = data[prod] || [];
      const vals = allWeeks.map(w => {
        const item = prodData.find(v => v.week === w);
        return item ? getValue(item) : null;
      });

      // Build path, skip null segments
      let pathD = '';
      vals.forEach((v, i) => {
        if (v === null) return;
        pathD += (pathD === '' ? 'M' : 'L') + `${xp(i)},${yp(v)}`;
      });

      const dots = vals.map((v, i) => {
        if (v === null) return '';
        const dotColor = showZeroLine && v < 0 ? '#dc2626' : color;
        return `
          <circle cx="${xp(i)}" cy="${yp(v)}" r="3.5" fill="${dotColor}" stroke="white" stroke-width="1.5"/>
          <text x="${xp(i)}" y="${yp(v) - 8}" text-anchor="middle" font-size="9" fill="${dotColor}" font-weight="600">${fmtNum(v)}</text>
        `;
      }).join('');

      return pathD
        ? `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}`
        : '';
    }).join('');

    // Legend at bottom (两行显示)
    const halfIdx = Math.ceil(products.length / 2);
    const row1 = products.slice(0, halfIdx);
    const row2 = products.slice(halfIdx);
    const legendStep = Math.min(cW / halfIdx, 140);

    const legend = [
      ...row1.map((p, i) => {
        const color = COLORS[products.indexOf(p) % COLORS.length];
        const lx = PL + i * legendStep;
        return `<circle cx="${lx + 5}" cy="${H - 20}" r="4" fill="${color}"/>
                <text x="${lx + 12}" y="${H - 16}" font-size="10" fill="#475569">${p}</text>`;
      }),
      ...row2.map((p, i) => {
        const color = COLORS[products.indexOf(p) % COLORS.length];
        const lx = PL + i * legendStep;
        return `<circle cx="${lx + 5}" cy="${H - 6}" r="4" fill="${color}"/>
                <text x="${lx + 12}" y="${H - 2}" font-size="10" fill="#475569">${p}</text>`;
      })
    ].join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;">
        ${grid}
        ${zeroLine}
        ${lines}
        <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT + cH}" stroke="#e2e8f0"/>
        <line x1="${PL}" y1="${PT + cH}" x2="${PL + cW}" y2="${PT + cH}" stroke="#e2e8f0"/>
        ${xTicks}
        <text x="${PL - 55}" y="${PT + cH / 2}" text-anchor="middle" font-size="11" fill="#475569" font-weight="600"
          transform="rotate(-90 ${PL - 55} ${PT + cH / 2})">${yLabel}</text>
        ${legend}
      </svg>`;
  }

  drawLineChart('weeklyCredit', v => v.credit, '过审量', false);
  drawLineChart('weeklyProfit', v => v.profit, '毛利', true);
  drawLineChart('weeklyRoi', v => v.cost > 0 ? v.settle / v.cost : null, 'ROI', false);

  // Summary table
  renderWeeklyTable(data, allWeeks, products, COLORS);
}

function renderWeeklyTable(data, allWeeks, products, COLORS) {
  const showCredit = document.getElementById('showTableCredit')?.checked ?? true;
  const showProfit = document.getElementById('showTableProfit')?.checked ?? true;
  const showRoi = document.getElementById('showTableRoi')?.checked ?? true;

  const cols = [];
  if (showCredit) cols.push({ key: 'credit', label: '过审量' });
  if (showProfit) cols.push({ key: 'profit', label: '毛利' });
  if (showRoi) cols.push({ key: 'roi', label: 'ROI' });

  if (cols.length === 0) {
    document.getElementById('weeklyTable').innerHTML = '<div style="text-align:center;padding:20px;color:#94a3b8;">请至少选择一列显示</div>';
    return;
  }

  function fmtNum(v) {
    if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1) + 'w';
    return Math.round(v).toLocaleString();
  }

  // Build header
  let html = `<table style="width:100%;border-collapse:collapse;font-size:12px;">
    <thead>
      <tr style="background:#f8fafc;">
        <th style="padding:8px 12px;text-align:left;border-bottom:2px solid #e2e8f0;color:#64748b;white-space:nowrap;">周次</th>`;
  products.forEach((p, pi) => {
    const color = COLORS[pi % COLORS.length];
    html += `<th colspan="${cols.length}" style="padding:8px 12px;text-align:center;border-bottom:2px solid ${color};color:${color};white-space:nowrap;">${p}</th>`;
  });
  html += `<th colspan="${cols.length}" style="padding:8px 12px;text-align:center;border-bottom:2px solid #1e293b;color:#1e293b;font-weight:700;white-space:nowrap;">合计</th>`;
  html += '</tr><tr style="background:#f8fafc;">';
  html += `<th style="padding:4px 12px;text-align:left;border-bottom:1px solid #e2e8f0;color:#94a3b8;"></th>`;
  products.forEach(() => {
    cols.forEach(col => {
      html += `<th style="padding:4px 12px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;">${col.label}</th>`;
    });
  });
  cols.forEach(col => {
    html += `<th style="padding:4px 12px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-weight:600;">${col.label}</th>`;
  });
  html += '</tr></thead><tbody>';

  allWeeks.forEach((w, wi) => {
    const bg = wi % 2 === 0 ? '#ffffff' : '#f8fafc';
    html += `<tr style="background:${bg};">
      <td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;font-weight:600;color:#334155;white-space:nowrap;">${w}</td>`;
    let rowCredit = 0, rowCost = 0, rowSettle = 0;
    products.forEach(p => {
      const item = (data[p] || []).find(v => v.week === w);
      if (item) { rowCredit += item.credit; rowCost += item.cost; rowSettle += item.settle; }
      cols.forEach(col => {
        if (col.key === 'credit') {
          const credit = item ? item.credit : 0;
          html += `<td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;text-align:right;color:#334155;">${credit > 0 ? fmtNum(credit) : '-'}</td>`;
        } else if (col.key === 'profit') {
          const profit = item ? item.profit : 0;
          const profitColor = profit < 0 ? '#dc2626' : profit > 0 ? '#059669' : '#64748b';
          html += `<td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;text-align:right;color:${profitColor};font-weight:${profit !== 0 ? 600 : 400};">${item ? fmtNum(profit) : '-'}</td>`;
        } else if (col.key === 'roi') {
          const roi = item && item.cost > 0 ? item.settle / item.cost : null;
          const roiColor = roi !== null && roi < 1 ? '#dc2626' : roi !== null && roi >= 1 ? '#059669' : '#64748b';
          html += `<td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;text-align:right;color:${roiColor};font-weight:${roi !== null ? 600 : 400};">${roi !== null ? roi.toFixed(2) : '-'}</td>`;
        }
      });
    });
    // 合计列
    const rowProfit = rowSettle - rowCost;
    const rowRoi = rowCost > 0 ? rowSettle / rowCost : null;
    cols.forEach(col => {
      if (col.key === 'credit') {
        html += `<td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;color:#1e293b;">${rowCredit > 0 ? fmtNum(rowCredit) : '-'}</td>`;
      } else if (col.key === 'profit') {
        const c = rowProfit < 0 ? '#dc2626' : rowProfit > 0 ? '#059669' : '#64748b';
        html += `<td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;color:${c};">${fmtNum(rowProfit)}</td>`;
      } else if (col.key === 'roi') {
        const c = rowRoi !== null && rowRoi < 1 ? '#dc2626' : rowRoi !== null && rowRoi >= 1 ? '#059669' : '#64748b';
        html += `<td style="padding:7px 12px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:700;color:${c};">${rowRoi !== null ? rowRoi.toFixed(2) : '-'}</td>`;
      }
    });
    html += '</tr>';
  });

  // Total row
  html += `<tr style="background:#f0f9ff;border-top:2px solid #2563eb;">
    <td style="padding:8px 12px;font-weight:700;color:#2563eb;">合计</td>`;
  let grandCredit = 0, grandCost = 0, grandSettle = 0;
  products.forEach(p => {
    const prodData = data[p] || [];
    const filtered = prodData.filter(v => allWeeks.includes(v.week));
    const totalCredit = filtered.reduce((s, v) => s + v.credit, 0);
    const totalProfit = filtered.reduce((s, v) => s + v.profit, 0);
    const totalSettle = filtered.reduce((s, v) => s + v.settle, 0);
    const totalCost = filtered.reduce((s, v) => s + v.cost, 0);
    const totalRoi = totalCost > 0 ? totalSettle / totalCost : null;
    grandCredit += totalCredit; grandCost += totalCost; grandSettle += totalSettle;

    cols.forEach(col => {
      if (col.key === 'credit') {
        html += `<td style="padding:8px 12px;text-align:right;font-weight:700;color:#2563eb;">${fmtNum(totalCredit)}</td>`;
      } else if (col.key === 'profit') {
        const profitColor = totalProfit < 0 ? '#dc2626' : '#059669';
        html += `<td style="padding:8px 12px;text-align:right;font-weight:700;color:${profitColor};">${fmtNum(totalProfit)}</td>`;
      } else if (col.key === 'roi') {
        const roiColor = totalRoi !== null && totalRoi < 1 ? '#dc2626' : totalRoi !== null && totalRoi >= 1 ? '#059669' : '#64748b';
        html += `<td style="padding:8px 12px;text-align:right;font-weight:700;color:${roiColor};">${totalRoi !== null ? totalRoi.toFixed(2) : '-'}</td>`;
      }
    });
  });
  // 总合计
  const grandProfit = grandSettle - grandCost;
  const grandRoi = grandCost > 0 ? grandSettle / grandCost : null;
  cols.forEach(col => {
    if (col.key === 'credit') {
      html += `<td style="padding:8px 12px;text-align:right;font-weight:700;color:#1e293b;">${fmtNum(grandCredit)}</td>`;
    } else if (col.key === 'profit') {
      const c = grandProfit < 0 ? '#dc2626' : '#059669';
      html += `<td style="padding:8px 12px;text-align:right;font-weight:700;color:${c};">${fmtNum(grandProfit)}</td>`;
    } else if (col.key === 'roi') {
      const c = grandRoi !== null && grandRoi < 1 ? '#dc2626' : grandRoi !== null && grandRoi >= 1 ? '#059669' : '#64748b';
      html += `<td style="padding:8px 12px;text-align:right;font-weight:700;color:${c};">${grandRoi !== null ? grandRoi.toFixed(2) : '-'}</td>`;
    }
  });
  html += '</tr></tbody></table>';

  document.getElementById('weeklyTable').innerHTML = html;
}

// ─── 主体周度趋势 ───────────────────────────────────────────

function aggregateWeeklyBySubject() {
  const bySubjWeek = {};
  filteredData.forEach(r => {
    const subj = extractModelSubject(r['模型名称'] || '');
    if (!subj || subj === '-') return;
    const wInfo = getCustomWeekLabel(r['日期']);
    if (!wInfo) return;
    const key = `${subj}|${wInfo.sortKey}`;
    if (!bySubjWeek[key]) {
      bySubjWeek[key] = { subject: subj, week: wInfo.label, sortKey: wInfo.sortKey, monday: wInfo.monday, credit: 0, settle: 0, cost: 0 };
    }
    bySubjWeek[key].credit += parseFloat(r['过审量']) || 0;
    bySubjWeek[key].settle += parseFloat(r['结算金额']) || 0;
    bySubjWeek[key].cost   += parseFloat(r['成本']) || 0;
  });
  Object.values(bySubjWeek).forEach(v => { v.profit = v.settle - v.cost; });

  const sorted = Object.values(bySubjWeek).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const subjects = [...new Set(sorted.map(v => v.subject))];
  const result = {};
  subjects.forEach(s => { result[s] = sorted.filter(v => v.subject === s); });
  return result;
}

let selectedWeeklySubjects = null; // null 表示全选
let selectedWeeklyProducts = null; // null 表示全选（产品周度趋势用）

function toggleProductFilter() {
  const dd = document.getElementById('productFilterDropdown');
  dd.style.display = dd.style.display === 'none' ? 'block' : 'none';
}

// 点击外部关闭产品下拉
document.addEventListener('click', function(e) {
  const container = document.getElementById('productFilterContainer');
  if (container && !container.contains(e.target)) {
    const dd = document.getElementById('productFilterDropdown');
    if (dd) dd.style.display = 'none';
  }
});

function toggleAllProducts() {
  const checked = document.getElementById('selectAllProducts').checked;
  document.querySelectorAll('.product-checkbox').forEach(cb => { cb.checked = checked; });
  applyProductWeeklyFilter();
}

function applyProductWeeklyFilter() {
  const checked = [...document.querySelectorAll('.product-checkbox:checked')].map(cb => cb.value);
  const all = [...document.querySelectorAll('.product-checkbox')].map(cb => cb.value);
  selectedWeeklyProducts = checked.length === all.length ? null : checked;

  // 更新按钮文字
  const btn = document.getElementById('productFilterBtn');
  if (!selectedWeeklyProducts) {
    btn.textContent = '全部产品 ▾';
    document.getElementById('selectAllProducts').checked = true;
  } else {
    btn.textContent = `已选 ${selectedWeeklyProducts.length} 个产品 ▾`;
    document.getElementById('selectAllProducts').checked = false;
  }

  renderWeeklyTrends();
}

function buildProductFilterUI(products) {
  const list = document.getElementById('productCheckboxList');
  if (!list) return;
  const sorted = [...products].sort();
  list.innerHTML = sorted.map(p => `
    <label style="font-size:12px;cursor:pointer;display:block;padding:4px;white-space:nowrap;">
      <input type="checkbox" class="product-checkbox" value="${p}" onchange="applyProductWeeklyFilter()" checked style="margin-right:6px;">
      ${p}
    </label>
  `).join('');
  selectedWeeklyProducts = null;
  document.getElementById('selectAllProducts').checked = true;
  document.getElementById('productFilterBtn').textContent = '全部产品 ▾';
}

function toggleSubjectFilter() {
  const dd = document.getElementById('subjectFilterDropdown');
  dd.style.display = dd.style.display === 'none' ? 'block' : 'none';
}

// 点击外部关闭下拉
document.addEventListener('click', function(e) {
  const container = document.getElementById('subjectFilterContainer');
  if (container && !container.contains(e.target)) {
    const dd = document.getElementById('subjectFilterDropdown');
    if (dd) dd.style.display = 'none';
  }
});

function toggleAllSubjects() {
  const checked = document.getElementById('selectAllSubjects').checked;
  document.querySelectorAll('.subject-checkbox').forEach(cb => { cb.checked = checked; });
  applySubjectWeeklyFilter();
}

function applySubjectWeeklyFilter() {
  const checked = [...document.querySelectorAll('.subject-checkbox:checked')].map(cb => cb.value);
  const all = [...document.querySelectorAll('.subject-checkbox')].map(cb => cb.value);
  selectedWeeklySubjects = checked.length === all.length ? null : checked;

  // 更新按钮文字
  const btn = document.getElementById('subjectFilterBtn');
  if (!selectedWeeklySubjects) {
    btn.textContent = '全部主体 ▾';
    document.getElementById('selectAllSubjects').checked = true;
  } else {
    btn.textContent = `已选 ${selectedWeeklySubjects.length} 个主体 ▾`;
    document.getElementById('selectAllSubjects').checked = false;
  }

  renderWeeklyModelTrends();
}

function buildSubjectFilterUI(subjects) {
  const list = document.getElementById('subjectCheckboxList');
  if (!list) return;
  const sorted = sortSubjectsByOrder(subjects);
  list.innerHTML = sorted.map(s => `
    <label style="font-size:12px;cursor:pointer;display:block;padding:4px;white-space:nowrap;">
      <input type="checkbox" class="subject-checkbox" value="${s}" onchange="applySubjectWeeklyFilter()" checked style="margin-right:6px;">
      ${s}
    </label>
  `).join('');
  selectedWeeklySubjects = null;
  document.getElementById('selectAllSubjects').checked = true;
  document.getElementById('subjectFilterBtn').textContent = '全部主体 ▾';
}

function renderWeeklyModelTrends() {
  const data = aggregateWeeklyBySubject();
  let subjects = Object.keys(data);

  // 每次渲染都更新筛选 UI（保留已选状态）
  const prevSelected = selectedWeeklySubjects ? new Set(selectedWeeklySubjects) : null;
  buildSubjectFilterUI(subjects);
  if (prevSelected) {
    selectedWeeklySubjects = subjects.filter(s => prevSelected.has(s));
    document.querySelectorAll('.subject-checkbox').forEach(cb => {
      cb.checked = prevSelected.has(cb.value);
    });
    const btn = document.getElementById('subjectFilterBtn');
    if (selectedWeeklySubjects.length === subjects.length) {
      selectedWeeklySubjects = null;
      btn.textContent = '全部主体 ▾';
      document.getElementById('selectAllSubjects').checked = true;
    } else {
      btn.textContent = `已选 ${selectedWeeklySubjects.length} 个主体 ▾`;
      document.getElementById('selectAllSubjects').checked = false;
    }
  }

  // 应用筛选
  if (selectedWeeklySubjects && selectedWeeklySubjects.length > 0) {
    subjects = subjects.filter(s => selectedWeeklySubjects.includes(s));
  }

  // 应用排序
  subjects = sortSubjectsByOrder(subjects);

  if (subjects.length === 0) {
    document.getElementById('weeklyModelCredit').innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">请至少选择一个模型主体</div>';
    document.getElementById('weeklyModelProfit').innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">请至少选择一个模型主体</div>';
    document.getElementById('weeklyModelTable').innerHTML = '';
    return;
  }

  let allWeeks = [...new Map(
    subjects.flatMap(s => data[s] || []).map(v => [v.sortKey, v.week])
  ).entries()].sort((a, b) => a[0].localeCompare(b[0])).map(e => e[1]);

  if (allWeeks.length === 0) {
    document.getElementById('weeklyModelCredit').innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    document.getElementById('weeklyModelProfit').innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    return;
  }

  const COLORS = ['#2563eb','#ea580c','#7c3aed','#059669','#db2777','#0891b2','#d97706','#64748b','#dc2626','#0d9488',
                  '#7c3aed','#b45309','#0369a1','#15803d','#9333ea','#c2410c','#0e7490','#4f46e5','#be123c','#047857',
                  '#1d4ed8','#92400e','#065f46','#7e22ce','#b91c1c','#0f766e','#1e40af','#78350f','#14532d','#6b21a8',
                  '#991b1b','#155e75'];

  function fmtNum(v) {
    if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1) + 'w';
    return Math.round(v).toLocaleString();
  }

  function drawLineChart(containerId, getValue, yLabel, showZeroLine) {
    const container = document.getElementById(containerId);
    const W = container.clientWidth || 600;
    const H = 340;
    const PL = 72, PR = 30, PT = 30, PB = 44;
    const cW = W - PL - PR, cH = H - PT - PB;
    const n = allWeeks.length;
    const xS = n > 1 ? cW / (n - 1) : cW / 2;

    const allVals = subjects.flatMap(s => (data[s] || []).map(v => getValue(v)));
    const maxV = Math.max(...allVals, 1);
    const minV = Math.min(...allVals, 0);
    const range = maxV - minV || 1;

    const xp = i => PL + i * xS;
    const yp = v => PT + cH - ((v - minV) / range) * cH;

    const Y_TICKS = 5;
    const grid = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
      const y = PT + (cH / Y_TICKS) * i;
      const v = maxV - (range / Y_TICKS) * i;
      return `<line x1="${PL}" y1="${y}" x2="${PL + cW}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>
               <text x="${PL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${fmtNum(v)}</text>`;
    }).join('');

    const zeroLine = showZeroLine && minV < 0 && maxV > 0
      ? `<line x1="${PL}" y1="${yp(0)}" x2="${PL + cW}" y2="${yp(0)}" stroke="#fca5a5" stroke-width="1.5" stroke-dasharray="5,3"/>
         <text x="${PL + cW + 4}" y="${yp(0) + 4}" font-size="10" fill="#ef4444">0</text>` : '';

    const xTicks = allWeeks.map((w, i) => `
      <line x1="${xp(i)}" y1="${PT + cH}" x2="${xp(i)}" y2="${PT + cH + 4}" stroke="#cbd5e1"/>
      <text x="${xp(i)}" y="${PT + cH + 16}" text-anchor="middle" font-size="10" fill="#94a3b8">${w}</text>
    `).join('');

    const lines = subjects.map((subj, si) => {
      const color = COLORS[si % COLORS.length];
      const subjData = data[subj] || [];
      const vals = allWeeks.map(w => {
        const item = subjData.find(v => v.week === w);
        return item ? getValue(item) : null;
      });
      let pathD = '';
      vals.forEach((v, i) => {
        if (v === null) return;
        pathD += (pathD === '' ? 'M' : 'L') + `${xp(i)},${yp(v)}`;
      });
      const dots = vals.map((v, i) => {
        if (v === null) return '';
        const dotColor = showZeroLine && v < 0 ? '#dc2626' : color;
        return `<circle cx="${xp(i)}" cy="${yp(v)}" r="3" fill="${dotColor}" stroke="white" stroke-width="1.5"/>`;
      }).join('');
      return pathD
        ? `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>${dots}`
        : '';
    }).join('');

    // 图例分三行，放在横坐标下方
    const perRow = Math.ceil(subjects.length / 3);
    const legendStep = Math.min(cW / perRow, 150);
    const legend = subjects.map((s, si) => {
      const color = COLORS[si % COLORS.length];
      const row = Math.floor(si / perRow);
      const col = si % perRow;
      const lx = PL + col * legendStep;
      const ly = H + 10 + row * 14;
      return `<circle cx="${lx + 5}" cy="${ly}" r="4" fill="${color}"/>
              <text x="${lx + 12}" y="${ly + 4}" font-size="9" fill="#475569">${s}</text>`;
    }).join('');

    // 图表高度需要容纳三行图例
    const totalH = H + 55;
    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${totalH}" style="width:100%;display:block;">
        ${grid}
        ${zeroLine}
        ${lines}
        <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT + cH}" stroke="#e2e8f0"/>
        <line x1="${PL}" y1="${PT + cH}" x2="${PL + cW}" y2="${PT + cH}" stroke="#e2e8f0"/>
        ${xTicks}
        <text x="${PL - 55}" y="${PT + cH / 2}" text-anchor="middle" font-size="11" fill="#475569" font-weight="600"
          transform="rotate(-90 ${PL - 55} ${PT + cH / 2})">${yLabel}</text>
        ${legend}
      </svg>`;
  }

  drawLineChart('weeklyModelCredit', v => v.credit, '过审量', false);
  drawLineChart('weeklyModelProfit', v => v.profit, '毛利', true);
  drawLineChart('weeklyModelRoi', v => v.cost > 0 ? v.settle / v.cost : null, 'ROI', false);

  // 汇总表
  renderWeeklyModelTable(data, allWeeks, subjects, COLORS);
}

function renderWeeklyModelTable(data, allWeeks, subjects, COLORS) {
  const showCredit = document.getElementById('showModelTableCredit')?.checked ?? true;
  const showProfit = document.getElementById('showModelTableProfit')?.checked ?? true;
  const showRoi = document.getElementById('showModelTableRoi')?.checked ?? true;

  const cols = [];
  if (showCredit) cols.push({ key: 'credit', label: '过审量' });
  if (showProfit) cols.push({ key: 'profit', label: '毛利' });
  if (showRoi) cols.push({ key: 'roi', label: 'ROI' });

  if (cols.length === 0) {
    document.getElementById('weeklyModelTable').innerHTML = '<div style="text-align:center;padding:20px;color:#94a3b8;">请至少选择一列显示</div>';
    return;
  }

  function fmtNum(v) {
    if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1) + 'w';
    return Math.round(v).toLocaleString();
  }

  let html = `<table style="border-collapse:collapse;font-size:12px;white-space:nowrap;width:auto;">
    <thead>
      <tr style="background:#f8fafc;">
        <th style="padding:8px 14px;text-align:left;border-bottom:2px solid #e2e8f0;color:#64748b;position:sticky;left:0;background:#f8fafc;z-index:2;min-width:80px;">周次</th>`;
  subjects.forEach((s, si) => {
    const color = COLORS[si % COLORS.length];
    html += `<th colspan="${cols.length}" style="padding:8px 12px;text-align:center;border-bottom:2px solid ${color};color:${color};white-space:nowrap;">${s}</th>`;
  });
  html += '</tr><tr style="background:#f8fafc;"><th style="padding:4px 14px;border-bottom:1px solid #e2e8f0;position:sticky;left:0;background:#f8fafc;z-index:2;"></th>';
  subjects.forEach(() => {
    cols.forEach(col => {
      html += `<th style="padding:4px 16px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:11px;min-width:85px;">${col.label}</th>`;
    });
  });
  html += '</tr></thead><tbody>';

  allWeeks.forEach((w, wi) => {
    const bg = wi % 2 === 0 ? '#ffffff' : '#f8fafc';
    html += `<tr style="background:${bg};">
      <td style="padding:7px 14px;border-bottom:1px solid #f1f5f9;font-weight:600;color:#334155;position:sticky;left:0;background:${bg};z-index:1;">${w}</td>`;
    subjects.forEach(s => {
      const item = (data[s] || []).find(v => v.week === w);
      cols.forEach(col => {
        if (col.key === 'credit') {
          const credit = item ? item.credit : 0;
          html += `<td style="padding:7px 16px;border-bottom:1px solid #f1f5f9;text-align:right;color:#334155;min-width:85px;">${credit > 0 ? fmtNum(credit) : '-'}</td>`;
        } else if (col.key === 'profit') {
          const profit = item ? item.profit : 0;
          const profitColor = profit < 0 ? '#dc2626' : profit > 0 ? '#059669' : '#64748b';
          html += `<td style="padding:7px 16px;border-bottom:1px solid #f1f5f9;text-align:right;color:${profitColor};font-weight:${item && profit !== 0 ? 600 : 400};min-width:85px;">${item ? fmtNum(profit) : '-'}</td>`;
        } else if (col.key === 'roi') {
          const roi = item && item.cost > 0 ? item.settle / item.cost : null;
          const roiColor = roi !== null && roi < 1 ? '#dc2626' : roi !== null && roi >= 1 ? '#059669' : '#64748b';
          html += `<td style="padding:7px 16px;border-bottom:1px solid #f1f5f9;text-align:right;color:${roiColor};font-weight:${roi !== null ? 600 : 400};min-width:85px;">${roi !== null ? roi.toFixed(2) : '-'}</td>`;
        }
      });
    });
    html += '</tr>';
  });

  html += `<tr style="background:#f0f9ff;border-top:2px solid #2563eb;">
    <td style="padding:8px 14px;font-weight:700;color:#2563eb;position:sticky;left:0;background:#f0f9ff;z-index:1;">合计</td>`;
  subjects.forEach(s => {
    const filtered = (data[s] || []).filter(v => allWeeks.includes(v.week));
    const totalCredit = filtered.reduce((sum, v) => sum + v.credit, 0);
    const totalProfit = filtered.reduce((sum, v) => sum + v.profit, 0);
    const totalSettle = filtered.reduce((sum, v) => sum + v.settle, 0);
    const totalCost = filtered.reduce((sum, v) => sum + v.cost, 0);
    const totalRoi = totalCost > 0 ? totalSettle / totalCost : null;

    cols.forEach(col => {
      if (col.key === 'credit') {
        html += `<td style="padding:8px 16px;text-align:right;font-weight:700;color:#2563eb;min-width:85px;">${fmtNum(totalCredit)}</td>`;
      } else if (col.key === 'profit') {
        const profitColor = totalProfit < 0 ? '#dc2626' : '#059669';
        html += `<td style="padding:8px 16px;text-align:right;font-weight:700;color:${profitColor};min-width:85px;">${fmtNum(totalProfit)}</td>`;
      } else if (col.key === 'roi') {
        const roiColor = totalRoi !== null && totalRoi < 1 ? '#dc2626' : totalRoi !== null && totalRoi >= 1 ? '#059669' : '#64748b';
        html += `<td style="padding:8px 16px;text-align:right;font-weight:700;color:${roiColor};min-width:85px;">${totalRoi !== null ? totalRoi.toFixed(2) : '-'}</td>`;
      }
    });
  });
  html += '</tr></tbody></table>';

  const wrapper = document.getElementById('weeklyModelTable');
  wrapper.style.overflowX = 'auto';
  wrapper.style.maxWidth = '100%';
  wrapper.style.cursor = 'grab';
  wrapper.innerHTML = html;

  // 鼠标拖动横向滚动
  let isDown = false, startX, scrollLeft;
  wrapper.addEventListener('mousedown', e => { isDown = true; wrapper.style.cursor = 'grabbing'; startX = e.pageX - wrapper.offsetLeft; scrollLeft = wrapper.scrollLeft; });
  wrapper.addEventListener('mouseleave', () => { isDown = false; wrapper.style.cursor = 'grab'; });
  wrapper.addEventListener('mouseup', () => { isDown = false; wrapper.style.cursor = 'grab'; });
  wrapper.addEventListener('mousemove', e => { if (!isDown) return; e.preventDefault(); const x = e.pageX - wrapper.offsetLeft; wrapper.scrollLeft = scrollLeft - (x - startX); });
}

function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  document.body.appendChild(notification);

  setTimeout(() => notification.classList.add('show'), 10);
  setTimeout(() => {
    notification.classList.remove('show');
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

// ─── 模型细则趋势分析 ─────────────────────────────────────────

function toggleTrendSection() {
  trendSectionExpanded = !trendSectionExpanded;
  const panel = document.getElementById('trendPanel');
  const arrow = document.getElementById('trendToggleArrow');
  panel.style.display = trendSectionExpanded ? 'block' : 'none';
  arrow.textContent = trendSectionExpanded ? '▲' : '▼';
  if (trendSectionExpanded) renderDetailTrend();
}

function onTrendGranularityChange(g) {
  trendGranularity = g;
  document.querySelectorAll('[data-g]').forEach(b =>
    b.classList.toggle('active', b.dataset.g === g));
  renderDetailTrend();
}

function onTrendMetricToggle(metric) {
  if (selectedMetrics.includes(metric)) {
    if (selectedMetrics.length === 1) return;
    selectedMetrics = selectedMetrics.filter(m => m !== metric);
  } else {
    selectedMetrics.push(metric);
  }
  document.querySelectorAll('.trend-metric-btn').forEach(b =>
    b.classList.toggle('active', selectedMetrics.includes(b.dataset.metric)));
  renderDetailTrend();
}

function normalizeDateForTrend(dateStr) {
  const s = normalizeDateStr(String(dateStr || '').trim());
  if (!s || s.length < 8) return null;
  return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
}

function aggregateTrendData() {
  // 按分组维度（模型主体或模型名称）+ 日期聚合
  const result = {};
  detailFiltered.forEach(row => {
    const groupKey = extractModelSubject(row['模型名称'] || '');
    if (!groupKey || groupKey === '-') return;

    let dateKey;
    if (trendGranularity === 'week') {
      const wInfo = getCustomWeekLabel(row['日期']);
      if (!wInfo) return;
      dateKey = wInfo.monday;
    } else {
      dateKey = normalizeDateForTrend(row['日期']);
      if (!dateKey) return;
    }

    if (!result[groupKey]) result[groupKey] = {};
    if (!result[groupKey][dateKey]) {
      result[groupKey][dateKey] = { sms: 0, click: 0, reg: 0, apply: 0, credit: 0, cost: 0, settle: 0 };
    }
    const d = result[groupKey][dateKey];
    d.sms    += parseFloat(row['短信到达量'] || 0);
    d.click  += parseFloat(row['点击'] || 0);
    d.reg    += parseFloat(row['注册量'] || 0);
    d.apply  += parseFloat(row['申完量'] || 0);
    d.credit += parseFloat(row['过审量'] || 0);
    d.cost   += parseFloat(row['成本'] || 0);
    d.settle += parseFloat(row['结算金额'] || 0);
  });
  return result;
}

function getMetricValue(d, metric) {
  if (!d) return null;
  switch (metric) {
    case '过审量': return d.credit > 0 ? d.credit : null;
    case '点击率': return d.sms > 0 ? (d.click / d.sms * 100) : null;
    case '注册率': return d.click > 0 ? (d.reg / d.click * 100) : null;
    case '申完率': return d.reg > 0 ? (d.apply / d.reg * 100) : null;
    case '过审率': return d.apply > 0 ? (d.credit / d.apply * 100) : null;
    case 'ROI':   return d.cost > 0 ? (d.settle / d.cost) : null;
    default: return null;
  }
}

function fmtMetricValue(v, metric) {
  if (v === null) return '-';
  if (metric === '过审量') return Math.abs(v) >= 1e4 ? (v / 1e4).toFixed(1) + 'w' : Math.round(v).toLocaleString();
  if (metric === 'ROI') return v.toFixed(2);
  return v.toFixed(1) + '%';
}

// PLACEHOLDER_RENDER2

function renderDetailTrend() {
  if (!trendSectionExpanded) return;
  const emptyEl = document.getElementById('trendEmpty');
  const gridEl = document.getElementById('trendChartsGrid');
  const legendEl = document.getElementById('trendLegend');
  if (!emptyEl || !gridEl || !legendEl) return;

  if (detailFiltered.length === 0) {
    emptyEl.style.display = 'block';
    emptyEl.textContent = '请先通过上方筛选条件选择数据';
    gridEl.innerHTML = '';
    legendEl.innerHTML = '';
    return;
  }

  const aggregated = aggregateTrendData();
  const groups = Object.keys(aggregated);
  const dateSet = new Set();
  Object.values(aggregated).forEach(gMap => Object.keys(gMap).forEach(d => dateSet.add(d)));
  const allDates = [...dateSet].sort();

  if (groups.length === 0 || allDates.length === 0) {
    emptyEl.style.display = 'block';
    emptyEl.textContent = '当前筛选条件下暂无趋势数据';
    gridEl.innerHTML = '';
    legendEl.innerHTML = '';
    return;
  }

  emptyEl.style.display = 'none';
  const COLORS = ['#2563eb','#ea580c','#7c3aed','#059669','#db2777','#0891b2','#d97706','#64748b','#dc2626','#0d9488',
                  '#4f46e5','#b45309','#0369a1','#15803d','#9333ea','#c2410c','#0e7490','#be123c','#047857','#1d4ed8'];

  gridEl.innerHTML = selectedMetrics.map(metric => {
    const id = `trendChart_${metric.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '')}`;
    return `<div class="trend-chart-card"><h4>${metric}</h4><div id="${id}" class="trend-chart"></div></div>`;
  }).join('');

  legendEl.innerHTML = groups.map((g, i) =>
    `<span class="trend-legend-item"><span class="trend-legend-color" style="background:${COLORS[i % COLORS.length]}"></span>${g}</span>`
  ).join('');

  selectedMetrics.forEach(metric => {
    const id = `trendChart_${metric.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '')}`;
    drawDetailTrendChart(id, metric, groups, allDates, aggregated, COLORS);
  });
}

function drawDetailTrendChart(containerId, metric, groups, allDates, aggregated, COLORS) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const W = container.clientWidth || 520;
  const H = 280;
  const PL = 62, PR = 20, PT = 24, PB = 50;
  const cW = W - PL - PR, cH = H - PT - PB;
  const n = allDates.length;
  const xS = n > 1 ? cW / (n - 1) : cW / 2;
  const xp = i => PL + i * xS;

  const allVals = groups.flatMap(g => allDates.map(d => getMetricValue((aggregated[g] || {})[d], metric))).filter(v => v !== null);
  if (allVals.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#94a3b8;">暂无数据</div>';
    return;
  }

  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const span = maxV - minV || 1;
  const yMin = metric === '过审量' ? 0 : Math.max(0, minV - span * 0.1);
  const yMax = maxV + span * 0.1;
  const ySpan = yMax - yMin || 1;
  const yp = v => PT + cH - ((v - yMin) / ySpan) * cH;

  const Y_TICKS = 5;
  const grid = Array.from({ length: Y_TICKS + 1 }, (_, i) => {
    const y = PT + (cH / Y_TICKS) * i;
    const v = yMax - (ySpan / Y_TICKS) * i;
    return `<line x1="${PL}" y1="${y}" x2="${PL + cW}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>
            <text x="${PL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${fmtMetricValue(v, metric)}</text>`;
  }).join('');

  // X轴标签：日期多时只显示部分
  const maxLabels = Math.floor(cW / 50);
  const step = n > maxLabels ? Math.ceil(n / maxLabels) : 1;
  const xLabels = allDates.map((d, i) => {
    if (i % step !== 0 && i !== n - 1) return '';
    const label = d.slice(5).replace('-', '/');
    const rotate = n > 15 ? ` transform="rotate(-45,${xp(i)},${PT + cH + 18})"` : '';
    return `<text x="${xp(i)}" y="${PT + cH + 18}" text-anchor="${n > 15 ? 'end' : 'middle'}" font-size="10" fill="#94a3b8"${rotate}>${label}</text>`;
  }).join('');

  const paths = groups.map((g, idx) => {
    // 构建连续线段（跳过null点）
    let segments = [];
    let current = [];
    allDates.forEach((d, i) => {
      const v = getMetricValue((aggregated[g] || {})[d], metric);
      if (v !== null) {
        current.push({ i, v });
      } else if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    });
    if (current.length > 0) segments.push(current);

    const pathD = segments.map(seg =>
      seg.map((p, j) => `${j === 0 ? 'M' : 'L'} ${xp(p.i)} ${yp(p.v)}`).join(' ')
    ).join(' ');

    const circles = allDates.map((d, i) => {
      const v = getMetricValue((aggregated[g] || {})[d], metric);
      if (v === null) return '';
      return `<circle cx="${xp(i)}" cy="${yp(v)}" r="3" fill="${COLORS[idx % COLORS.length]}" style="cursor:pointer">
        <title>${g}\n${d}\n${metric}: ${fmtMetricValue(v, metric)}</title></circle>`;
    }).join('');

    return `<path d="${pathD}" fill="none" stroke="${COLORS[idx % COLORS.length]}" stroke-width="2"/>${circles}`;
  }).join('');

  container.innerHTML = `<svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}">
    ${grid}
    <line x1="${PL}" y1="${PT + cH}" x2="${PL + cW}" y2="${PT + cH}" stroke="#cbd5e1" stroke-width="1"/>
    <line x1="${PL}" y1="${PT}" x2="${PL}" y2="${PT + cH}" stroke="#cbd5e1" stroke-width="1"/>
    ${xLabels}
    ${paths}
  </svg>`;
}


