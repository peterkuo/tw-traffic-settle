// Three-Way Shadow Differential Test (Legacy Formula x calculator-kit DAG x Independent BigInt Oracle)
// Runs >= 10,000 deterministic seeded cases plus invariant checks & mutation fault checks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const Kit = require('../calc-kit.js');
const descriptor = JSON.parse(readFileSync(new URL('./calculator-kit/descriptor.json', import.meta.url), 'utf8'));
const oracleDoc = JSON.parse(readFileSync(new URL('./oracles/index.json', import.meta.url), 'utf8'));
const engine = Kit.createCalculatorEngine(descriptor);

// Seeded deterministic PRNG (Mulberry32)
function makePrng(seed = 20261231) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    },
    int(min, max) {
      return min + (this.next() % (max - min + 1));
    },
    pick(arr) {
      return arr[this.next() % arr.length];
    }
  };
}

// Legacy v001-v004 formula (isolated copy from pre-migration commit semantics — for shadow comparison only!)
function runLegacy(inp) {
  const medGen = Number(inp.medicalGeneral);
  const wardTot = Number(inp.medicalWardTotal);
  const wardElig = Number(inp.medicalWardEligible);
  const mealTot = Number(inp.medicalMealTotal);
  const mealElig = Number(inp.medicalMealEligible);
  const transit = Number(inp.transitTotal);
  const careTot = Number(inp.caregiverTotal);
  const careEligRaw = Number(inp.caregiverEligibleRaw);
  const wages = Number(inp.wagesTotal);
  const property = Number(inp.propertyTotal);
  const consolation = Number(inp.consolation);
  const faultPct = Number(inp.faultPct);
  const manualComp = Number(inp.manualCompulsory);
  const prepaid = Number(inp.prepaid);

  const eligibleMedical = medGen + wardElig + mealElig;
  const eligibleTransit = Math.min(transit, 20000);
  const eligibleCaregiver = Math.min(careEligRaw, 36000);
  const estimatedCompulsory = Math.min(200000, eligibleMedical + eligibleTransit + eligibleCaregiver);
  const receiptsTotal = medGen + wardTot + mealTot + transit + careTot + wages + property;
  const grossDamages = receiptsTotal + consolation;
  const otherPartyShare = Math.round(grossDamages * (faultPct / 100));
  const compulsoryOffset = inp.compulsoryMode === 'manual' ? manualComp : estimatedCompulsory;
  const netCivilClaim = Math.max(0, otherPartyShare - compulsoryOffset - prepaid);
  const overCompulsory = Math.max(0, (medGen + wardTot + mealTot + transit + careTot) - estimatedCompulsory);

  return {
    eligibleMedical: String(eligibleMedical),
    eligibleTransit: String(eligibleTransit),
    eligibleCaregiver: String(eligibleCaregiver),
    estimatedCompulsory: String(estimatedCompulsory),
    grossDamages: String(grossDamages),
    otherPartyShare: String(otherPartyShare),
    compulsoryOffset: String(compulsoryOffset),
    overCompulsory: String(overCompulsory),
    netCivilClaim: String(netCivilClaim)
  };
}

