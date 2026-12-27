# tw-traffic-settle 專案交接

## 發布待辦狀態（GH 單線發布解耦）

- **狀態：待 GH 發布員統一建倉發布**
- **目標遠端儲存庫**：`peterkuo/tw-traffic-settle`（公開 GitHub 儲存庫，`main` 分支根目錄發布 GitHub Pages）
- **預期正式網址**：`https://peterkuo.github.io/tw-traffic-settle/`
- **地區分類與屬性**：**(A) 類硬地區限定 App**，地區代碼 **`data-region="TW"`**
- **語系設定**：依 `webapp-kit/languages.md`「(A) 類硬地區限定 App 免硬翻 18 語系 UI 豁免條款」，Beta 期產品內文 UI 僅實作 `zh-TW`＋`en`（其餘語系安全回退至 `en`；`zh-Hant`/`zh-HK`/`zh-MO` 回退至 `zh-TW`）。公開清單用 `tools/directory-names.json` 已填齊 18 語系簡短名稱並附註適用地區（Taiwan）。
- **目前版號標記**：`v001 · Beta`（`version.js` 為 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta by TaiOne`）

## 目標與使用情境

- 為台灣車禍事故當事人提供 100% 本機離線之理賠整理包：依醫療、交通、看護、薪資、財損分類登錄收據（看護／薪資／病房支援天數 × 日額換算），設定對方肇責比例、精神慰撫金與已墊付金額，自動對照《強制汽車責任保險給付標準》（醫療 20 萬、交通 2 萬、看護 30 日×1,200＝36,000、病房差額 1,500/日、膳食 180/日）計算調解建議請求淨額，並可直接列印／另存 PDF 潔淨 A4 調解明細表。
- 全裝置通用（桌機與手機 `390×844` 單手直覺操作，主要按鈕 ≥ 44px，刪除與清空皆具 4.5 秒 Top-Layer `popover="manual"` Undo 復原提示）。

## 檔案分工、資料保存、版本與快取機制

- `index.html` / `style.css` / `app.js` / `locales.js`：主應用介面、計算核心、A4 列印表單與中英雙語字典；狀態以 `tw-traffic-settle.state.v1`（含 `schemaVersion: 1`）與 `tw-traffic-settle.language` 存於本機 `localStorage`（全數包於 `try/catch`）。
- `version.js` / `site.js` / `download.js` / `versions.js` / `sw.js`：版號、Service Worker 雙快取隔離（瀏覽器自動查版 vs 主畫面安裝版手動更新）、Ctrl+S/⌘S 單檔離線下載與歷史版本。
- `offline.html`：由 `node tools/prepare-preview.mjs`／`node tools/offline.mjs` 產生的無相依單檔離線版（保留 `#feedback` 與 `#moreApps` 連結，移除統計與更新程式）。

## 施工前查核與適用條件

- 查核日期：2026-12-26（依 `webapp-kit` 共用規範、`design.md`、`languages.md`、`legal.md`、`publishing.md`、`TASTE.md`）。
- 特例／暫緩：依 (A) 類硬地區限定 Beta 豁免條款，Beta 期先提供 `zh-TW` + `en` UI；轉正（移除 `Beta`）前需補齊 18 語系 UI 並通過 `PERSONA-QA.md` 5 角色黑盒驗貨。
- 本專案不適用 Siri 捷徑與多份主畫面實物擬真控制；分享按鈕依 R053 屬「成果／試算文件型」，配置於主頁摘要區並輸出可讀文字明細（非裸網址）。

## 本機預覽、測試與清單狀態

- 準備預覽與離線單檔：`node tools/prepare-preview.mjs`
- 本機單元與規範測試：`node --test tools/verify.mjs`
- 共用庫靜態體檢：`node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs tw-traffic-settle`
- 共用庫無頭瀏覽器煙霧測試：`node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs tw-traffic-settle`
- 本機預覽伺服器：`node tools/preview.mjs`
- 本機測試清單（`catalog.local`）：已執行 `node C:\projects\webApp\webapp-kit\tools\catalog.mjs --add tw-traffic-settle` 登記。

## 已測項目與結果、已知限制與下一步

- **2026-12-26 自動化驗收全數通過**：
  - `node tools/prepare-preview.mjs`：`Preview v001`（重建 `offline.html` 與來源同步）。
  - `node --test tools/verify.mjs`：20/20 PASS（涵蓋 (A) 類 TW 雙語 `zh-TW`＋`en` 與回退、強制險限額與肇責淨額試算、單檔離線 `offline.html`、Service Worker 雙快取隔離、18 語系 `directory-names.json`、無孤兒控件與零 `innerHTML`）。
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs tw-traffic-settle --strict`：PASS（0 error, 0 warn）。
  - `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs tw-traffic-settle`：PASS（5/5 gates：clean-load、corrupt-storage、3 視窗零溢位、offline-mode、rapid-clicks）。
  - 無頭 Edge CDP 互動與幾何驗證：桌機 `1280×800` 與手機 `390×844` 全可見互動控件 Hit-Test 無遮擋／無裁切／按鈕 ≥ 44px；實測新增單據、刪除＋Top-Layer Undo 復原、載入台灣範例（7 筆明細）、切換調解表預覽（8 列）、切換 `zh-TW`、以及 `file://` 開啟 `offline.html`（0 errors）。
- **已知限制與待實機項目**：
  - 尚待 iOS Safari／Android Chrome 實機列印 PDF 與「加入主畫面」獨立視窗觸控驗證。
  - Beta 期產品內文 UI 為 `zh-TW`＋`en`；日後轉正（移除 `Beta`）前須補齊 18 語系 UI 並執行 `PERSONA-QA.md` 5 角色黑盒驗貨。
- **下一步（交由 GH 發布員執行，本對話依規範不執行 gh / git push）**：
  - 待 GH 發布員統一建倉發布：建立 `peterkuo/tw-traffic-settle` 公開倉 → 推送 `main` → 啟用 GitHub Pages → 驗證線上 `v001` 與 `offline.html` → 投遞 `directory-queue` 並於 `webApps` 標記 `data-region="TW"` 與 `Beta` 標籤。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T10:16:22.023Z
- **GitHub 儲存庫**：https://github.com/peterkuo/tw-traffic-settle（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/tw-traffic-settle/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs tw-traffic-settle --sync --queue` 投遞至 `webApps` 待合批收錄。

- 2026-12-27 (v002): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
