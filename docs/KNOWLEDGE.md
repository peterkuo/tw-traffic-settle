# tw-traffic-settle 專案知識庫

> 最後壓縮日期：2026-12-26
> 本檔為 `tw-traffic-settle` 專案專屬知識（純標準 Markdown、隨專案 Git 保存；壓縮後維持 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 讓台灣車禍當事人在準備鄉鎮市區調解會或保險理賠時，能用手機或電腦零上傳整理醫療收據、交通、看護、薪資與財損，依強制險限額與肇責比例算清楚淨求償金額，並直接印出乾淨的 A4 調解明細表。

### 🏛️ 不可動憲法原則
1. **地區限定 (`TW`)**：專注台灣車禍理賠與《強制汽車責任保險給付標準》實務計算，標註 `data-region="TW"`。
2. **本機零上傳**：事故資訊、單據明細與當事人代稱只存本機 `localStorage`，絕不送往任何伺服器或帶入 URL/統計。
3. **極簡無印工具氣質**：無廉價 emoji 按鈕、數字採等寬排版防抖動、支援單檔離線 `offline.html` 與 `@media print` A4 直印。
4. **明確免責聲明**：固定於主頁、調解表與「？」說明明確標註法規依據與「僅供本機試算參考，非正式法律／稅務意見」。

### 🗣️ 真人關鍵原話摘錄
- `2026-12-26`：「Organizes medical receipts, transit fares, caregiver costs, lost wages, and compulsory insurance limits into a clean printable mediation statement (調解明細表).」
- `2026-12-26`：「產品內文 UI 只做目標國母語（zh-TW）＋英文（en），其餘語系安全回退至 en 或 zh-TW；公開清單用 tools/directory-names.json 仍須填齊 18 語系簡短名稱（並註明適用地區）。」

## 💡 第二層：給人看的技術真相與決策依據

- `2026-12-26`｜強制險與民事肇責雙軌邏輯｜依台灣《強制汽車責任保險法》第 32 條，強制險傷害醫療（上限 20 萬，無過失責任）若由對造強制險給付，須於對造應分擔之民事損害總額中扣抵；因此調解實務最常需要確認「對造應負總額 − 強制險扣抵 − 已墊付 ＝ 不含強制險之調解淨額」，避免雙方在調解桌上重複計算或漏扣。
- `2026-12-26`｜(A) 類 Beta 語系邊界｜Beta 版只做 `zh-TW` 與 `en`（其餘語系安全回退 `en`），因此 `tools/verify.mjs` 檢查 `['en', 'zh-TW']`；日後轉正前須補齊 18 語系 UI 並將 `verify.mjs` 恢復 18 語系檢查。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策（為何這樣做）
- `2026-12-26`｜UI 精簡與 R100 頂列｜將 `#language` 語系選單收折至「？」說明彈窗頂端，主頁頂列只留標題、`v001 · Beta by TaiOne` 與 `?` 按鈕，確保 `390×844` 手機首屏能完整呈現淨額摘要與三大操作按鈕。
- `2026-12-26`｜列印即切換 A4 表單｜在 `@media print` 強制顯示 `#statementPanel` 並隱藏編輯控件，無論使用者當下停留在「單據與條件」或「調解表預覽」分頁，點擊「列印／存 PDF」都能直接輸出完整 A4 調解明細表。

### 踩坑與解法（防重踩）
- `2026-12-26`｜`site.js` `canApplyUpdate()` 模板相依｜範本 `site.js` 原為 `return count === 0`，改寫 `app.js` 時必須一併改為檢查 `isIdleForUpdate()` 並保留 `typeof count === 'number'` 相容分支，避免 `verify.mjs` 隔離測試失敗或真實瀏覽器報 `ReferenceError`。

### 🚫 故意不做／已否決方案（Anti-Patterns）
- `2026-12-26`｜不強制填寫身分證字號或完整個資｜調解整理包以快速試算與清單對帳為主，當事人姓名／案號全數選填且留空也可列印，避免蒐集敏感個資風險。
- `2026-12-26`｜不在 Beta 期硬翻 18 語系 UI｜依 `languages.md` (A) 類豁免條款，Beta 期只維護 `zh-TW` + `en`，避免未經實戰打磨前浪費翻譯成本。

## 📥 第四層：近期討論收件區（待壓縮）

- `2026-12-31`（v004，`R0-VERIFIED`＋`calculator-kit` v1.1.0 同位取代）：
  - **法規雙核 (`docs/LAW-SPEC.md`)**：核實全國法規資料庫正確 pcode（民法第 217 條 `B0000001`、強制險法第 27／32 條 `G0390060`、給付標準 `G0390067`）與 2026-05-29 會銜修正令（`金管保產字第11504520061號`／`交運字第11500129251號`，2026-07-01 起死亡與第一級失能 200 萬→300 萬、合計 320 萬）；明確標示自動估算僅適用第 2 條傷害醫療，且 2026 前第 2 條歷史子項公報未逐行稽核。
  - **核心修正**：改以 `calculator-kit` 純 L1 JSON 描述檔（`BigInt HALF_UP`＋人身／財損最大餘數守恆拆分）取代手寫計算，**根治強制險誤扣財損（10,500 組對拍抓出 1,138 筆）與 IEEE-754 浮點進位誤差（3 筆＋複合 1 筆）**，並保留 `tw-traffic-settle.state.v1` 無損回退鏡像、`EditableGrid` 原子 TSV 貼上、50 步 Undo/Redo 與超期撤回。
  - **踩坑備忘**：(1) `calculator-kit` 的 `op: "const"` 回傳參數原始字串，需改用 `math.add([param, { int: "0" }])` 才會轉為 `BigInt`；(2) `stability-lint --strict`（R202 `css-print-hidden-guard`）要求保留全域 `[hidden] { display: none !important; }`（不可僅限 `@media screen`）；(3) `stability-lint` `law-meta-missing` 靜態檢查不追 `Descriptor.LAW_META`，需在 `app.js` 保留同步常數並以 `verify.mjs` 鎖定零漂移；(4) 手機 `390×844` `@media (max-width: 600px)` 覆寫需放 `style.css` 檔尾才不會被後續基礎規則覆蓋。
  - **獨立評審團 2.1**：v004 經 3 輪閉環達 **94 / 100（0 P0 / 0 P1）**，五項底線全綠。
- v003 同來源、同一理賠案以單據 ID 和編輯起始內容核對。鎖內重讀，僅套用本次變更。清空或範例取代前核對快照，清空復原保留新單據。無跨裝置同步。TW 金額為整元，未更動法規、日期或給付計算。

## 領域與參考關係

```knowledge-links
{"app":"tw-traffic-settle","domain":"台灣理賠明細試算","secondary":["本機單據與列印"],"families":["docs/KNOWLEDGE-CALC-FINANCE.md"],"links":[]}
```

本案為家族既有列印參考。分頁儲存遵循共用 R204，不共享其他 App 的資料、程式或理賠公式。