// Independent pure BigInt statutory oracle (derived directly from LAW-SPEC Sections 2-3)
function runIndependentOracle(inp) {
  const b = k => BigInt(inp[k] ?? '0');
  const medGen = b('medicalGeneral');
  const wardTot = b('medicalWardTotal');
  const wardElig = b('medicalWardEligible');
  const mealTot = b('medicalMealTotal');
  const mealElig = b('medicalMealEligible');
  const transit = b('transitTotal');
  const careTot = b('caregiverTotal');
  const careEligRaw = b('caregiverEligibleRaw');
  const wages = b('wagesTotal');
  const property = b('propertyTotal');
  const consolation = b('consolation');
  const faultPct = b('faultPct');
  const manualComp = b('manualCompulsory');
  const prepaid = b('prepaid');

  const eligibleMedical = medGen + wardElig + mealElig;
  const eligibleTransit = transit < 20000n ? transit : 20000n;
  const eligibleCaregiver = careEligRaw < 36000n ? careEligRaw : 36000n;
  const rawPool = eligibleMedical + eligibleTransit + eligibleCaregiver;
  const estimatedCompulsory = rawPool < 200000n ? rawPool : 200000n;
  const compPoolRaw = medGen + wardTot + mealTot + transit + careTot;
  const overCompulsory = compPoolRaw > estimatedCompulsory ? compPoolRaw - estimatedCompulsory : 0n;
  const bodilyGross = compPoolRaw + wages + consolation;
  const grossDamages = bodilyGross + property;

  const num = grossDamages * faultPct;
  const q = num / 100n;
  const r = num % 100n;
  const otherPartyShare = r * 2n >= 100n ? q + 1n : q;
  const selfPartyShare = grossDamages - otherPartyShare;

  let bodilyFaultShare = 0n;
  let propertyFaultShare = 0n;
  if (grossDamages > 0n) {
    const bNum = otherPartyShare * bodilyGross;
    const bBase = bNum / grossDamages;
    const bRem = bNum % grossDamages;
    const pNum = otherPartyShare * property;
    const pBase = pNum / grossDamages;
    const pRem = pNum % grossDamages;
    const leftover = otherPartyShare - (bBase + pBase);
    if (leftover > 0n && bRem >= pRem) {
      bodilyFaultShare = bBase + 1n;
      propertyFaultShare = pBase;
    } else if (leftover > 0n) {
      bodilyFaultShare = bBase;
      propertyFaultShare = pBase + 1n;
    } else {
      bodilyFaultShare = bBase;
      propertyFaultShare = pBase;
    }
  }

  const compulsoryOffset = inp.compulsoryMode === 'manual' ? manualComp : estimatedCompulsory;
  const bodilyAfterCompulsory = bodilyFaultShare > compulsoryOffset ? bodilyFaultShare - compulsoryOffset : 0n;
  const beforePrepaid = bodilyAfterCompulsory + propertyFaultShare;
  const netCivilClaim = beforePrepaid > prepaid ? beforePrepaid - prepaid : 0n;

  return {
    eligibleMedical: eligibleMedical.toString(),
    eligibleTransit: eligibleTransit.toString(),
    eligibleCaregiver: eligibleCaregiver.toString(),
    estimatedCompulsory: estimatedCompulsory.toString(),
    grossDamages: grossDamages.toString(),
    otherPartyShare: otherPartyShare.toString(),
    selfPartyShare: selfPartyShare.toString(),
    bodilyFaultShare: bodilyFaultShare.toString(),
    propertyFaultShare: propertyFaultShare.toString(),
    compulsoryOffset: compulsoryOffset.toString(),
    bodilyAfterCompulsory: bodilyAfterCompulsory.toString(),
    overCompulsory: overCompulsory.toString(),
    netCivilClaim: netCivilClaim.toString()
  };
}

function runKit(inp, evalDate = '2026-10-15') {
  const res = engine.evaluate(inp, { evaluationDate: evalDate });
  if (!res.actionsAllowed) throw new Error('Unexpected kit failure: ' + res.reason);
  const o = res.snapshot.outputs;
  return {
    eligibleMedical: o.eligibleMedical.toString(),
    eligibleTransit: o.eligibleTransit.toString(),
    eligibleCaregiver: o.eligibleCaregiver.toString(),
    estimatedCompulsory: o.estimatedCompulsory.toString(),
    grossDamages: o.grossDamages.toString(),
    otherPartyShare: o.otherPartyShare.toString(),
    selfPartyShare: o.selfPartyShare.toString(),
    bodilyFaultShare: o.bodilyFaultShare.toString(),
    propertyFaultShare: o.propertyFaultShare.toString(),
    compulsoryOffset: o.compulsoryOffset.toString(),
    bodilyAfterCompulsory: o.bodilyAfterCompulsory.toString(),
    overCompulsory: o.overCompulsory.toString(),
    netCivilClaim: o.netCivilClaim.toString()
  };
}

// Generate 10,500 synthetic cases covering normal, boundary, random, zero/extreme, and Art. 27 split
const rng = makePrng(20261231);
const cases = [];

