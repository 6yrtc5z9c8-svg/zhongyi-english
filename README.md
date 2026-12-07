# 後中醫（英文＋生物＋化學）

Cloudflare Worker：`zhongyi-english`。

- `src/`：前端（index.html、app.js、style.css、bio.js…）與 Worker 後端（worker_rest.js）。
- `src/chem.js`、`src/chem-data.json`：化學（中國醫 104–115 年 600 題的分類、週計畫、重複題型）；題目原圖放在 `public/chem/`，由 Workers 靜態資源（wrangler.toml 的 `[assets]`）提供。
- `node build.mjs`：把前端檔案打包進 `dist/worker.js`（單一 Worker 檔）。
- 部署：推到 `main` 後由 Cloudflare Workers Builds 自動執行建置與 `wrangler deploy`。

自動部署已啟用（2026-12-07）。
