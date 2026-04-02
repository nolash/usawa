const UsawaBalances = (() => {
  function buildAccountTree(accounts) {
    const tree = {};
    for (const a of accounts) {
      const unit = a.unit || 'BTC';
      if (!tree[unit]) tree[unit] = {};
      if (!tree[unit][a.type]) tree[unit][a.type] = {};
      tree[unit][a.type][a.name] = (tree[unit][a.type][a.name] || 0) + a.amount;
    }
    return tree;
  }

  function renderTree(types, title) {
    const cache = UsawaApp.cache;
    const panel = UsawaApp.panel;
    const { agg } = cache;

    const h = document.createElement("h3");
    h.className = "agg-unit";
    h.textContent = title;
    panel.appendChild(h);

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
        tdName.textContent = "  " + type;
        const tdAmt = document.createElement("td");
        tdAmt.textContent = fmt(typeTotal);
        trType.appendChild(tdName);
        trType.appendChild(tdAmt);
        tbl.appendChild(trType);

        for (const name of names) {
          const tr = document.createElement("tr");
          tr.className = "bal-child";
          const tdN = document.createElement("td");
          tdN.textContent = "    " + type + "/" + name;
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