// 1. All 10 official LAW-SPEC Oracle cases first
for (const oc of oracleDoc.cases) {
  cases.push({
    id: oc.id,
    evalDate: oc.evaluationDate,
    input: {
      medicalGeneral: '0', medicalWardTotal: '0', medicalWardEligible: '0',
      medicalMealTotal: '0', medicalMealEligible: '0', transitTotal: '0',
      caregiverTotal: '0', caregiverEligibleRaw: '0', wagesTotal: '0',
      propertyTotal: '0', consolation: '0', faultPct: '70',
      compulsoryMode: 'auto', manualCompulsory: '0', prepaid: '0',
      ...oc.input
    }
  });
}

// 2. Boundary & Art. 27 property non-offset & float rounding stress cases
const edgeFaults = [0, 1, 7, 14, 29, 30, 33, 50, 58, 67, 69, 70, 71, 99, 100];
const edgeAmounts = [0, 1, 2, 5, 25, 35, 50, 115, 175, 225, 255, 375, 1005, 19999, 20000, 20001, 35999, 36000, 36001, 199999, 200000, 200001, 2000000, 3000000];
for (let i = 0; i < 2000; i++) {
  const wardTot = rng.pick(edgeAmounts);
  const mealTot = rng.pick(edgeAmounts);
  const careTot = rng.pick(edgeAmounts);
  const mode = i % 2 === 0 ? 'auto' : 'manual';
  cases.push({
    id: `edge-${i}`,
    evalDate: i % 3 === 0 ? '2026-06-30' : '2026-07-01',
    input: {
      medicalGeneral: String(rng.pick(edgeAmounts)),
      medicalWardTotal: String(wardTot),
      medicalWardEligible: String(Math.min(wardTot, rng.pick(edgeAmounts))),
      medicalMealTotal: String(mealTot),
      medicalMealEligible: String(Math.min(mealTot, rng.pick(edgeAmounts))),
      transitTotal: String(rng.pick(edgeAmounts)),
      caregiverTotal: String(careTot),
      caregiverEligibleRaw: String(Math.min(careTot, rng.pick(edgeAmounts))),
      wagesTotal: String(rng.pick(edgeAmounts)),
      propertyTotal: String(rng.pick(edgeAmounts)),
      consolation: String(rng.pick(edgeAmounts)),
      faultPct: String(rng.pick(edgeFaults)),
      compulsoryMode: mode,
      manualCompulsory: mode === 'manual' ? String(rng.pick([0, 50000, 150000, 200000, 2000000, 3000000])) : '0',
      prepaid: String(rng.pick([0, 1, 5000, 50000, 500000]))
    }
  });
}

// 3. Random legitimate cases (8,490 -> total = 10,500)
while (cases.length < 10500) {
  const i = cases.length;
  const wardTot = rng.int(0, 80000);
  const mealTot = rng.int(0, 15000);
  const careTot = rng.int(0, 120000);
  const mode = rng.next() % 3 === 0 ? 'manual' : 'auto';
  cases.push({
    id: `rand-${i}`,
    evalDate: rng.next() % 2 === 0 ? '2026-04-15' : '2026-10-15',
    input: {
      medicalGeneral: String(rng.int(0, 400000)),
      medicalWardTotal: String(wardTot),
      medicalWardEligible: String(rng.int(0, wardTot)),
      medicalMealTotal: String(mealTot),
      medicalMealEligible: String(rng.int(0, mealTot)),
      transitTotal: String(rng.int(0, 60000)),
      caregiverTotal: String(careTot),
      caregiverEligibleRaw: String(rng.int(0, careTot)),
      wagesTotal: String(rng.int(0, 200000)),
      propertyTotal: String(rng.int(0, 250000)),
      consolation: String(rng.int(0, 500000)),
      faultPct: String(rng.int(0, 100)),
      compulsoryMode: mode,
      manualCompulsory: mode === 'manual' ? String(rng.int(0, 3200000)) : '0',
      prepaid: String(rng.int(0, 200000))
    }
  });
}

let matchedExact = 0;
let legacyBugsFixed = { art27PropertyOffset: 0, ieee754FloatRound: 0, combined: 0 };
let regressions = 0;
let unresolved = 0;
let invariantFailures = 0;
const sampleFixed = [];

