(function (global) {
  "use strict";

  // 综合所得年度税率表 / 工资薪金累计预扣率表一
  var ANNUAL_BRACKETS = [
    { limit: 36000, rate: 0.03, quick: 0 },
    { limit: 144000, rate: 0.10, quick: 2520 },
    { limit: 300000, rate: 0.20, quick: 16920 },
    { limit: 420000, rate: 0.25, quick: 31920 },
    { limit: 660000, rate: 0.30, quick: 52920 },
    { limit: 960000, rate: 0.35, quick: 85920 },
    { limit: Infinity, rate: 0.45, quick: 181920 }
  ];

  // 按月换算后的综合所得税率表（全年一次性奖金单独计税）
  var MONTHLY_BRACKETS = [
    { limit: 3000, rate: 0.03, quick: 0 },
    { limit: 12000, rate: 0.10, quick: 210 },
    { limit: 25000, rate: 0.20, quick: 1410 },
    { limit: 35000, rate: 0.25, quick: 2660 },
    { limit: 55000, rate: 0.30, quick: 4410 },
    { limit: 80000, rate: 0.35, quick: 7160 },
    { limit: Infinity, rate: 0.45, quick: 15160 }
  ];

  function round2(value) {
    if (!Number.isFinite(value)) return 0;
    var result = Math.round((value + Number.EPSILON) * 100) / 100;
    return Object.is(result, -0) ? 0 : result;
  }

  function bracketFor(amount, brackets) {
    var safeAmount = Math.max(0, Number(amount) || 0);
    for (var i = 0; i < brackets.length; i += 1) {
      if (safeAmount <= brackets[i].limit) return brackets[i];
    }
    return brackets[brackets.length - 1];
  }

  function taxByBrackets(taxable, brackets) {
    var amount = Math.max(0, Number(taxable) || 0);
    var bracket = bracketFor(amount, brackets);
    return {
      taxable: round2(amount),
      rate: bracket.rate,
      quick: bracket.quick,
      tax: round2(Math.max(0, amount * bracket.rate - bracket.quick))
    };
  }

  function calculateMonthlyPlan(inputs) {
    var gross = Math.max(0, Number(inputs.gross) || 0);
    var social = Math.max(0, Number(inputs.social) || 0);
    var special = Math.max(0, Number(inputs.special) || 0);
    var other = Math.max(0, Number(inputs.other) || 0);
    var selectedMonth = Math.min(12, Math.max(1, Number(inputs.selectedMonth) || 1));

    var cumulativeIncome = 0;
    var cumulativeSocial = 0;
    var cumulativeSpecial = 0;
    var cumulativeOther = 0;
    var previousCumulativeTax = 0;
    var plan = [];

    for (var month = 1; month <= 12; month += 1) {
      cumulativeIncome = round2(cumulativeIncome + gross);
      cumulativeSocial = round2(cumulativeSocial + social);
      cumulativeSpecial = round2(cumulativeSpecial + special);
      cumulativeOther = round2(cumulativeOther + other);
      var basic = round2(5000 * month);
      var cumulativeTaxable = Math.max(
        0,
        round2(cumulativeIncome - basic - cumulativeSocial - cumulativeSpecial - cumulativeOther)
      );
      var result = taxByBrackets(cumulativeTaxable, ANNUAL_BRACKETS);
      var tax = round2(Math.max(0, result.tax - previousCumulativeTax));
      previousCumulativeTax = result.tax;

      plan.push({
        month: month,
        gross: round2(gross),
        social: round2(social),
        special: round2(special),
        other: round2(other),
        basic: basic,
        cumulativeIncome: cumulativeIncome,
        cumulativeSocial: cumulativeSocial,
        cumulativeSpecial: cumulativeSpecial,
        cumulativeOther: cumulativeOther,
        cumulativeTaxable: result.taxable,
        cumulativeTax: result.tax,
        rate: result.rate,
        quick: result.quick,
        tax: tax,
        net: round2(gross - social - tax),
        effectiveRate: gross > 0 ? tax / gross : 0,
        selected: month === selectedMonth
      });
    }

    return plan;
  }

  function calculateAnnual(inputs) {
    var gross = Math.max(0, Number(inputs.gross) || 0);
    var social = Math.max(0, Number(inputs.social) || 0);
    var special = Math.max(0, Number(inputs.special) || 0);
    var other = Math.max(0, Number(inputs.other) || 0);
    var result = taxByBrackets(gross - 60000 - social - special - other, ANNUAL_BRACKETS);

    return {
      gross: round2(gross),
      social: round2(social),
      special: round2(special),
      other: round2(other),
      basic: 60000,
      taxable: result.taxable,
      rate: result.rate,
      quick: result.quick,
      tax: result.tax,
      net: round2(gross - social - result.tax),
      effectiveRate: gross > 0 ? result.tax / gross : 0
    };
  }

  function calculateBonus(inputs) {
    var salary = Math.max(0, Number(inputs.salary) || 0);
    var bonus = Math.max(0, Number(inputs.bonus) || 0);
    var social = Math.max(0, Number(inputs.social) || 0);
    var special = Math.max(0, Number(inputs.special) || 0);
    var other = Math.max(0, Number(inputs.other) || 0);

    var salaryTaxable = Math.max(0, round2(salary - 60000 - social - special - other));
    var salaryResult = taxByBrackets(salaryTaxable, ANNUAL_BRACKETS);
    var bonusBracket = bracketFor(bonus / 12, MONTHLY_BRACKETS);
    var bonusTax = round2(Math.max(0, bonus * bonusBracket.rate - bonusBracket.quick));
    var separateTotal = round2(salaryResult.tax + bonusTax);

    var combinedResult = taxByBrackets(salary + bonus - 60000 - social - special - other, ANNUAL_BRACKETS);
    var totalIncome = round2(salary + bonus);
    var separateNet = round2(totalIncome - social - separateTotal);
    var combinedNet = round2(totalIncome - social - combinedResult.tax);
    var difference = round2(Math.abs(separateTotal - combinedResult.tax));

    var recommendation;
    if (difference < 0.01) recommendation = "same";
    else if (separateTotal < combinedResult.tax) recommendation = "separate";
    else recommendation = "combined";

    return {
      salary: round2(salary),
      bonus: round2(bonus),
      social: round2(social),
      special: round2(special),
      other: round2(other),
      monthlyBonusBase: round2(bonus / 12),
      salaryTaxable: salaryResult.taxable,
      salaryTax: salaryResult.tax,
      bonusRate: bonusBracket.rate,
      bonusQuick: bonusBracket.quick,
      bonusTax: bonusTax,
      separateTax: separateTotal,
      separateNet: separateNet,
      combinedTaxable: combinedResult.taxable,
      combinedRate: combinedResult.rate,
      combinedQuick: combinedResult.quick,
      combinedTax: combinedResult.tax,
      combinedNet: combinedNet,
      difference: difference,
      recommendation: recommendation
    };
  }

  function calculateSettlement(inputs) {
    var income = Math.max(0, Number(inputs.income) || 0);
    var social = Math.max(0, Number(inputs.social) || 0);
    var special = Math.max(0, Number(inputs.special) || 0);
    var other = Math.max(0, Number(inputs.other) || 0);
    var paid = Math.max(0, Number(inputs.paid) || 0);
    var result = taxByBrackets(income - 60000 - social - special - other, ANNUAL_BRACKETS);
    var difference = round2(result.tax - paid);

    return {
      income: round2(income),
      basic: 60000,
      social: round2(social),
      special: round2(special),
      other: round2(other),
      taxable: result.taxable,
      rate: result.rate,
      quick: result.quick,
      annualTax: result.tax,
      paid: round2(paid),
      difference: Math.abs(difference),
      type: difference > 0.005 ? "pay" : difference < -0.005 ? "refund" : "even"
    };
  }

  function calculateDetailedDeduction(inputs) {
    var childCount = Math.max(0, Number(inputs.childCount) || 0);
    var infantCount = Math.max(0, Number(inputs.infantCount) || 0);
    var childShare = Number(inputs.childShare) === 1 ? 1 : 0.5;
    var infantShare = Number(inputs.infantShare) === 1 ? 1 : 0.5;
    var educationType = inputs.educationType || "none";
    var housingType = inputs.housingType || "none";
    var elderlyType = inputs.elderlyType || "none";
    var elderlyAmount = Math.min(1500, Math.max(0, Number(inputs.elderlyAmount) || 0));
    var medical = Math.max(0, Number(inputs.medicalAnnual) || 0);

    var housingMonthly = 0;
    if (housingType === "loan") housingMonthly = 1000;
    if (housingType === "rent1500") housingMonthly = 1500;
    if (housingType === "rent1100") housingMonthly = 1100;
    if (housingType === "rent800") housingMonthly = 800;

    var childMonthly = round2(childCount * 2000 * childShare);
    var infantMonthly = round2(infantCount * 2000 * infantShare);
    var educationMonthly = educationType === "academic" ? 400 : 0;
    var educationAnnual = educationType === "certificate" ? 3600 : 0;
    var elderlyMonthly = elderlyType === "only" ? 3000 : elderlyType === "shared" ? elderlyAmount : 0;
    var medicalAnnual = round2(Math.min(80000, Math.max(0, medical - 15000)));

    var monthly = round2(childMonthly + infantMonthly + educationMonthly + housingMonthly + elderlyMonthly);
    var annual = round2(monthly * 12 + educationAnnual + medicalAnnual);

    return {
      childMonthly: childMonthly,
      infantMonthly: infantMonthly,
      educationMonthly: educationMonthly,
      educationAnnual: educationAnnual,
      housingMonthly: housingMonthly,
      elderlyMonthly: elderlyMonthly,
      medicalAnnual: medicalAnnual,
      monthly: monthly,
      annual: annual
    };
  }

  var api = {
    ANNUAL_BRACKETS: ANNUAL_BRACKETS,
    MONTHLY_BRACKETS: MONTHLY_BRACKETS,
    round2: round2,
    taxByBrackets: taxByBrackets,
    calculateMonthlyPlan: calculateMonthlyPlan,
    calculateAnnual: calculateAnnual,
    calculateBonus: calculateBonus,
    calculateSettlement: calculateSettlement,
    calculateDetailedDeduction: calculateDetailedDeduction
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.TaxCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
