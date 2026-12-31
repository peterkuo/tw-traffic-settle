# LAW-SPEC: Taiwan Traffic Accident Settlement & Compulsory Auto Insurance (`tw-traffic-settle`)

## 1. Metadata & Effective Window
- **App Slug**: `tw-traffic-settle`
- **Jurisdiction**: Taiwan (TW — Financial Supervisory Commission & Civil Code)
- **Statute / Scheme**: Civil Code Art. 217 (Contributory Negligence / 過失相抵) & Compulsory Automobile Liability Insurance Act Art. 32 (強制險給付最後扣除; Medical Cap NT$200k; Death/Disability Cap NT$2M pre-2026-07-01 / NT$3M effective 2026-07-01)
- **Active Law Window**: `2026-01-01` to `2026-12-31`
- **Review Due (`reviewDue`)**: `2027-01-15`
- **Currency & Rounding**: TWD (NT$); rounded to nearest integer dollar (`round0`).
- **R0 Status**: `DRAFT`

## 2. Official Primary Sources
| ID | Authority | Document / Page | Official URL |
|---|---|---|---|
| S1 | Financial Supervisory Commission (金融監督管理委員會保險局) | 強制汽車責任保險法給付標準（醫療20萬、死亡給付自2026年7月1日起由200萬調高至300萬）及第32條 | https://www.ib.gov.tw/ |
| S2 | Ministry of Justice Taiwan (全國法規資料庫) | 民法第217條（與有過失）及強制汽車責任保險法第32條（先算過失相抵再扣除強制險） | https://law.moj.gov.tw/ |

## 3. Statutory Parameters, Rules & Exact Formula

### 3.1 Input Fields & Cross-Field Guards
| Field | Type | Range / Enum | Default | Guard / Validation Rule |
|---|---|---|---|---|
| `totalCivilDamagesTwd` | integer | `>= 0` | `1000000` | Total civil damages (medical, lost wages, nursing, pain & suffering, property/vehicle damage). |
| `victimFaultPct` | number | `0..100` | `30` | Victim's contributory fault percentage (`0%–100%`; tortfeasor fault = `100 - victimFaultPct`). |
| `compulsoryInsurancePaidTwd` | integer | `>= 0` | `200000` | Compulsory auto insurance payout received by victim (medical up to `NT$200,000`; death up to `NT$2,000,000` pre-2026-07-01 or `NT$3,000,000` from `2026-07-01`; excludes vehicle/property damage). |

### 3.2 Core Statutory Rules (Supreme Court Practice, S1, S2)
1. **Strict Statutory Order (Art. 217 Civil Code + Art. 32 Compulsory Auto Insurance Act)**:
   - Step 1: Apply contributory negligence FIRST: `liabilityAfterFault = round0(totalCivilDamagesTwd * (1 - victimFaultPct / 100))`.
   - Step 2: Deduct compulsory auto insurance LAST: `netOutOfPocketSettlement = max(0, liabilityAfterFault - compulsoryInsurancePaidTwd)`.
   - NEVER deduct compulsory insurance before applying the fault ratio.

### 3.3 Exact Calculation Algorithm
```text
liabilityAfterFault = round0(totalCivilDamagesTwd * (1 - victimFaultPct / 100))
netSettlementTwd = max(0, liabilityAfterFault - compulsoryInsurancePaidTwd)
```

## 4. Independent Ground-Truth Spot Checks (5 Cases)
1. **Case 1 (Damages NT$1,000,000, 30% victim fault, NT$200,000 compulsory -> 700k - 200k = NT$500,000)**: `totalCivilDamagesTwd=1000000, victimFaultPct=30, compulsoryInsurancePaidTwd=200000, liabilityAfterFault=700000, netSettlementTwd=500000` (S2).
2. **Case 2 (Fatal Damages NT$4,000,000, 30% victim fault, NT$2,000,000 compulsory -> 2.8M - 2M = NT$800,000)**: `totalCivilDamagesTwd=4000000, victimFaultPct=30, compulsoryInsurancePaidTwd=2000000, liabilityAfterFault=2800000, netSettlementTwd=800000` (S1, S2).
3. **Case 3 (Post-2026-07-01 Fatal NT$5,000,000, 20% victim fault, NT$3,000,000 compulsory -> 4M - 3M = NT$1,000,000)**: `totalCivilDamagesTwd=5000000, victimFaultPct=20, compulsoryInsurancePaidTwd=3000000, liabilityAfterFault=4000000, netSettlementTwd=1000000` (S1).
4. **Case 4 (Compulsory exceeds fault-adjusted liability: NT$200k damages, 50% fault = 100k, compulsory 150k -> floored NT$0)**: `totalCivilDamagesTwd=200000, victimFaultPct=50, compulsoryInsurancePaidTwd=150000, liabilityAfterFault=100000, netSettlementTwd=0` (S2).
5. **Case 5 (0% victim fault, NT$500,000 damages, NT$100,000 compulsory -> NT$400,000)**: `totalCivilDamagesTwd=500000, victimFaultPct=0, compulsoryInsurancePaidTwd=100000, liabilityAfterFault=500000, netSettlementTwd=400000` (S2).

## 5. Uncertainties & Open Questions
- **Runtime MISMATCH (LOW)**: Fault-first then compulsory-last rounding formula in `app.js:439-444` passes all 5 spot checks in manual compulsory mode, but auto mode (`app.js:7,429-434`) caps compulsory at NT$200,000 injury medical only and `locales.js:40,141` lacks the 2026-07-01 NT$3M death/disability cap.

## 6. Change Verification Gate Log
| Date | Verified By | Status | Summary | Sources Checked |
|---|---|---|---|---|
| 2026-12-31 | codex-law-backfill | `verified-enacted-in-force` | Verified Taiwan traffic settlement statutory order (fault ratio first per Civil Code Art. 217, compulsory insurance deduction last per Art. 32, 2026-07-01 NT$3M death limit) across 5 independent spot checks before runtime audit. | S1, S2 |
| 2026-12-31 | R0 Auditor P2-T1-B15 | `implementation-bug` | Runtime auto mode caps compulsory at NT$200k medical only and omits 2026-07-01 NT$3M death cap; kept as DRAFT (LOW priority). | S1, S2 |