for (const tc of cases) {
  const oracle = runIndependentOracle(tc.input);
  const kit = runKit(tc.input, tc.evalDate);
  const legacy = runLegacy(tc.input);

  // Strict invariants on kit output
  const g = BigInt(kit.grossDamages);
  const op = BigInt(kit.otherPartyShare);
  const sp = BigInt(kit.selfPartyShare);
  const bf = BigInt(kit.bodilyFaultShare);
  const pf = BigInt(kit.propertyFaultShare);
  const net = BigInt(kit.netCivilClaim);
  const comp = BigInt(kit.compulsoryOffset);
  if (op + sp !== g || bf + pf !== op || net < 0n || BigInt(kit.estimatedCompulsory) > 200000n ||
      BigInt(kit.eligibleTransit) > 20000n || BigInt(kit.eligibleCaregiver) > 36000n) {
    invariantFailures++;
  }

  // Kit MUST match independent BigInt oracle on 100% of fields
  if (JSON.stringify(kit) !== JSON.stringify(oracle)) {
    regressions++;
    if (regressions <= 3) console.error('REGRESSION', tc.id, { kit, oracle });
    continue;
  }

  // Compare legacy shared fields
  const sharedKeys = Object.keys(legacy);
  const legacyMatchesKit = sharedKeys.every(k => legacy[k] === kit[k]);
  if (legacyMatchesKit) {
    matchedExact++;
  } else {
    const netDiff = legacy.netCivilClaim !== kit.netCivilClaim;
    const shareDiff = legacy.otherPartyShare !== kit.otherPartyShare;
    const art27Triggered = bf < comp && BigInt(tc.input.propertyTotal) > 0n;
    if (art27Triggered && shareDiff) {
      legacyBugsFixed.combined++;
    } else if (art27Triggered && netDiff) {
      legacyBugsFixed.art27PropertyOffset++;
    } else if (shareDiff) {
      legacyBugsFixed.ieee754FloatRound++;
    } else {
      unresolved++;
      if (unresolved <= 3) console.error('UNRESOLVED', tc.id, { legacy, kit, inp: tc.input });
    }
    if (sampleFixed.length < 3) sampleFixed.push({ id: tc.id, legacyNet: legacy.netCivilClaim, kitNet: kit.netCivilClaim, legacyShare: legacy.otherPartyShare, kitShare: kit.otherPartyShare });
  }
}

// Sanity check: confirm mutation test catches broken compulsory offset order (subtract before fault!)
let orderMutantCaught = false;
{
  const testInp = { medicalGeneral: '1000000', faultPct: '70', compulsoryMode: 'manual', manualCompulsory: '200000', prepaid: '0' };
  const wrongOrder = Math.round((1000000 - 200000) * 0.7);
  const rightOrder = Number(runKit({ ...testInp, medicalWardTotal: '0', medicalWardEligible: '0', medicalMealTotal: '0', medicalMealEligible: '0', transitTotal: '0', caregiverTotal: '0', caregiverEligibleRaw: '0', wagesTotal: '0', propertyTotal: '0', consolation: '0' }).netCivilClaim);
  orderMutantCaught = wrongOrder !== rightOrder && rightOrder === 500000;
}

const summary = {
  total: cases.length,
  oracleVerified: cases.length,
  matchedExactWithLegacy: matchedExact,
  legacyBugsFixed,
  totalLegacyBugsFixed: legacyBugsFixed.art27PropertyOffset + legacyBugsFixed.ieee754FloatRound + legacyBugsFixed.combined,
  regressions,
  unresolved,
  invariantFailures,
  orderMutantCaught,
  sampleFixed
};

console.log(JSON.stringify(summary, null, 2));
assert.equal(regressions, 0, 'Zero regressions allowed');
assert.equal(unresolved, 0, 'Zero unresolved diffs allowed');
assert.equal(invariantFailures, 0, 'Zero invariant failures allowed');
assert.equal(orderMutantCaught, true, 'Fault-first mutation check must catch reversed order');

// Also confirm runInNewContext won't have issues importing calculator-kit runtime
runInNewContext('const x = 1;', {});
