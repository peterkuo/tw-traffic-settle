# LAW-SPEC — `tw-traffic-settle` (Taiwan `2026`)

> **Truth-First Constitution (R274 r3 #3431)**:
> 1. Primary official sources and independent hand-calculated ground-truth spot checks are dual-verified before authoring `descriptor.json`, runtime code, or Oracle expectations.
> 2. Statutory changes require Change Verification Gate classification before altering active calculation rules.
> 3. Every Oracle case is derived independently from primary statutory text in Sections 2–3, never from a legacy or candidate runtime engine.

---

## 1. Metadata & Effective Window

- **App Slug**: `tw-traffic-settle`
- **Primary Model / Region**: `A+C+D+G` · `TW` (`timeZone`: `Asia/Taipei`)
- **Jurisdiction**: Taiwan (TW — Financial Supervisory Commission Insurance Bureau, Ministry of Transportation and Communications, Ministry of Justice)
- **Statute / Scheme**: Civil Code Art. 217 (Contributory Negligence / 過失相抵) & Compulsory Automobile Liability Insurance Act Art. 27 / Art. 32 (給付範圍與最終扣除) & Compulsory Automobile Liability Insurance Benefit Standards Art. 2, 3, 6, 7, 9
- **Active Law Window**: `2026-01-01` to `2026-12-31` (`reviewDue`: `2027-01-15`)
- **Currency & Rounding**: TWD (`NT$`), `moneyDigits: 0`, statutory civil court practice `HALF_UP` (元以下四捨五入)
- **R0 Status**: `R0-VERIFIED` (Checked At: `2026-12-31`)
- **Rule pin**:
  - `tw-compulsory-2026-h1` (`2026-01-01` to `2026-07-01`, `toExclusive: 2026-07-01`): S1–S4; injury medical cap `NT$200,000` (ward `NT$1,500/day`, meal `NT$180/day`, transit `NT$20,000`, caregiver `NT$1,200/day` × max `30` days = `NT$36,000`); death / Grade-1 disability `NT$2,000,000`; combined cap `NT$2,200,000`.
  - `tw-compulsory-2026-h2` (`2026-07-01` to `2027-01-01`, `toExclusive: 2027-01-01`): S1–S5; injury medical Art. 2 unchanged (`NT$200,000` & sub-limits above); death / Grade-1 disability raised to `NT$3,000,000` (Grades 2–15 proportionally raised); combined cap `NT$3,200,000`; applicable by **accident occurrence date** (`accidentDate`).
  - Product scope: Auto-estimate mode models Art. 2 injury medical receipts only. Death/disability payouts and approved insurer amounts are entered via manual offset mode. Compulsory payout offsets bodily-injury fault share only and never reduces property-damage fault share (Art. 27 & Art. 32). Out-of-window evaluation dates trigger historical-reference / reviewDue warning rather than silently presenting unreviewed future law as verified.
  - Non-official convention explicitly labeled: `HALF_UP` rounding to whole TWD follows consistent Taiwan civil court practice (S6), not a literal statute clause.
- **Review**: Dual-verified independently (primary compiler + independent read-only legal reviewer isolated from `app.js`, `locales.js`, and `tools/verify.mjs`). Verified primary MOJ statute codes (`B0000001`, `G0390060`, `G0390067`), 2026-05-29 joint amendment order (`金管保產字第11504520061號` / `交運字第11500129251號`), Supreme Court ordering & non-property-offset rulings, and all 8 independent hand-calculated spot checks. Note: pre-2026 historical gazette text for Art. 2 caregiver sub-limit revisions (2014/2017) was not fetched line-by-line, so active auto-mode claims apply strictly to the `2026-01-01` to `2026-12-31` verified window without making unverified assertions about earlier sub-limit effective dates.

---

## 2. Official Primary Sources（一次官方法源）

| # | Authority / Statute / Gazette | Effective Window | Status | Official URL |
|---|---|---|---|---|
| S1 | Ministry of Justice — 《民法》第 217 條（與有過失／過失相抵）(`B0000001`) | In force | `in-force` | https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=B0000001&flno=217 |
| S2 | Ministry of Justice — 《強制汽車責任保險法》第 32 條（強制險給付視為損害賠償一部分，得於請求時扣除之）(`G0390060`) | In force | `in-force` | https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=G0390060&flno=32 |
| S3 | Ministry of Justice — 《強制汽車責任保險給付標準》第 2、3、6、7、9 條 (`G0390067`)（傷害醫療 NT$200,000、病房差額 NT$1,500/日、膳食 NT$180/日、接送 NT$20,000、看護 NT$1,200/日×最高 30 日） | `2026-01-01` – `2026-12-31` | `in-force` | https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0390067 |
| S4 | FSC / MOTC Joint Amendment Order（`金管保產字第11504520061號`、`交運字第11500129251號`, 2026-05-29; amending Art. 3, 6, 7, 9; Art. 2 unchanged）— 死亡及第 1 等級失能給付由 NT$2,000,000 調高至 NT$3,000,000，合計上限由 NT$2,200,000 調高至 NT$3,200,000，以事故發生日為準 | `2026-07-01` – | `in-force` | https://www.fsc.gov.tw/ |
| S5 | FSC Insurance Bureau — 強制汽車責任保險法給付標準沿革與理賠公告（`LawHistory` & `ib.gov.tw`） | `2026-01-01` – `2026-12-31` | `in-force` | https://law.moj.gov.tw/LawClass/LawHistory.aspx?pcode=G0390067 |
| S6 | Judicial Yuan — 最高法院 104 年度台上字第 1743 號、106 年度台上字第 825 號（先過失相抵、後最終全額扣除強制險）、94 年度台上字第 1403 號（含非財產上慰撫金）及臺灣高等法院 109 年度上易字第 1077 號／新北地院 113 年度簡上字第 272 號（元以下四捨五入慣例） | In force (settled practice) | `in-force` | https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=G0390060&flno=27 |

---

## 3. Statutory Parameters, Tables & Calculation Semantics

### 3.1 Parameters & Thresholds (S3, S4)

| Parameter | `tw-compulsory-2026-h1` (`2026-01-01`..`2026-06-30`) | `tw-compulsory-2026-h2` (`2026-07-01`..`2026-12-31`) | Statutory Basis |
|---|---:|---:|---|
| Injury Medical Total Cap | `NT$200,000` | `NT$200,000` | Benefit Standards Art. 2 |
| Hospital Ward Room Difference Cap | `NT$1,500 / day` | `NT$1,500 / day` | Benefit Standards Art. 2 |
| Hospital Meal Cap (no receipt needed per FSC ruling) | `NT$180 / day` | `NT$180 / day` | Benefit Standards Art. 2 |
| Reasonable Medical Transit Cap | `NT$20,000` | `NT$20,000` | Benefit Standards Art. 2 |
| Caregiver Cap (inpatient / MD-certified home care) | `NT$1,200 / day`, max `30` days (`NT$36,000`) | `NT$1,200 / day`, max `30` days (`NT$36,000`) | Benefit Standards Art. 2 |
| Death / Grade-1 Disability Cap (manual mode reference) | `NT$2,000,000` | `NT$3,000,000` | Benefit Standards Art. 3, 6, 9 |
| Combined Per-Person Per-Accident Cap (manual mode reference) | `NT$2,200,000` | `NT$3,200,000` | Benefit Standards Art. 7, 9 |

Other Art. 2 reference sub-limits (informational in help/disclaimer): prosthetics `NT$50,000` per limb; dentures `NT$10,000/tooth` (max `NT$50,000` for 5+ teeth); prosthetic eyes `NT$10,000/eye`; non-NHI necessary medical materials / non-therapeutic aids `NT$20,000`.

### 3.2 Formula, Calculation Order & Statutory Rounding (S1, S2, S6)

1. **Auto-Estimate Compulsory Medical Pool (Art. 2)**:
   - For each medical `ward` item with `days > 0`: `min(amount, HALF_UP(days × 1500))`; for `meal` with `days > 0`: `min(amount, HALF_UP(days × 180))`; other medical subtypes (`general`, `emergency`, `certificate`): `amount`.
   - `eligibleTransit = min(sum(transit), 20000)`.
   - For each `caregiver` item with `days > 0`: `min(amount, HALF_UP(days × 1200))` (else `amount`), summed then `min(..., 36000)`.
   - `estimatedCompulsory = min(200000, eligibleMedical + eligibleTransit + eligibleCaregiver)`.
   - In `manual` mode, `compulsoryOffset = manualCompulsory` (no `NT$200,000` clamp, supporting death/disability payouts up to `NT$2,000,000` / `NT$3,000,000` or combined `NT$2,200,000` / `NT$3,200,000`).
2. **Damages Grouping**:
   - `bodilyGross = medical + transit + caregiver + wages + consolation` (personal-injury / non-pecuniary damages covered under Art. 27 & Supreme Court 94台上1403).
   - `propertyGross = property` (vehicle repair / helmet / personal property; excluded from compulsory insurance).
   - `grossDamages = bodilyGross + propertyGross`.
3. **Strict Statutory Order (Fault First, Compulsory Last, Exact Integer Conservation)**:
   - `otherPartyShare = HALF_UP(grossDamages × faultPct / 100)` (where `faultPct = 100 - victimFaultPct`, range `0..100`).
   - `selfPartyShare = grossDamages - otherPartyShare` (exact conservation: `otherPartyShare + selfPartyShare === grossDamages`).
   - Allocate `otherPartyShare` between `bodily` and `property` via exact Largest Remainder (tie-break: `bodily` first), giving `bodilyFaultShare` and `propertyFaultShare` with exact conservation: `bodilyFaultShare + propertyFaultShare === otherPartyShare`.
   - Deduct compulsory insurance **only from bodily-injury fault share** (Art. 27 & Art. 32): `bodilyAfterCompulsory = max(0, bodilyFaultShare - compulsoryOffset)`.
   - Final net claim: `netCivilClaim = max(0, bodilyAfterCompulsory + propertyFaultShare - prepaid)`.
   - **Never** deduct compulsory insurance before applying the fault ratio, and **never** use compulsory bodily-injury payout to wipe out property-damage fault share.
4. **Statutory Rules vs Local Conventions / Product Assumptions**:
   - Hard law: Art. 217 ordering, Art. 27 bodily-only scope, Art. 32 final full deduction, Art. 2 sub-limits, 2026-07-01 Art. 3/6/7/9 increase by accident date.
   - Local court convention (non-statutory): `HALF_UP` rounding to whole TWD (S6).
   - Product assumption: Auto-estimate mode checks `NT$200k` / `1,500` / `180` / `20k` / `1,200×30d` against logged receipts; receipts requiring physician justification (e.g. home nursing, prosthetic/dental/medical-material sub-caps) and vehicle parts depreciation are verified separately by the user/mediator. Zero-PII storage: all case metadata and receipts stay exclusively in local `localStorage` with zero URL parameters or server uploads.

### 3.3 Eligibility, Exceptions & Exclusions
- Excludes compulsory insurance claim eligibility for vehicle/property damage (`property`).
- Excludes formal adjudication of liability percentages, parts depreciation schedules, labor-capacity loss annuities, or criminal traffic penalties.
- Mediation agreements should explicitly state whether the agreed sum **excludes** separate compulsory insurance payouts, otherwise practice may presume inclusion under Art. 32.
- If `accidentDate` falls outside `2026-01-01`..`2026-12-31`, UI surfaces a date-window / reviewDue notice rather than presenting unverified rules as current. (Note: `2012-03-01`..`2025-12-31` death cap was `NT$2,000,000` and injury medical total cap was `NT$200,000`, but earlier historical Art. 2 sub-limit gazettes were not exhaustively audited line-by-line.)

---

## 4. Independent Ground-Truth Spot Checks（8 筆獨立手算算例）

> Derived directly from Sections 2–3 primary statutes and Supreme Court rulings independently before implementation:

1. **Case 1 (Default Civil + Compulsory Offset, S1/S2/S6)**: `bodilyGross=1000000, propertyGross=0, faultPct=70 (victimFaultPct=30), compulsoryOffset=200000, prepaid=0` → `otherPartyShare = HALF_UP(1000000 × 70 / 100) = 700000; bodilyAfterCompulsory = 700000 - 200000 = 500000` = **`netCivilClaim=500000`**
2. **Case 2 (Pre-2026-07-01 Death Case Reference, S3/S4/S6)**: `accidentDate=2026-06-30, bodilyGross=4000000, propertyGross=0, faultPct=70, compulsoryOffset=2000000 (manual, H1 cap NT$2M), prepaid=0` → `otherPartyShare = 2800000; netCivilClaim = 2800000 - 2000000` = **`800000`**
3. **Case 3 (Post-2026-07-01 Death Case Reference, S4/S6)**: `accidentDate=2026-07-01, bodilyGross=5000000, propertyGross=0, faultPct=80, compulsoryOffset=3000000 (manual, H2 cap NT$3M), prepaid=0` → `otherPartyShare = 4000000; netCivilClaim = 4000000 - 3000000` = **`1000000`**
4. **Case 4 (Compulsory Exceeds Fault-Adjusted Bodily Liability, S2/S6)**: `bodilyGross=200000, propertyGross=0, faultPct=50, compulsoryOffset=150000, prepaid=0` → `otherPartyShare = 100000; max(0, 100000 - 150000)` = **`0`**
5. **Case 5 (100% Other-Party Fault, Zero Contributory Negligence, S2)**: `bodilyGross=500000, propertyGross=0, faultPct=100, compulsoryOffset=100000, prepaid=0` → `500000 - 100000` = **`400000`**
6. **Case 6 (Art. 2 Sub-Caps Auto-Estimate Mode, S3/S6)**: `ward=6000 (3d -> cap 4500), medicalGeneral=180000, transit=25000 (cap 20000), caregiver=40000 (20d -> cap 24000), wages=20000, property=15000, consolation=50000, faultPct=70, prepaid=10000` → `eligibleMedical=184500, eligibleTransit=20000, eligibleCaregiver=24000, raw=228500 -> estimatedCompulsory=200000; grossDamages=336000; otherPartyShare=235200 (bodily=224700, property=10500); bodilyAfterCompulsory=24700; netCivilClaim = max(0, 24700 + 10500 - 10000)` = **`25200`**
7. **Case 7 (Exact Half-TWD Rounding Boundary, S6)**: `bodilyGross=1005, propertyGross=0, faultPct=70, compulsoryOffset=0, prepaid=0` → `1005 × 70 / 100 = 703.5 -> HALF_UP` = **`otherPartyShare=704, netCivilClaim=704`**
8. **Case 8 (Art. 27/32 Property Damage Non-Offset Boundary, S2/S6)**: `bodilyGross=100000, propertyGross=50000, faultPct=30, compulsoryOffset=100000 (manual), prepaid=0` → `grossDamages=150000; otherPartyShare=45000 (bodilyFaultShare=30000, propertyFaultShare=15000); bodilyAfterCompulsory = max(0, 30000 - 100000) = 0; netCivilClaim = 0 + 15000` = **`15000`**

---

## 5. Uncertainties & Open Questions
- None.

---

## 6. Change Verification Gate Log（既有 App 變更核實紀錄）

| Date | Reported Change | Classification | Primary Evidence | Action Taken |
|---|---|---|---|---|
| 2026-12-31 | Initial R0 baseline backfill | `verified-enacted-in-force` | S1, S2, S3 | Verified Art. 217 & Art. 32 ordering and 2026-07-01 NT$3M death limit |
| 2026-12-31 | Independent R0 dual-verification & MOJ pcode correction (`G0390067`) | `verified-enacted-in-force` | S1, S2, S3, S4, S5, S6 | Dual-verified 8 spot checks; split `2026-h1`/`2026-h2` ruleSets; documented pre-2026 Art. 2 sub-limit history scope caveat; promoted to `R0-VERIFIED` |
| 2026-12-31 | Legacy `locales.js` cites Mar 2012 only (omits 2026-07-01 NT$3M death/disability cap & Art. 27 property caveat) | `implementation-bug` | S3, S4, S6 | Scheduled for fix in Stage 2 `calculator-kit` migration (auto-mode explicitly scoped to Art. 2 injury medical; manual mode supports NT$2M/NT$3M death/disability payouts) |
| 2026-12-31 | Legacy `app.js` subtracts compulsory payout from combined bodily+property share & uses IEEE-754 `Math.round` | `implementation-bug` | S6 | Scheduled for fix in Stage 2 `calculator-kit` migration via `BigInt` `HALF_UP` + `bodily`/`property` largest-remainder split so compulsory never offsets `property` |
