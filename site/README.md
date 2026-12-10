# AI 行业动态（静态站点）

纯 HTML + CSS + 原生 JS，无后端、无构建步骤。

## 本地预览

在**项目根目录**（即包含 `site/` 和 `data/` 的那一层）执行：

```bash
python -m http.server 8000
```

然后浏览器访问：

```
http://localhost:8000/site/
```

> 必须通过 http 访问，不能直接双击打开 `site/index.html`。页面用 `fetch` 读取 `../data/**`，`file://` 协议下会被浏览器拦截。

## 目录结构

```
.
├─ site/
│  ├─ index.html      # 页面骨架
│  ├─ styles.css      # 全部样式（含断点与深色模式）
│  ├─ app.js          # 数据读取、筛选、渲染
│  └─ README.md
└─ data/
   ├─ daily/
   │  ├─ index.json        # 日期列表，前端排序后默认展示最新一天
   │  └─ 2026-01-01.json   # 单日数据
   └─ weekly/
      ├─ index.json        # 周次列表
      └─ 2026-W01.json     # 单周数据
   └─ yearly/
      ├─ index.json        # 年份列表，前端默认展示最新一年
      └─ 2025.json         # 单年数据
```

## 数据结构

### data/daily/index.json

```json
{
  "status": "ok",
  "updated_at": "2026-01-01T20:30:00+08:00",
  "dates": ["2026-01-01"]
}
```

`dates` 会被前端按降序排序，**页面默认展示最新一天**。

### data/daily/{日期}.json

```json
{
  "date": "2026-01-01",
  "status": "ok",
  "items": [
    {
      "id": "d-2026-01-01-001",
      "title_zh": "标题",
      "category": "model-release",
      "tags": ["大模型"],
      "summary_zh": "摘要",
      "why_important_zh": "为什么重要",
      "importance_score": 9.1,
      "confidence": 0.86,
      "sources": [
        {
          "name": "来源名称",
          "url": "https://example.com/a",
          "source_type": "official",
          "is_primary": true,
          "published_at": "2026-01-01"
        }
      ],
      "verification_notes": "核验说明",
      "event_date": "2026-01-01"
    }
  ]
}
```

- `importance_score`：0–10，卡片上显示为数值 + 进度条。
- `confidence`：0–1 之间按百分比显示；也可直接传 `0–100` 的数字或 `"中"` 这类文字，前端会原样处理。
- 来源等级徽章 `A / B`：若来源对象带 `grade`（或 `source_grade`）字段则直接使用；否则自动判定 —— `is_primary` 为真，或 `source_type` 属于 `official / paper / filing / research` 的记为 **A**，其余记为 **B**。
- `status` 不等于 `"ok"`（例如 `"error"`）时，整页该日期显示空状态文案，不渲染任何卡片。

#### 日期口径（重要）

文件名、`date` 字段、`index.json` 里的日期、`items[].event_date` **必须全部是同一个「事件发生日」**，不要用生成当天。

- 页面上的日期控件、标题旁的日期、卡片日期都以「事件发生日」为准；
- 每天早上生成「前一天」的日报时，文件应命名为**前一天**（例：12-10 上午生成 12-09 的事件 → `2026-12-09.json`）；
- 如果文件 `date` 与条目 `event_date` 不一致，页面标题旁会追加一条 `内容事件日期为 YYYY-MM-DD` 的提示，用于暴露生成侧的口径错误，而不是静默掩盖。

### data/weekly/index.json 与 data/weekly/{周次}.json

```json
{
  "week": "2026-W01",
  "status": "ok",
  "period": { "start": "2025-12-29", "end": "2026-01-04" },
  "headline": { "title_zh": "...", "summary_zh": "...", "category": "model-release", "sources": [] },
  "top_events": [{ "title_zh": "...", "category": "policy-law", "summary_zh": "...", "importance_score": 8.4, "event_date": "2026-01-01" }],
  "trends": [{ "title_zh": "...", "detail_zh": "..." }],
  "risks": [{ "title_zh": "...", "detail_zh": "..." }],
  "opportunities": [{ "title_zh": "...", "detail_zh": "..." }],
  "watchlist": [{ "title_zh": "...", "detail_zh": "..." }]
}
```

