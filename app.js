(function () {
  "use strict";

  var Calc = window.TaxCalc;
  var $ = function (id) { return document.getElementById(id); };

  var HISTORY_KEY = "taxxiaosuan.history.v1";
  var incomeMode = "month";
  var currentView = "income";

  function parseNumber(id) {
    var value = parseFloat($(id).value);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }

  function setNumber(id, value) {
    $(id).value = String(Math.round((Number(value) || 0) * 100) / 100);
  }

  function money(value) {
    return "¥" + Number(value || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function plain(value) {
    return Number(value || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function percent(value) {
    var result = (Number(value || 0) * 100).toFixed(2);
    return result.replace(/\.00$/, "") + "%";
  }

  function tableRows(rows) {
    return rows.map(function (row) {
      return '<tr' + (row[3] ? ' class="emphasis"' : "") + "><td>" + row[0] + "</td><td>" + row[1] + "</td><td>" + row[2] + "</td></tr>";
    }).join("");
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function loadHistory() {
    try {
      var parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function saveHistory(record) {
    var history = loadHistory();
    history.unshift(record);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 20)));
    } catch (error) {
      // 浏览器禁用本地存储时，仅跳过记录功能。
    }
    renderHistory();
  }

  function renderHistory() {
    var history = loadHistory();
    var list = $("historyList");
    if (!history.length) {
      list.innerHTML = '<div class="history-empty"><strong>还没有计算记录</strong><br />点击“开始估算”后会自动保存在本机。</div>';
      return;
    }
    list.innerHTML = history.map(function (item) {
      return '<article class="history-item"><div class="history-top"><strong>' + escapeHtml(item.title) + "</strong><span>" + escapeHtml(item.time) + "</span></div><p>" +
        escapeHtml(item.detail) + "</p><p>预计结果：<strong>" + escapeHtml(money(item.amount)) + "</strong></p></article>";
    }).join("");
  }

  function openDrawer() {
    $("drawerBackdrop").hidden = false;
    $("historyDrawer").classList.add("is-open");
    $("historyDrawer").setAttribute("aria-hidden", "false");
  }

  function closeDrawer() {
    $("drawerBackdrop").hidden = true;
    $("historyDrawer").classList.remove("is-open");
    $("historyDrawer").setAttribute("aria-hidden", "true");
  }

  function setView(name) {
    if (!["income", "bonus", "settlement"].includes(name)) name = "income";
    currentView = name;
    document.querySelectorAll("[data-view-panel]").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-view-panel") !== name;
    });
    document.querySelectorAll(".nav-link").forEach(function (button) {
      button.classList.toggle("is-active", button.getAttribute("data-view") === name);
    });
    var titles = { income: "税小算 · 个人所得税估算", bonus: "税小算 · 年终奖估算", settlement: "税小算 · 年度汇算估算" };
    document.title = titles[name];
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setMode(mode, convertValues) {
    var changingMode = mode !== incomeMode;
    incomeMode = mode;
    document.querySelectorAll("[data-mode]").forEach(function (button) {
      var active = button.getAttribute("data-mode") === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });

    var isMonth = mode === "month";
    $("monthlyFields").hidden = !isMonth;
    $("yearFields").hidden = isMonth;
    $("socialLabel").textContent = isMonth ? "五险一金" : "五险一金（年度合计）";
    $("specialLabel").textContent = isMonth ? "专项附加扣除" : "专项附加扣除（年度合计）";
    $("otherLabel").textContent = isMonth ? "其他扣除" : "其他扣除（年度合计）";
    $("periodHint").textContent = isMonth ? "按月输入" : "按年度输入";
    $("chartHint").textContent = isMonth ? "假设全年收入与扣除稳定" : "年度扣除按 12 个月平均分摊";

    if (convertValues && changingMode) {
      var monthlyGross = parseNumber("grossMonthly");
      var annualGross = parseNumber("grossAnnual");
      var social = parseNumber("socialInput");
      var special = parseNumber("specialInput");
      var other = parseNumber("otherInput");
      var factor = isMonth ? 1 / 12 : 12;
      setNumber("grossMonthly", isMonth ? annualGross / 12 : monthlyGross);
      setNumber("grossAnnual", isMonth ? annualGross : monthlyGross * 12);
      setNumber("socialInput", social * factor);
      setNumber("specialInput", special * factor);
      setNumber("otherInput", other * factor);
    }
    updateDetailPreview();
  }

  function renderDistribution(summary) {
    var gross = Math.max(0, summary.gross || 0);
    var net = Math.max(0, summary.net || 0);
    var social = Math.max(0, summary.social || 0);
    var tax = Math.max(0, summary.tax || 0);
    var netPct = gross > 0 ? (net / gross) * 100 : 0;
    var socialPct = gross > 0 ? (social / gross) * 100 : 0;
    var taxPct = gross > 0 ? (tax / gross) * 100 : 0;

    $("barNet").style.width = netPct + "%";
    $("barSocial").style.width = socialPct + "%";
    $("barTax").style.width = taxPct + "%";
    $("distributionBar").setAttribute("aria-label", "到手收入 " + percent(netPct / 100) + "，五险一金 " + percent(socialPct / 100) + "，个人所得税 " + percent(taxPct / 100));
    $("distributionLegend").innerHTML =
      '<span><i style="background:#0b6b4f"></i>到手收入 ' + money(net) + "（" + percent(netPct / 100) + "）</span>" +
      '<span><i style="background:#8ed9bb"></i>五险一金 ' + money(social) + "（" + percent(socialPct / 100) + "）</span>" +
      '<span><i style="background:#c9e7db"></i>个人所得税 ' + money(tax) + "（" + percent(taxPct / 100) + "）</span>";
  }

  function axisAmount(value) {
    if (value >= 10000) return (value / 10000).toFixed(value % 10000 === 0 ? 0 : 1) + "万";
    return String(Math.round(value));
  }

  function renderChart(plan) {
    var width = 720;
    var height = 260;
    var left = 52;
    var right = 58;
    var top = 18;
    var bottom = 212;
    var plotWidth = width - left - right;
    var plotHeight = bottom - top;
    var groupWidth = plotWidth / 12;
    var maxGross = Math.max.apply(null, plan.map(function (item) { return item.gross; }));
    var amountMax = Math.max(5000, Math.ceil(maxGross / 5000) * 5000);
    var maxRate = Math.max.apply(null, plan.map(function (item) { return item.effectiveRate; }));
    var rateMax = Math.max(0.1, Math.ceil(maxRate * 10) / 10);

    var svg = "";
    for (var step = 0; step <= 4; step += 1) {
      var y = bottom - (plotHeight * step) / 4;
      var amountLabel = axisAmount((amountMax * step) / 4);
      var rateLabel = ((rateMax * step) / 4 * 100).toFixed(rateMax >= 0.2 ? 0 : 0) + "%";
      svg += '<line x1="' + left + '" y1="' + y + '" x2="' + (width - right) + '" y2="' + y + '" stroke="#e8efec" stroke-width="1" />';
      svg += '<text x="' + (left - 8) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#84938e">' + amountLabel + "</text>";
      svg += '<text x="' + (width - right + 8) + '" y="' + (y + 4) + '" font-size="11" fill="#84938e">' + rateLabel + "</text>";
    }

    var linePoints = [];
    plan.forEach(function (item, index) {
      var center = left + groupWidth * (index + 0.5);
      var barWidth = Math.min(15, groupWidth * 0.28);
      var grossHeight = (item.gross / amountMax) * plotHeight;
      var netHeight = (item.net / amountMax) * plotHeight;
      var grossY = bottom - grossHeight;
      var netY = bottom - netHeight;
      var rateY = bottom - (item.effectiveRate / rateMax) * plotHeight;

      if (item.selected) {
        svg += '<rect x="' + (left + groupWidth * index + 2) + '" y="' + top + '" width="' + (groupWidth - 4) + '" height="' + plotHeight + '" rx="5" fill="#f2faf6" />';
      }
      svg += '<rect x="' + (center - barWidth - 2) + '" y="' + grossY + '" width="' + barWidth + '" height="' + grossHeight + '" rx="3" fill="#0b6b4f"><title>' + (index + 1) + "月税前收入 " + money(item.gross) + "</title></rect>";
      svg += '<rect x="' + (center + 2) + '" y="' + netY + '" width="' + barWidth + '" height="' + netHeight + '" rx="3" fill="#9bdcbe"><title>' + (index + 1) + "月到手收入 " + money(item.net) + "</title></rect>";
      svg += '<text x="' + center + '" y="' + (bottom + 18) + '" text-anchor="middle" font-size="11" fill="' + (item.selected ? "#0b6b4f" : "#84938e") + '" font-weight="' + (item.selected ? "700" : "400") + '">' + (index + 1) + "月</text>";
      linePoints.push([center, rateY, item.effectiveRate, index + 1]);
    });

    var path = linePoints.map(function (point, index) {
      return (index === 0 ? "M" : "L") + point[0].toFixed(1) + " " + point[1].toFixed(1);
    }).join(" ");
    svg += '<path d="' + path + '" fill="none" stroke="#128462" stroke-width="2.2" stroke-linejoin="round" />';
    linePoints.forEach(function (point) {
      svg += '<circle cx="' + point[0].toFixed(1) + '" cy="' + point[1].toFixed(1) + '" r="3.2" fill="#fff" stroke="#128462" stroke-width="2"><title>' + point[3] + "月税负率 " + percent(point[2]) + "</title></circle>";
    });
    svg += '<line x1="' + left + '" y1="' + bottom + '" x2="' + (width - right) + '" y2="' + bottom + '" stroke="#cfdcd7" stroke-width="1" />';
    $("trendChart").innerHTML = svg;
  }

  function renderIncomeTable(summary, month) {
    var rows;
    if (incomeMode === "month") {
      rows = [
        ["税前收入", money(summary.gross), "当月工资薪金收入"],
        ["累计减除费用", money(summary.basic), "¥5,000 × " + month + " 个月"],
        ["专项扣除（累计）", money(summary.cumulativeSocial), "个人承担的五险一金累计"],
        ["专项附加扣除（累计）", money(summary.special), "按当前填报金额累计"],
        ["其他扣除（累计）", money(summary.other), "依法确定的其他扣除累计"],
        ["累计应纳税所得额", money(summary.cumulativeTaxable), "累计收入 − 累计减除费用 − 各项累计扣除"],
        ["适用税率 / 速算扣除数", percent(summary.rate) + " / " + money(summary.quick), "累计应纳税所得额对应的预扣率"],
        ["本月预扣个税", money(summary.tax), "累计应纳税额 " + money(summary.cumulativeTax) + " − 上月累计应纳税额", true],
        ["累计预扣个税", money(summary.cumulativeTax), "截至 " + month + " 月的累计预扣税额"]
      ];
    } else {
      rows = [
        ["年度税前收入", money(summary.gross), "全年工资薪金收入合计"],
        ["基本减除费用", money(summary.basic), "¥5,000 × 12 个月"],
        ["专项扣除", money(summary.social), "全年个人承担的五险一金"],
        ["专项附加扣除", money(summary.special), "全年专项附加扣除合计"],
        ["其他扣除", money(summary.other), "依法确定的其他扣除合计"],
        ["应纳税所得额", money(summary.taxable), "年度收入 − 60,000 元 − 各项扣除"],
        ["适用税率 / 速算扣除数", percent(summary.rate) + " / " + money(summary.quick), "综合所得年度税率表"],
        ["全年应纳税额", money(summary.tax), "应纳税所得额 × 税率 − 速算扣除数", true],
        ["全年到手收入", money(summary.net), "税前收入 − 五险一金 − 个人所得税"]
      ];
    }
    $("detailTableBody").innerHTML = tableRows(rows);
    $("tableBadge").textContent = incomeMode === "month" ? month + "月" : "2026年度";
  }

  function renderIncome(shouldSave) {
    var month = Math.min(12, Math.max(1, parseInt($("salaryMonth").value, 10) || 12));
    var plan;
    var summary;

    if (incomeMode === "month") {
      plan = Calc.calculateMonthlyPlan({
        gross: parseNumber("grossMonthly"),
        social: parseNumber("socialInput"),
        special: parseNumber("specialInput"),
        other: parseNumber("otherInput"),
        selectedMonth: month
      });
      var current = plan[month - 1];
      summary = {
        gross: current.gross,
        social: current.social,
        tax: current.tax,
        net: current.net,
        basic: current.basic,
        cumulativeSocial: current.cumulativeSocial,
        monthlySpecial: current.special,
        monthlyOther: current.other,
        special: current.cumulativeSpecial,
        other: current.cumulativeOther,
        cumulativeTaxable: current.cumulativeTaxable,
        cumulativeTax: current.cumulativeTax,
        rate: current.rate,
        quick: current.quick,
        taxable: current.cumulativeTaxable,
        title: month + "月预计到手收入"
      };
      $("heroLabel").textContent = month + "月预计到手收入";
      $("taxStatLabel").textContent = month + "月预估个税";
      $("socialStatLabel").textContent = month + "月五险一金";
      $("grossStatLabel").textContent = month + "月税前收入";
    } else {
      var annual = Calc.calculateAnnual({
        gross: parseNumber("grossAnnual"),
        social: parseNumber("socialInput"),
        special: parseNumber("specialInput"),
        other: parseNumber("otherInput")
      });
      plan = Calc.calculateMonthlyPlan({
        gross: annual.gross / 12,
        social: annual.social / 12,
        special: annual.special / 12,
        other: annual.other / 12,
        selectedMonth: 12
      });
      summary = {
        gross: annual.gross,
        social: annual.social,
        tax: annual.tax,
        net: annual.net,
        basic: annual.basic,
        cumulativeSocial: annual.social,
        monthlySpecial: annual.special,
        monthlyOther: annual.other,
        special: annual.special,
        other: annual.other,
        cumulativeTaxable: annual.taxable,
        cumulativeTax: annual.tax,
        rate: annual.rate,
        quick: annual.quick,
        taxable: annual.taxable,
        title: "全年预计到手收入"
      };
      $("heroLabel").textContent = "全年预计到手收入";
      $("taxStatLabel").textContent = "全年预估个税";
      $("socialStatLabel").textContent = "全年五险一金";
      $("grossStatLabel").textContent = "年度税前收入";
    }

    $("heroAmount").textContent = money(summary.net);
    $("heroSub").textContent = incomeMode === "month" ? "已扣除五险一金及本月预扣个税" : "已扣除五险一金及全年应纳税额";
    $("taxStat").textContent = money(summary.tax);
    $("socialStat").textContent = money(summary.social);
    $("grossStat").textContent = money(summary.gross);

    renderDistribution(summary);
    renderChart(plan);
    renderIncomeTable(summary, month);

    if (shouldSave) {
      saveHistory({
        title: summary.title,
        detail: "税前 " + money(summary.gross) + " · 扣除 " + money(summary.social + summary.monthlySpecial + summary.monthlyOther) + " · 个税 " + money(summary.tax),
        amount: summary.net,
        time: new Date().toLocaleString("zh-CN", { hour12: false })
      });
    }
  }

  function updateDetailPreview() {
    var detail = Calc.calculateDetailedDeduction({
      childCount: $("childCount").value,
      childShare: $("childShare").value,
      infantCount: $("infantCount").value,
      infantShare: $("infantShare").value,
      educationType: $("educationType").value,
      housingType: $("housingType").value,
      elderlyType: $("elderlyType").value,
      elderlyAmount: $("elderlyAmount").value,
      medicalAnnual: $("medicalAnnual").value
    });
    $("detailMonthly").textContent = money(detail.monthly);
    $("detailAnnual").textContent = money(detail.annual);
    return detail;
  }

  function renderBonus(shouldSave) {
    var result = Calc.calculateBonus({
      salary: parseNumber("bonusSalary"),
      bonus: parseNumber("bonusAmount"),
      social: parseNumber("bonusSocial"),
      special: parseNumber("bonusSpecial"),
      other: parseNumber("bonusOther")
    });

    $("bonusAmountStat").textContent = money(result.bonus);
    $("bonusMonthlyStat").textContent = money(result.monthlyBonusBase);
    $("bonusBestStat").textContent = money(result.difference);
    $("bonusSeparateTax").textContent = money(result.separateTax);
    $("bonusSeparateSalaryTax").textContent = money(result.salaryTax);
    $("bonusSeparateBonusTax").textContent = money(result.bonusTax);
    $("bonusSeparateRate").textContent = percent(result.bonusRate);
    $("bonusSeparateNet").textContent = money(result.separateNet);
    $("bonusCombinedTax").textContent = money(result.combinedTax);
    $("bonusCombinedTaxable").textContent = money(result.combinedTaxable);
    $("bonusCombinedRate").textContent = percent(result.combinedRate);
    $("bonusCombinedNet").textContent = money(result.combinedNet);

    var separateCard = document.querySelector(".compare-card:not(#bonusCombinedCard)");
    var isSeparate = result.recommendation === "separate";
    var isCombined = result.recommendation === "combined";
    separateCard.classList.toggle("is-recommended", isSeparate);
    $("bonusCombinedCard").classList.toggle("is-recommended", isCombined);

    if (result.recommendation === "same") {
      $("bonusRecommendation").textContent = "两种计税方式税额相同";
      $("bonusSavings").textContent = "可按单位申报方式选择，全年总税额差异为 ¥0.00。";
    } else if (isSeparate) {
      $("bonusRecommendation").textContent = "建议选择：单独计税";
      $("bonusSavings").textContent = "与并入综合所得相比，预计少缴税 " + money(result.difference) + "，全年多到手 " + money(result.difference) + "。";
    } else {
      $("bonusRecommendation").textContent = "建议选择：并入综合所得";
      $("bonusSavings").textContent = "与单独计税相比，预计少缴税 " + money(result.difference) + "，全年多到手 " + money(result.difference) + "。";
    }

    if (shouldSave) {
      saveHistory({
        title: "年终奖计税比较",
        detail: "奖金 " + money(result.bonus) + " · 单独计税 " + money(result.separateTax) + " · 并入综合所得 " + money(result.combinedTax),
        amount: isSeparate ? result.separateNet : result.combinedNet,
        time: new Date().toLocaleString("zh-CN", { hour12: false })
      });
    }
    return result;
  }

  function renderSettlement(shouldSave) {
    var result = Calc.calculateSettlement({
      income: parseNumber("settleIncome"),
      social: parseNumber("settleSocial"),
      special: parseNumber("settleSpecial"),
      other: parseNumber("settleOther"),
      paid: parseNumber("settlePaid")
    });

    var amount = $("settleResultAmount");
    amount.classList.toggle("is-pay", result.type === "pay");
    if (result.type === "refund") {
      $("settleResultLabel").textContent = "预计可申请退税";
      amount.textContent = money(result.difference);
      $("settleResultTip").textContent = "全年已预缴税额高于年度应纳税额。";
    } else if (result.type === "pay") {
      $("settleResultLabel").textContent = "预计需要补税";
      amount.textContent = money(result.difference);
      $("settleResultTip").textContent = "年度应纳税额高于全年已预缴税额。";
    } else {
      $("settleResultLabel").textContent = "预计无需补税或退税";
      amount.textContent = "¥0.00";
      $("settleResultTip").textContent = "全年已预缴税额与年度应纳税额基本一致。";
    }
    $("settleRateBadge").textContent = "适用税率 " + percent(result.rate);
    $("settleTableBody").innerHTML = tableRows([
      ["综合所得收入", money(result.income), "年度收入合计"],
      ["基本减除费用", money(result.basic), "¥5,000 × 12 个月"],
      ["专项扣除", money(result.social), "全年个人承担的五险一金"],
      ["专项附加扣除", money(result.special), "全年专项附加扣除合计"],
      ["其他扣除", money(result.other), "依法确定的其他扣除合计"],
      ["应纳税所得额", money(result.taxable), "收入 − 60,000 元 − 各项扣除"],
      ["适用税率 / 速算扣除数", percent(result.rate) + " / " + money(result.quick), "综合所得年度税率表"],
      ["全年应纳税额", money(result.annualTax), "应纳税所得额 × 税率 − 速算扣除数", true],
      ["全年已预缴税额", money(result.paid), "以个人所得税 App 或单位记录为准"],
      ["汇算差额", money(result.difference), result.type === "pay" ? "应补税额" : result.type === "refund" ? "应退税额" : "无需补退"]
    ]);

    if (shouldSave) {
      saveHistory({
        title: "年度汇算估算",
        detail: "年度应纳税额 " + money(result.annualTax) + " · 已预缴 " + money(result.paid),
        amount: result.difference,
        time: new Date().toLocaleString("zh-CN", { hour12: false })
      });
    }
    return result;
  }

  function resetIncome() {
    incomeMode = "month";
    document.querySelectorAll("[data-mode]").forEach(function (button) {
      var active = button.getAttribute("data-mode") === "month";
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    $("monthlyFields").hidden = false;
    $("yearFields").hidden = true;
    setNumber("grossMonthly", 20000);
    $("salaryMonth").value = "12";
    setNumber("grossAnnual", 240000);
    setNumber("socialInput", 2500);
    setNumber("specialInput", 1500);
    setNumber("otherInput", 0);
    $("socialLabel").textContent = "五险一金";
    $("specialLabel").textContent = "专项附加扣除";
    $("otherLabel").textContent = "其他扣除";
    $("periodHint").textContent = "按月输入";
    $("chartHint").textContent = "假设全年收入与扣除稳定";
    updateDetailPreview();
    renderIncome(false);
  }

  function bindEvents() {
    document.querySelectorAll("[data-view]").forEach(function (button) {
      button.addEventListener("click", function () { setView(button.getAttribute("data-view")); });
    });

    document.querySelectorAll("[data-mode]").forEach(function (button) {
      button.addEventListener("click", function () {
        setMode(button.getAttribute("data-mode"), true);
        renderIncome(false);
      });
    });

    $("incomeForm").addEventListener("submit", function (event) {
      event.preventDefault();
      renderIncome(true);
    });
    $("bonusForm").addEventListener("submit", function (event) {
      event.preventDefault();
      renderBonus(true);
    });
    $("settlementForm").addEventListener("submit", function (event) {
      event.preventDefault();
      renderSettlement(true);
    });

    $("resetBtn").addEventListener("click", resetIncome);
    $("exampleBtn").addEventListener("click", function () {
      setMode("month", false);
      $("salaryMonth").value = "12";
      setNumber("grossMonthly", 20000);
      setNumber("socialInput", 2500);
      setNumber("specialInput", 1500);
      setNumber("otherInput", 0);
      renderIncome(false);
    });

    $("bonusReset").addEventListener("click", function () {
      setNumber("bonusSalary", 240000);
      setNumber("bonusAmount", 30000);
      setNumber("bonusSocial", 30000);
      setNumber("bonusSpecial", 18000);
      setNumber("bonusOther", 0);
      renderBonus(false);
    });
    $("settleReset").addEventListener("click", function () {
      setNumber("settleIncome", 240000);
      setNumber("settleSocial", 30000);
      setNumber("settleSpecial", 18000);
      setNumber("settleOther", 0);
      setNumber("settlePaid", 12000);
      renderSettlement(false);
    });

    $("detailToggle").addEventListener("click", function () {
      var panel = $("detailPanel");
      panel.hidden = !panel.hidden;
      $("detailToggle").setAttribute("aria-expanded", String(!panel.hidden));
    });
    $("detailPanel").addEventListener("input", updateDetailPreview);
    $("detailPanel").addEventListener("change", updateDetailPreview);
    $("applyDetail").addEventListener("click", function () {
      var detail = updateDetailPreview();
      setNumber("specialInput", incomeMode === "month" ? detail.monthly : detail.annual);
      renderIncome(false);
      $("detailToggle").setAttribute("aria-expanded", "false");
      $("detailPanel").hidden = true;
    });

    $("historyBtn").addEventListener("click", openDrawer);
    $("closeDrawer").addEventListener("click", closeDrawer);
    $("drawerBackdrop").addEventListener("click", closeDrawer);
    $("clearHistory").addEventListener("click", function () {
      try { localStorage.removeItem(HISTORY_KEY); } catch (error) { /* 忽略 */ }
      renderHistory();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeDrawer();
    });
    window.addEventListener("hashchange", function () {
      setView(location.hash.replace("#", ""));
    });
  }

  bindEvents();
  renderHistory();
  setMode("month", false);
  renderIncome(false);
  renderBonus(false);
  renderSettlement(false);
  setView(location.hash.replace("#", ""));
})();
