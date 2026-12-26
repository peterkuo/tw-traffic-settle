# tw-traffic-settle 專案規則

此為獨立的純靜態 GitHub Pages Web App「車禍和解理賠明細整理包（Taiwan Traffic Accident Claim Sheet）」。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文（台灣）溝通。

- 每次施工先依共用開工流程檢查規範更新，按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（**必先完整讀完第一層「願景／憲法／真人原話」與第二層「給人看的技術真相」，絕不擅改真人原話與憲法**）、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。
- App 交付內容修改後先核對 `origin/main`，第一次預覽前執行 `node tools/prepare-preview.mjs` 編下一版並建置單檔，再跑 `node --test tools/verify.mjs`、共用庫 `stability-lint.mjs tw-traffic-settle` 與 `stability-smoke.mjs tw-traffic-settle`。

## 本專案特有規格與例外（地區限定）

- **地區分類**：本專案屬於 `../webapp-kit/languages.md` 定義之 **(A) 類硬法規／硬格式地區限定 App**，ISO 3166-1 alpha-2 地區代碼為 **`TW`**，於 `index.html` 標註 `data-region="TW"`（公開清單 `webApps` 亦標記 `data-region="TW"`）。
- **語系豁免條款（Beta 期）**：依 `languages.md`「(A) 類硬地區限定 App」條款與授權，本專案於 `Beta` 期之產品內文 UI **僅實作台灣繁體中文（`zh-TW`）與英文（`en`）**，其餘語系安全回退至 `en`（`zh-Hant` / `zh-HK` / `zh-MO` 回退至 `zh-TW`）。公開清單用之 `tools/directory-names.json` 仍維持全 18 語系簡短名稱並附註適用地區（Taiwan）。待日後拍板轉為正式版（移除 `Beta` 標記）前，須再補齊 18 語系 UI 並通過 `PERSONA-QA.md` 5 角色驗貨。
- **法規與免責聲明**：計算邏輯依據台灣現行《強制汽車責任保險法》（第 32 條扣抵）與《強制汽車責任保險給付標準》（傷害醫療總額 NT$ 200,000、病房差額 NT$ 1,500/日、膳食 NT$ 180/日、接送 NT$ 20,000、住院看護 NT$ 1,200/日最高 30 日 NT$ 36,000），主畫面與「？」說明頁及列印表底端必須清楚標註「僅供本機試算參考，非正式法律／稅務意見」。
- **零上傳隱私**：所有事故日期、當事人代稱、單據明細與肇責條件皆僅保存於瀏覽器 `localStorage`，絕不寫入 URL 參數、統計請求或遠端伺服器。
