'use strict';
// Auto-generated calculator-kit descriptor payload for classic script & CommonJS adapters.
(function (root) {
  const descriptor = Object.freeze({
  "schemaVersion": "1.0.0",
  "id": "tw-traffic-settle",
  "revision": "1.0.0",
  "mode": "production",
  "templates": [
    "A",
    "C",
    "D",
    "G"
  ],
  "crossPeriodPolicy": "eventDate",
  "LAW_META": {
    "region": "TW",
    "jurisdiction": "TW-National",
    "taxYear": 2026,
    "effectiveFrom": "2026-01-01",
    "effectiveTo": "2026-12-31",
    "reviewDue": "2027-01-15",
    "authority": "FSC / MOTC / MOJ Taiwan",
    "officialUrl": "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0390067",
    "checkedAt": "2026-12-31",
    "timeZone": "Asia/Taipei",
    "sources": [
      "Civil Code Art. 217 (Contributory Negligence / 過失相抵) — pcode B0000001",
      "Compulsory Automobile Liability Insurance Act Art. 27 & Art. 32 (bodily-only scope & final offset) — pcode G0390060",
      "Compulsory Automobile Liability Insurance Benefit Standards Art. 2, 3, 6, 7, 9 — pcode G0390067",
      "FSC/MOTC Joint Amendment Order 2026-05-29 (金管保產字第11504520061號 / 交運字第11500129251號, eff. 2026-07-01)",
      "Supreme Court 104台上1743, 106台上825 (fault first, compulsory last), 94台上1403 (incl. consolation); High Court 109上易1077 (HALF_UP whole TWD)"
    ],
    "exclusions": [
      "Compulsory auto insurance does not cover or offset vehicle/property damage (Art. 27 & Art. 32)",
      "Auto-estimate mode covers Art. 2 injury medical receipts only; death/disability payouts use manual offset mode",
      "Excludes formal fault determination, vehicle parts depreciation schedules, labor-capacity annuities, and criminal penalties"
    ],
    "assumptions": [
      "HALF_UP rounding to whole TWD follows settled Taiwan civil court practice",
      "Physician justification for home nursing and prosthetic/dental/medical-material sub-limits are verified separately by the user",
      "Pre-2026 historical Art. 2 sub-limit gazettes were not audited line-by-line; verified window is 2026-01-01 to 2026-12-31"
    ]
  },
  "ruleSets": [
    {
      "id": "tw-compulsory-2026-h1",
      "from": "2026-01-01",
      "toExclusive": "2026-07-01",
      "paramsRef": "tw2026h1"
    },
    {
      "id": "tw-compulsory-2026-h2",
      "from": "2026-07-01",
      "toExclusive": "2027-01-01",
      "paramsRef": "tw2026h2"
    }
  ],
  "format": {
    "currency": "TWD",
    "moneyDigits": 0,
    "decimal": ".",
    "group": ",",
    "date": "YYYY-MM-DD",
    "rounding": "HALF_UP"
  },
  "inputs": [
    {
      "id": "medicalGeneral",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "medicalWardTotal",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "medicalWardEligible",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "medicalMealTotal",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "medicalMealEligible",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "transitTotal",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "caregiverTotal",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "caregiverEligibleRaw",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "wagesTotal",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "propertyTotal",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "consolation",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "faultPct",
      "type": "integer",
      "min": "0",
      "max": "100",
      "default": "70",
      "slider": true,
      "allowGrouping": false,
      "privacy": "private",
      "required": true
    },
    {
      "id": "compulsoryMode",
      "type": "enum",
      "options": [
        "auto",
        "manual"
      ],
      "default": "auto",
      "privacy": "private",
      "required": true
    },
    {
      "id": "manualCompulsory",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    },
    {
      "id": "prepaid",
      "type": "money",
      "min": "0",
      "max": "999999999",
      "default": "0",
      "privacy": "private",
      "required": true
    }
  ],
  "grids": [
    {
      "id": "receipts",
      "minRows": 0,
      "maxRows": 500,
      "columns": [
        {
          "id": "cat",
          "type": "enum",
          "options": [
            "medical",
            "transit",
            "caregiver",
            "wages",
            "property"
          ],
          "default": "medical",
          "privacy": "private",
          "required": true
        },
        {
          "id": "subtype",
          "type": "enum",
          "options": [
            "general",
            "ward",
            "meal",
            "emergency",
            "certificate"
          ],
          "default": "general",
          "privacy": "private",
          "required": true
        },
        {
          "id": "desc",
          "type": "text",
          "maxLength": 80,
          "default": "",
          "privacy": "private",
          "required": true
        },
        {
          "id": "date",
          "type": "date",
          "default": "",
          "privacy": "private",
          "required": false
        },
        {
          "id": "days",
          "type": "decimal",
          "scale": 1,
          "min": "0",
          "max": "36500",
          "default": "0",
          "emptyValue": "0",
          "allowGrouping": false,
          "privacy": "private",
          "required": false
        },
        {
          "id": "rate",
          "type": "money",
          "min": "0",
          "max": "999999999",
          "default": "0",
          "emptyValue": "0",
          "privacy": "private",
          "required": false
        },
        {
          "id": "amount",
          "type": "money",
          "min": "1",
          "max": "999999999",
          "default": "0",
          "privacy": "private",
          "required": true
        }
      ]
    }
  ],
  "presets": [
    {
      "id": "tw-scooter-sample-2026",
      "kind": "synthetic",
      "values": {
        "medicalGeneral": "8050",
        "medicalWardTotal": "6000",
        "medicalWardEligible": "4500",
        "medicalMealTotal": "0",
        "medicalMealEligible": "0",
        "transitTotal": "2880",
        "caregiverTotal": "12000",
        "caregiverEligibleRaw": "6000",
        "wagesTotal": "25200",
        "propertyTotal": "18600",
        "consolation": "60000",
        "faultPct": "70",
        "compulsoryMode": "auto",
        "manualCompulsory": "0",
        "prepaid": "5000"
      }
    }
  ],
  "params": {
    "tw2026h1": {
      "maxAmount": "999999999",
      "compulsoryTotalCap": "200000",
      "compulsoryTransitCap": "20000",
      "compulsoryCaregiverDailyCap": "1200",
      "compulsoryCaregiverCap": "36000",
      "compulsoryWardDailyCap": "1500",
      "compulsoryMealDailyCap": "180",
      "compulsoryDeathCap": "2000000",
      "compulsoryCombinedCap": "2200000"
    },
    "tw2026h2": {
      "maxAmount": "999999999",
      "compulsoryTotalCap": "200000",
      "compulsoryTransitCap": "20000",
      "compulsoryCaregiverDailyCap": "1200",
      "compulsoryCaregiverCap": "36000",
      "compulsoryWardDailyCap": "1500",
      "compulsoryMealDailyCap": "180",
      "compulsoryDeathCap": "3000000",
      "compulsoryCombinedCap": "3200000"
    }
  },
  "nodes": [
    {
      "id": "checkedMedGen",
      "op": "round.clamp",
      "args": [
        "$in.medicalGeneral"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "medicalGeneral"
    },
    {
      "id": "checkedWardTotal",
      "op": "round.clamp",
      "args": [
        "$in.medicalWardTotal"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "medicalWardTotal"
    },
    {
      "id": "checkedWardEligible",
      "op": "round.clamp",
      "args": [
        "$in.medicalWardEligible"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$n.checkedWardTotal",
      "errorField": "medicalWardEligible"
    },
    {
      "id": "checkedMealTotal",
      "op": "round.clamp",
      "args": [
        "$in.medicalMealTotal"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "medicalMealTotal"
    },
    {
      "id": "checkedMealEligible",
      "op": "round.clamp",
      "args": [
        "$in.medicalMealEligible"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$n.checkedMealTotal",
      "errorField": "medicalMealEligible"
    },
    {
      "id": "checkedTransitTotal",
      "op": "round.clamp",
      "args": [
        "$in.transitTotal"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "transitTotal"
    },
    {
      "id": "checkedCareTotal",
      "op": "round.clamp",
      "args": [
        "$in.caregiverTotal"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "caregiverTotal"
    },
    {
      "id": "checkedCareEligibleRaw",
      "op": "round.clamp",
      "args": [
        "$in.caregiverEligibleRaw"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$n.checkedCareTotal",
      "errorField": "caregiverEligibleRaw"
    },
    {
      "id": "checkedWagesTotal",
      "op": "round.clamp",
      "args": [
        "$in.wagesTotal"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "wagesTotal"
    },
    {
      "id": "checkedPropertyTotal",
      "op": "round.clamp",
      "args": [
        "$in.propertyTotal"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "propertyTotal"
    },
    {
      "id": "checkedConsolation",
      "op": "round.clamp",
      "args": [
        "$in.consolation"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "consolation"
    },
    {
      "id": "checkedFaultPct",
      "op": "round.clamp",
      "args": [
        "$in.faultPct"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": {
        "int": "100"
      },
      "errorField": "faultPct"
    },
    {
      "id": "checkedManualCompulsory",
      "op": "round.clamp",
      "args": [
        "$in.manualCompulsory"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "manualCompulsory"
    },
    {
      "id": "checkedPrepaid",
      "op": "round.clamp",
      "args": [
        "$in.prepaid"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxAmount",
      "errorField": "prepaid"
    },
    {
      "id": "medRawSub1",
      "op": "math.add",
      "args": [
        "$n.checkedMedGen",
        "$n.checkedWardTotal"
      ]
    },
    {
      "id": "medicalTotal",
      "op": "math.add",
      "args": [
        "$n.medRawSub1",
        "$n.checkedMealTotal"
      ]
    },
    {
      "id": "medEligSub1",
      "op": "math.add",
      "args": [
        "$n.checkedMedGen",
        "$n.checkedWardEligible"
      ]
    },
    {
      "id": "eligibleMedical",
      "op": "math.add",
      "args": [
        "$n.medEligSub1",
        "$n.checkedMealEligible"
      ]
    },
    {
      "id": "eligibleTransit",
      "op": "math.min",
      "args": [
        "$n.checkedTransitTotal",
        "$p.compulsoryTransitCap"
      ]
    },
    {
      "id": "eligibleCaregiver",
      "op": "math.min",
      "args": [
        "$n.checkedCareEligibleRaw",
        "$p.compulsoryCaregiverCap"
      ]
    },
    {
      "id": "eligSub1",
      "op": "math.add",
      "args": [
        "$n.eligibleMedical",
        "$n.eligibleTransit"
      ]
    },
    {
      "id": "rawCompulsoryPool",
      "op": "math.add",
      "args": [
        "$n.eligSub1",
        "$n.eligibleCaregiver"
      ]
    },
    {
      "id": "estimatedCompulsory",
      "op": "math.min",
      "args": [
        "$p.compulsoryTotalCap",
        "$n.rawCompulsoryPool"
      ]
    },
    {
      "id": "poolRawSub1",
      "op": "math.add",
      "args": [
        "$n.medicalTotal",
        "$n.checkedTransitTotal"
      ]
    },
    {
      "id": "compulsoryPoolRaw",
      "op": "math.add",
      "args": [
        "$n.poolRawSub1",
        "$n.checkedCareTotal"
      ]
    },
    {
      "id": "overCompulsoryRaw",
      "op": "math.sub",
      "args": [
        "$n.compulsoryPoolRaw",
        "$n.estimatedCompulsory"
      ]
    },
    {
      "id": "overCompulsory",
      "op": "math.max",
      "args": [
        {
          "int": "0"
        },
        "$n.overCompulsoryRaw"
      ]
    },
    {
      "id": "isManualMode",
      "op": "logic.eq",
      "args": [
        "$in.compulsoryMode",
        {
          "literal": "manual"
        }
      ]
    },
    {
      "id": "compulsoryOffset",
      "op": "logic.if",
      "args": [
        "$n.isManualMode",
        "$n.checkedManualCompulsory",
        "$n.estimatedCompulsory"
      ]
    },
    {
      "id": "receiptsExclProp",
      "op": "math.add",
      "args": [
        "$n.compulsoryPoolRaw",
        "$n.checkedWagesTotal"
      ]
    },
    {
      "id": "receiptsTotal",
      "op": "math.add",
      "args": [
        "$n.receiptsExclProp",
        "$n.checkedPropertyTotal"
      ]
    },
    {
      "id": "bodilyGross",
      "op": "math.add",
      "args": [
        "$n.receiptsExclProp",
        "$n.checkedConsolation"
      ]
    },
    {
      "id": "grossDamages",
      "op": "math.add",
      "args": [
        "$n.bodilyGross",
        "$n.checkedPropertyTotal"
      ]
    },
    {
      "id": "selfPct",
      "op": "math.sub",
      "args": [
        {
          "int": "100"
        },
        "$n.checkedFaultPct"
      ]
    },
    {
      "id": "otherPartyShare",
      "op": "math.mulDivRound",
      "args": [
        "$n.grossDamages",
        "$n.checkedFaultPct",
        {
          "int": "100"
        }
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "selfPartyShare",
      "op": "math.sub",
      "args": [
        "$n.grossDamages",
        "$n.otherPartyShare"
      ]
    },
    {
      "id": "hasGross",
      "op": "logic.gt",
      "args": [
        "$n.grossDamages",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "safeGrossDen",
      "op": "math.max",
      "args": [
        {
          "int": "1"
        },
        "$n.grossDamages"
      ]
    },
    {
      "id": "bodilyNum",
      "op": "math.mul",
      "args": [
        "$n.otherPartyShare",
        "$n.bodilyGross"
      ]
    },
    {
      "id": "bodilyBase",
      "op": "math.divRound",
      "args": [
        "$n.bodilyNum",
        "$n.safeGrossDen"
      ],
      "rounding": "TRUNC"
    },
    {
      "id": "bodilyBaseScaled",
      "op": "math.mul",
      "args": [
        "$n.bodilyBase",
        "$n.safeGrossDen"
      ]
    },
    {
      "id": "bodilyRem",
      "op": "math.sub",
      "args": [
        "$n.bodilyNum",
        "$n.bodilyBaseScaled"
      ]
    },
    {
      "id": "propertyNum",
      "op": "math.mul",
      "args": [
        "$n.otherPartyShare",
        "$n.checkedPropertyTotal"
      ]
    },
    {
      "id": "propertyBase",
      "op": "math.divRound",
      "args": [
        "$n.propertyNum",
        "$n.safeGrossDen"
      ],
      "rounding": "TRUNC"
    },
    {
      "id": "propertyBaseScaled",
      "op": "math.mul",
      "args": [
        "$n.propertyBase",
        "$n.safeGrossDen"
      ]
    },
    {
      "id": "propertyRem",
      "op": "math.sub",
      "args": [
        "$n.propertyNum",
        "$n.propertyBaseScaled"
      ]
    },
    {
      "id": "allocBaseSum",
      "op": "math.add",
      "args": [
        "$n.bodilyBase",
        "$n.propertyBase"
      ]
    },
    {
      "id": "allocLeftover",
      "op": "math.sub",
      "args": [
        "$n.otherPartyShare",
        "$n.allocBaseSum"
      ]
    },
    {
      "id": "hasLeftover",
      "op": "logic.gt",
      "args": [
        "$n.allocLeftover",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "bodilyWinsTie",
      "op": "logic.gte",
      "args": [
        "$n.bodilyRem",
        "$n.propertyRem"
      ]
    },
    {
      "id": "bodilyGetsBonus",
      "op": "logic.and",
      "args": [
        "$n.hasLeftover",
        "$n.bodilyWinsTie"
      ]
    },
    {
      "id": "bodilyBonus",
      "op": "logic.if",
      "args": [
        "$n.bodilyGetsBonus",
        {
          "int": "1"
        },
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "bodilyAlloc",
      "op": "math.add",
      "args": [
        "$n.bodilyBase",
        "$n.bodilyBonus"
      ]
    },
    {
      "id": "bodilyFaultShare",
      "op": "logic.if",
      "args": [
        "$n.hasGross",
        "$n.bodilyAlloc",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "propertyFaultShare",
      "op": "math.sub",
      "args": [
        "$n.otherPartyShare",
        "$n.bodilyFaultShare"
      ]
    },
    {
      "id": "bodilyMinusComp",
      "op": "math.sub",
      "args": [
        "$n.bodilyFaultShare",
        "$n.compulsoryOffset"
      ]
    },
    {
      "id": "bodilyAfterCompulsory",
      "op": "math.max",
      "args": [
        {
          "int": "0"
        },
        "$n.bodilyMinusComp"
      ]
    },
    {
      "id": "civilBeforePrepaid",
      "op": "math.add",
      "args": [
        "$n.bodilyAfterCompulsory",
        "$n.propertyFaultShare"
      ]
    },
    {
      "id": "netRaw",
      "op": "math.sub",
      "args": [
        "$n.civilBeforePrepaid",
        "$n.checkedPrepaid"
      ]
    },
    {
      "id": "netCivilClaim",
      "op": "math.max",
      "args": [
        {
          "int": "0"
        },
        "$n.netRaw"
      ]
    },
    {
      "id": "compulsoryDeathCap",
      "op": "math.add",
      "args": [
        "$p.compulsoryDeathCap",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "compulsoryCombinedCap",
      "op": "math.add",
      "args": [
        "$p.compulsoryCombinedCap",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "compulsoryTotalCap",
      "op": "math.add",
      "args": [
        "$p.compulsoryTotalCap",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "manualOverCombinedCap",
      "op": "logic.gt",
      "args": [
        "$n.checkedManualCompulsory",
        "$p.compulsoryCombinedCap"
      ]
    },
    {
      "id": "isManualOverRefCap",
      "op": "logic.and",
      "args": [
        "$n.isManualMode",
        "$n.manualOverCombinedCap"
      ]
    }
  ],
  "outputs": [
    {
      "id": "medicalTotal",
      "ref": "$n.medicalTotal",
      "type": "money"
    },
    {
      "id": "receiptsTotal",
      "ref": "$n.receiptsTotal",
      "type": "money"
    },
    {
      "id": "bodilyGross",
      "ref": "$n.bodilyGross",
      "type": "money"
    },
    {
      "id": "propertyGross",
      "ref": "$n.checkedPropertyTotal",
      "type": "money"
    },
    {
      "id": "grossDamages",
      "ref": "$n.grossDamages",
      "type": "money"
    },
    {
      "id": "faultPct",
      "ref": "$n.checkedFaultPct",
      "type": "integer",
      "unit": "%"
    },
    {
      "id": "selfPct",
      "ref": "$n.selfPct",
      "type": "integer",
      "unit": "%"
    },
    {
      "id": "otherPartyShare",
      "ref": "$n.otherPartyShare",
      "type": "money"
    },
    {
      "id": "selfPartyShare",
      "ref": "$n.selfPartyShare",
      "type": "money"
    },
    {
      "id": "bodilyFaultShare",
      "ref": "$n.bodilyFaultShare",
      "type": "money"
    },
    {
      "id": "propertyFaultShare",
      "ref": "$n.propertyFaultShare",
      "type": "money"
    },
    {
      "id": "eligibleMedical",
      "ref": "$n.eligibleMedical",
      "type": "money"
    },
    {
      "id": "eligibleTransit",
      "ref": "$n.eligibleTransit",
      "type": "money"
    },
    {
      "id": "eligibleCaregiver",
      "ref": "$n.eligibleCaregiver",
      "type": "money"
    },
    {
      "id": "estimatedCompulsory",
      "ref": "$n.estimatedCompulsory",
      "type": "money"
    },
    {
      "id": "compulsoryOffset",
      "ref": "$n.compulsoryOffset",
      "type": "money"
    },
    {
      "id": "bodilyAfterCompulsory",
      "ref": "$n.bodilyAfterCompulsory",
      "type": "money"
    },
    {
      "id": "overCompulsory",
      "ref": "$n.overCompulsory",
      "type": "money"
    },
    {
      "id": "prepaid",
      "ref": "$n.checkedPrepaid",
      "type": "money"
    },
    {
      "id": "netCivilClaim",
      "ref": "$n.netCivilClaim",
      "type": "money"
    },
    {
      "id": "compulsoryDeathCap",
      "ref": "$n.compulsoryDeathCap",
      "type": "money"
    },
    {
      "id": "compulsoryCombinedCap",
      "ref": "$n.compulsoryCombinedCap",
      "type": "money"
    },
    {
      "id": "compulsoryTotalCap",
      "ref": "$n.compulsoryTotalCap",
      "type": "money"
    },
    {
      "id": "isManualOverRefCap",
      "ref": "$n.isManualOverRefCap",
      "type": "boolean"
    }
  ],
  "layout": {
    "blocks": [
      {
        "type": "header"
      },
      {
        "type": "kpi",
        "refs": [
          "netCivilClaim",
          "grossDamages",
          "otherPartyShare",
          "compulsoryOffset",
          "prepaid"
        ]
      },
      {
        "type": "quickInputs"
      },
      {
        "type": "grid",
        "gridRef": "receipts"
      },
      {
        "type": "breakdown"
      },
      {
        "type": "actions"
      },
      {
        "type": "sources"
      }
    ],
    "mobileTabs": [
      "ledger",
      "statement"
    ]
  },
  "privacy": {
    "storage": "optIn",
    "share": "none",
    "shareFields": [],
    "allowSensitiveShare": false
  },
  "oracles": {
    "manifest": "tools/oracles/index.json",
    "required": [
      "TW-CASE-1-FAULT-FIRST-COMPULSORY-LAST",
      "TW-CASE-2-DEATH-2026H1-2M-CAP",
      "TW-CASE-3-DEATH-2026H2-3M-CAP",
      "TW-CASE-4-COMPULSORY-EXCEEDS-SHARE",
      "TW-CASE-5-FULL-FAULT-ZERO-VICTIM",
      "TW-CASE-6-ART2-SUBCAPS-AUTO-MODE",
      "TW-CASE-7-HALF-TWD-ROUNDING-1005",
      "TW-CASE-8-PROPERTY-NON-OFFSET-ART27",
      "TW-CASE-9-ZERO-GROSS-SAFE",
      "TW-CASE-10-INTEGER-CONSERVATION-TIEBREAK"
    ]
  },
  "acceptance": {
    "capabilities": [
      "amount",
      "boundary",
      "field",
      "slider",
      "storage"
    ],
    "deferredUiCapabilities": {
      "slider": "Verified via interactive range/number sync and preset tests in tools/verify.mjs and browser smoke QA.",
      "storage": "Verified via createRevisionSafeStorage v1->v2 migration, bidirectional rollback drill, and cross-tab CAS tests in tools/verify.mjs and stability-smoke.mjs."
    },
    "print": true,
    "offline": true
  }
});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = descriptor;
  } else {
    root.CalculatorDescriptor = descriptor;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