`trends / risks / opportunities / watchlist` 里的元素也可以直接写成字符串，前端两种都接受。

### data/yearly/index.json 与 data/yearly/{年份}.json

年报数据位于 `data/yearly/`，由年度汇总任务生成。

```json
{
  "updated_at": "2026-01-05T10:00:00+08:00",
  "years": ["2025"]
}
```

```json
{
  "year": "2025",
  "timezone": "Asia/Shanghai",
  "generated_at": "2026-01-05T10:00:00+08:00",
  "status": "ok",
  "headline_zh": "年度主线概括",
  "top_events": [
    {
      "rank": 1,
      "title_zh": "事件标题",
      "event_date": "2025-06-01",
      "month": "2025-06",
      "category": "model-release",
      "summary_zh": "摘要",
      "why_important_zh": "为什么是年度重要事件",
      "impact_zh": "中长期影响",
      "importance_score": 9,
      "confidence": "high",
      "sources": [
        { "name": "来源名称", "url": "https://example.com", "source_type": "A", "is_primary": true, "published_at": "2025-06-01" }
      ],
      "verification_notes": "核验说明"
    }
  ],
  "yearly_trends_zh": ["趋势 1"],
  "keywords": [{ "word": "关键词", "note": "一句话解释" }],
  "category_stats": { "大模型发布": 1 },
  "risks_zh": ["风险"],
  "opportunities_zh": ["机会"],
  "excluded_notes": []
}
```

- `years` 会被前端降序排序，进入「年报」页默认展示最新一年。
- 年报的 `sources[].source_type` 直接写 `"A"` / `"B"` 表示来源等级，前端不会再重复显示类型文字。
- `status` 不等于 `"ok"` 时显示「本年度暂无通过来源核验的数据（原因见数据文件）。」；`top_events` 为空时显示「暂无年报数据，请等待年度汇总任务运行。」
- `yearly_trends_zh / risks_zh / opportunities_zh` 同样支持字符串或对象两种写法；`keywords` 会渲染成「词：解释」。

## 分类筛选（固定 10 项 + 全部）

| 显示名 | slug |
| --- | --- |
| 大模型发布 | `model-release` |
| 产品与应用 | `product-app` |
| 行业动态 | `industry` |
| 融资并购 | `funding-ma` |
| 监管政策与法律 | `policy-law` |
| 机器人与具身智能 | `robotics` |
| 芯片算力与基础设施 | `infra-chip` |
| 论文研究与基准 | `research-benchmark` |
| 技巧观点与教程 | `tips-opinion` |
| 安全伦理与事故 | `safety-ethics` |

筛选值 `all` 表示「全部」。

## 新增一天 / 一周

1. 按上面的结构新增 `data/daily/2026-01-02.json`；
2. 把 `"2026-01-02"` 加进 `data/daily/index.json` 的 `dates` 数组（顺序随意，前端会排序）。

周报同理：新增 `data/weekly/2026-W02.json`，并写入 `data/weekly/index.json` 的 `weeks`。

年报同理：新增 `data/yearly/2026.json`，并把 `"2026"` 写进 `data/yearly/index.json` 的 `years`。

## 视觉风格

Apple 风格：磨砂玻璃粘性导航 + 发丝分割线（`rgba(0,0,0,.08)`）、iOS 分段控件（滑块用 `data-active` 控制位移）、大圆角卡片（22px）+ 极轻阴影、近黑标题配 `-apple-system` 字族与负字距、正文灰阶分层、蓝色文字链接（`#0071e3`）、选中筛选 pill 用反色填充。深色模式整体切到纯黑底 + `#1c1c1e` 卡片。

改主色只需改 `:root` 里的 `--accent`；改圆角改 `--radius-xl`。

## 适配说明

- 手机 `< 1024px`：单列卡片；顶部精简栏 + 「筛选」按钮；搜索与分类筛选收在右侧抽屉里，默认收起，点击遮罩或按 Esc 关闭；所有可点元素高度 ≥ 44px。
- PC `≥ 1024px`：卡片多列网格，筛选条直接平铺在页面顶部（不占抽屉），内容最大宽度 1200px 居中。
- 320px – 1440px 宽度下无横向滚动条。
- 跟随系统深色模式（`prefers-color-scheme`），并对 `prefers-reduced-motion` 做了降级。
