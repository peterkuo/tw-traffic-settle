# tw-traffic-settle 專案交接

## 發布與架構狀態（R274 `R0-VERIFIED` × `calculator-kit` v1.1.0 同位取代完成）

- **版本**：`v004 · Beta`（`version.js` 為 `const RELEASE = 'v004';`，頁首顯示 `v004 · Beta by TaiOne`）
- **遠端儲存庫**：`https://github.com/peterkuo/tw-traffic-settle`（Public，`main` 分支根目錄發布 GitHub Pages）
- **正式網址**：`https://peterkuo.github.io/tw-traffic-settle/`
- **地區分類與屬性**：**(A) 類硬地區限定 App**，地區代碼 **`data-region="TW"`**（Beta 期產品內文 UI 維持 `zh-TW`＋`en`，其餘語系安全回退；`tools/directory-names.json` 含 18 語系）
- **R274 法規書狀態**：`docs/LAW-SPEC.md` 已完成獨立雙核並標記 **`R0-VERIFIED`**（`check-law-spec.mjs tw-traffic-settle --require-r0-verified` 通過，6 個官方法源、8 筆獨立手算算例、0 error / 0 warn）。
- **母版架構**：已同位取代至 **`calculator-kit` runtime v1.1.0 / compiler v1.1.0 / UI v1.2.0**（R254 母版 `A+C+D+G`，純 L1 JSON 描述檔 `tools/calculator-kit/descriptor.json` ＋ 獨立 Oracle `tools/oracles/index.json` ＋ 單庫自足 `calc-kit.js` / `calc-descriptor.js`）。
- **公開清單 1 行介紹草稿**：台灣車禍和解理賠明細整理包（零上傳、強制險第 27／32 條分軌扣抵、可編輯單據與批次貼上、2026-07-01 死亡上限切換與直印 A4 調解明細表）。

## 目標與使用情境

- 為台灣車禍事故當事人提供 100% 本機離線之理賠整理包：依醫療、交通、看護、薪資、財損分類登錄收據（含試算表 TSV 整批原子貼上、天數 × 日額換算、50 步 Undo/Redo 與 4.5 秒 Top-Layer Undo Toast），設定對方肇責比例、精神慰撫金與已墊付金額。
- 嚴格依《民法》第 217 條（先過失相抵）與《強制汽車責任保險法》第 27／32 條（僅限人身傷亡扣抵、不得扣抵財損、最終全額扣除）與《強制汽車責任保險給付標準》計算，支援 2026-07-01 起死亡／第一等級失能上限由 200 萬調高至 300 萬（合計 320 萬，依事故發生日切換；自動估算涵蓋第 2 條傷害醫療收據，死亡／失能給付採手動輸入）。

## 檔案分工、資料保存、版本與快取機制

- `calc-kit.js` / `calc-descriptor.js` / `tools/calculator-kit/*` / `tools/oracles/index.json` / `tools/batch-profile.json` / `tools/batch-probes.mjs`：由 `calculator-kit` 編譯之單庫自足確定性核心、鎖版檔、描述檔、獨立 Oracle 與 R230 探針。
- `index.html` / `style.css` / `app.js` / `locales.js`：主應用介面、A4 列印表單與中英雙語字典；狀態維持既有 slug 儲存鍵 `tw-traffic-settle.state.v1` 無損鏡像＋`tw-traffic-settle.state.v2` 修訂號 CAS＋Web Locks（雙向升級／回退演練通過），零 URL 參數／零 `#fragment` 上傳。
- `version.js` / `site.js` / `download.js` / `versions.js` / `sw.js` / `offline.html`：版號、雙快取 Service Worker（已將 `./calc-kit.js` 與 `./calc-descriptor.js` 列入預快取）、單檔離線 `offline.html`。

## Parity Matrix 與舊版缺陷修正

