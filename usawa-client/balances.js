const UsawaBalances = (() => {
  let dateFilter = { mode: null, from: null, to: null };

  function toTimestamp(dateStr) {
    if (!dateStr) return 0;
    if (dateStr.includes("T")) return new Date(dateStr).getTime();
    return new Date(dateStr + "T23:59:59.999").getTime();
  }

  function isWithinDateRange(account) {
    if (dateFilter.mode !== "date") return true;
    if (!account.date) return true;
    const accountTime = toTimestamp(account.date);
    const fromTime = dateFilter.from ? new Date(dateFilter.from + "T00:00:00").getTime() : -Infinity;
    const toTime = dateFilter.to ? new Date(dateFilter.to + "T23:59:59.999").getTime() : Infinity;
    return accountTime >= fromTime && accountTime <= toTime;
  }

  function buildAccountTree(accounts) {
    const tree = {};
    const filteredAccounts = accounts.filter(isWithinDateRange);
    for (const a of filteredAccounts) {
      const unit = a.unit || 'BTC';
      if (!tree[unit]) tree[unit] = {};
      if (!tree[unit][a.type]) tree[unit][a.type] = {};
      tree[unit][a.type][a.name] = (tree[unit][a.type][a.name] || 0) + a.amount;
    }
    return tree;
  }

  let filterDiv = null;

  function createDateFilter() {
    if (filterDiv) return filterDiv;

    filterDiv = document.createElement("div");
    filterDiv.className = "balance-date-filter";
    filterDiv.style.cssText = "margin: 1rem 0; padding: 0.5rem; background: #f5f5f5; border-radius: 4px;";

    const label = document.createElement("span");
    label.textContent = "Date Range: ";
    label.style.marginRight = "0.5rem";

    const dateFrom = document.createElement("input");
    dateFrom.type = "date";
    dateFrom.className = "tx-filter-date";
    dateFrom.style.marginRight = "0.5rem";
    if (dateFilter.from) dateFrom.value = dateFilter.from;

    const dateTo = document.createElement("input");
    dateTo.type = "date";
    dateTo.className = "tx-filter-date";
    dateTo.style.marginRight = "0.5rem";
    if (dateFilter.to) dateTo.value = dateFilter.to;

    const applyBtn = document.createElement("button");
    applyBtn.textContent = "Apply";
    applyBtn.style.marginRight = "0.5rem";

    const clearBtn = document.createElement("button");
    clearBtn.textContent = "Clear";

    const applyDateFilter = () => {
      dateFilter = (dateFrom.value || dateTo.value) 
        ? { mode: "date", from: dateFrom.value, to: dateTo.value }
        : { mode: null, from: null, to: null };
      const activeTab = document.querySelector("#tabBar .tab.active");
      if (activeTab && UsawaApp.cache.agg) UsawaApp.renderTab(activeTab.dataset.tab);
    };

    const clearDateFilter = () => {
      dateFrom.value = dateTo.value = "";
      dateFilter = { mode: null, from: null, to: null };
      const activeTab = document.querySelector("#tabBar .tab.active");
      if (activeTab && UsawaApp.cache.agg) UsawaApp.renderTab(activeTab.dataset.tab);
    };

    applyBtn.addEventListener("click", applyDateFilter);
    clearBtn.addEventListener("click", clearDateFilter);
    dateFrom.addEventListener("keydown", (e) => e.key === "Enter" && applyDateFilter());
    dateTo.addEventListener("keydown", (e) => e.key === "Enter" && applyDateFilter());
    let debounceTimer;
    const debouncedApply = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(applyDateFilter, 500);
    };

    dateFrom.addEventListener("input", debouncedApply);
    dateTo.addEventListener("input", debouncedApply);
    dateFrom.addEventListener("blur", applyDateFilter);
    dateTo.addEventListener("blur", applyDateFilter);

    filterDiv.appendChild(label);
    filterDiv.appendChild(dateFrom);
    filterDiv.appendChild(dateTo);
    filterDiv.appendChild(applyBtn);
    filterDiv.appendChild(clearBtn);

    return filterDiv;
  }

  function renderTree(types, title) {
    const cache = UsawaApp.cache;
    const panel = UsawaApp.panel;
    const { agg } = cache;
    
    const h = document.createElement("h3");
    h.className = "agg-unit";
    h.textContent = title;
    panel.appendChild(h);

    const filter = createDateFilter();
    if (!filter.parentNode) {
      panel.appendChild(filter);
    }

    const tree = buildAccountTree(
      (agg.totals.accounts || []).filter((a) => types.includes(a.type)),
    );

    const tbl = document.createElement("table");
    tbl.className = "agg-table bal-tree";
    const hdr = document.createElement("tr");
    for (const h of ["Account", "Amount"]) {
      const th = document.createElement("th");
      th.textContent = h;
      hdr.appendChild(th);
    }
    tbl.appendChild(hdr);

    const units = Object.keys(tree).sort();
    for (const unit of units) {
      const u = agg.units[unit] || { precision: 2, exchange: 1 };
      const fmt = (v) => UsawaApp.fmtAmount(v || 0, u.precision);
      const trUnit = document.createElement("tr");
      trUnit.className = "bal-unit";
      const tdUnitName = document.createElement("td");
      tdUnitName.textContent = unit;
      tdUnitName.style.fontWeight = "bold";
      const tdUnitAmt = document.createElement("td");
      trUnit.appendChild(tdUnitName);
      trUnit.appendChild(tdUnitAmt);
      tbl.appendChild(trUnit);

      for (const type of types) {
        const children = tree[unit][type] || {};
        const names = Object.keys(children).sort();
        if (names.length === 0) continue;
        
        const typeTotal = names.reduce((s, n) => s + children[n], 0);

        const trType = document.createElement("tr");
        trType.className = "bal-type";
        const tdName = document.createElement("td");
        tdName.textContent = type;
        const tdAmt = document.createElement("td");
        tdAmt.textContent = fmt(typeTotal);
        trType.appendChild(tdName);
        trType.appendChild(tdAmt);
        tbl.appendChild(trType);

        for (const name of names) {
          const tr = document.createElement("tr");
          tr.className = "bal-child";
          const tdN = document.createElement("td");
          tdN.textContent = name;
          const tdA = document.createElement("td");
          tdA.textContent = fmt(children[name]);
          tr.appendChild(tdN);
          tr.appendChild(tdA);
          tbl.appendChild(tr);
        }
      }
    }

    panel.appendChild(tbl);
  }

  function renderBalances() {
    renderTree(["asset", "liability"], "Balance Sheet");
  }

  function renderIncome() {
    renderTree(["income", "expense"], "Income & Expense");
  }

  return { renderBalances, renderIncome };
})();
