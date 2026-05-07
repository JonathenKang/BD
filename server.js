const express = require('express');
const fs = require('fs');
const { parse } = require('csv-parse/sync');
const path = require('path');
const iconv = require('iconv-lite');
require('dotenv').config();

const app = express();
const PORT = 3000;

app.use(express.static('public'));
app.use(express.json({ limit: '2mb' }));

function readCsv(filePath) {
  const rawBuffer = fs.readFileSync(filePath);
  let fileContent;
  if (rawBuffer[0] === 0xEF && rawBuffer[1] === 0xBB && rawBuffer[2] === 0xBF) {
    fileContent = rawBuffer.slice(3).toString('utf8');
  } else {
    fileContent = iconv.decode(rawBuffer, 'gbk');
  }
  return parse(fileContent, {
    columns: true,
    skip_empty_lines: true,
    relax_quotes: true,
    trim: true,
    skip_records_with_error: true
  });
}

function normalizeDateKey(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (m) return m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0');
  return s.replace(/[-\/\.]/g, '');
}

app.get('/api/data', (req, res) => {
  try {
    const dataDir = path.join(__dirname, 'data');

    // 读取所有 CSV，按文件修改时间升序（旧→新）
    const csvFiles = fs.readdirSync(dataDir)
      .filter(f => f.toLowerCase().endsWith('.csv'))
      .map(f => ({ name: f, mtime: fs.statSync(path.join(dataDir, f)).mtimeMs }))
      .sort((a, b) => a.mtime - b.mtime);

    if (csvFiles.length === 0) {
      return res.status(404).json({ error: '未找到任何 CSV 文件' });
    }

    // 合并：新文件数据覆盖旧文件中相同"模型名称+日期"的记录
    // 日期字段统一标准化（兼容 2026/4/1、2026-04-01 等格式）
    const merged = new Map();
    for (const { name } of csvFiles) {
      const records = readCsv(path.join(dataDir, name));
      for (const row of records) {
        const key = `${row['模型名称']}__${normalizeDateKey(row['日期'])}__${row['任务类型']}__${row['模型上线日期']}`;
        merged.set(key, row);
      }
    }

    res.json(Array.from(merged.values()));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── AI智能总结（Claude API via 讯飞转发）──────────────────
const Anthropic = require('@anthropic-ai/sdk');

app.post('/api/ai-summary', async (req, res) => {
  try {
    const { summary, config } = req.body;
    if (!summary) return res.status(400).json({ error: '缺少数据摘要' });
    if (!config || !config.baseURL || !config.apiKey || !config.model) {
      return res.status(400).json({ error: '请先在"设置"中配置AI参数（Base URL、API Key、模型名称）' });
    }

    const client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseURL
    });

    const prompt = `你是一位资深的BD营销数据分析师。请根据以下数据摘要，用中文写一份简洁有力的分析报告。

要求：
1. 先总结最新一周的整体表现（和上周对比）
2. 指出表现最好和最差的产品×模型主体组合
3. 指出值得关注的趋势变化（上升/下降/异常波动）
4. 给出明确的加量和减量建议，说清楚理由
5. 如果有风险点，提前预警
6. 语言简洁直接，像给老板汇报一样，不要废话

数据摘要：
${JSON.stringify(summary, null, 2)}`;

    const message = await client.messages.create({
      model: config.model,
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }]
    });

    const text = message.content[0].text;
    res.json({ text });
  } catch (error) {
    console.error('Claude API error:', error.message);
    res.status(500).json({ error: 'AI分析失败：' + error.message });
  }
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