| 項目 | 處置 | 說明 |
| --- | --- | --- |
| 5 類單據、天數×日額、編輯/刪除/清空＋4.5s Undo | `improved` | 升級 `createEditableGridModel`（穩定 `rN` 列 ID、TSV 整批原子貼上）＋ `createHistoryStack` 50 步 Undo/Redo |
| 強制險第 2 條限額與手動扣抵 | `improved` | `ruleSets` 拆 `tw-compulsory-2026-h1`（死亡 200 萬）／`h2`（2026-07-01 起死亡 300 萬），更新 `locales.js` 法規說明 |
| 過失相抵順序、財損不扣抵與整數守恆 | `corrected` | 改用 `BigInt` `HALF_UP` ＋ 人身／財損最大餘數法整數守恆拆分；修正舊版強制險誤扣財損（1,138 筆）、IEEE-754 浮點進位誤差（3 筆）與複合差異（1 筆） |
| 任意分頁直印 A4 調解表、複製／R053 分享 | `preserved` | `triggerGuardedPrint`、2 階段 `copyTextWithFallback`＋手動複製備援區、`E = B2 + B3 − D` 標籤與手機卡片式明細表 |
| `state.v1` 儲存遷移與跨分頁安全 | `improved` | `createRevisionSafeStorage` 無損鏡像與雙向回退演練通過；`TW-TRAFFIC-SETTLE-P1-001` 台灣清晨製表日 `Asia/Taipei` 修正保留 |
| R274 適用期外撤回與覆核提示 | `improved` | 事故日期超出 `2026-01-01..2026-12-31` 時暫停試算並撤回輸出與列印；逾 `reviewDue`（2027-01-15）顯示歷史參考黃條 |
| 手機 `390×844` 與桌機 `1280×800` R203 最短路徑 | `improved` | 首屏直達「載入範例」、五類單據、金額輸入與「加入明細」（手機 `addBtnBottom=753px ≤ 844px`，桌機 `791px ≤ 800px`） |

## 本輪驗收證據（2026-12-31 · `v004`）

- `check-law-spec.mjs tw-traffic-settle --require-r0-verified`：**PASS**（`R0-VERIFIED`，6 官方網址、8 獨立算例、0 error / 0 warn）。
- `tools/differential-test.mjs`（舊引擎 × `calculator-kit` × 獨立 BigInt Oracle）：**10,500 / 10,500 Oracle 驗證通過**（9,358 完全一致、**1,142 筆舊版差異證實並修正**：`art27PropertyOffset: 1138`、`ieee754FloatRound: 3`、`combined: 1`；**0 回歸、0 未決差異、0 不變量失敗**；顛倒扣抵順序突變測試攔截成功）。
- `node --test tools/verify.mjs`：**22 / 22 PASS**（含 10 筆 Oracle、`v1↔v2` 雙向回退與跨分頁 CAS、`EditableGrid` 原子貼上、50 步 Undo/Redo、`LAW_META` 同步驗證）。
- `verify-calc-app.mjs tw-traffic-settle --require-law-spec --smoke`：**PASS**（`oracleCount: 10`、`r230Checks: 9`、`stability-lint --strict`: **0 error / 0 warn**、`stability-smoke`: **8/8 gates**）。
- Chrome CDP 雙端實測與 `file://offline.html`：桌機 `1280×800`（頂列 `44px`、零溢位）、手機 `390×844`（頂列 `48px`、零溢位、Toast Undo 膠囊 `55×44px`）、批次貼上原子拒絕＋有效匯入、Undo/Redo、任意分頁 `@media print`、2026-06-30 / 2026-07-01 切換、2025-12-31 超期撤回、R100/R110 彈窗全數通過。
- **獨立唯讀評審團 2.1（3 輪閉環）**：78（初審，修手機表格/R203/Toast）→ 89（修手機首屏折線與 Toast 避讓）→ **94 / 100（0 P0 / 0 P1，R105/R202、R110、R099、R053、R203 全綠放行）**。

## 已知限制與待實機項目

- 尚待 iOS Safari／Android Chrome 實機列印 PDF 與「加入主畫面」獨立視窗觸控驗證（轉正摘除 `Beta` 前建議補抽查 1 次實際 A4 PDF 列印預覽）。
- 2026 年以前第 2 條看護費等歷史子項修法公報未逐行核對，故自動估算驗證窗嚴格限定於 `2026-01-01` 至 `2026-12-31`。
- Beta 期產品內文 UI 為 `zh-TW`＋`en`；日後轉正前須補齊 18 語系 UI 並通過 `PERSONA-QA.md` 5 角色驗貨。
