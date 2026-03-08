// balances.js — balance sheet & income/expense tree views

const UsawaBalances = (() => {
  // { type: { name: totalAmount } }
  function buildAccountTree(accounts) {
    const tree = {};
    for (const a of accounts) {
      if (!tree[a.type]) tree[a.type] = {};
      tree[a.type][a.name] = (tree[a.type][a.name] || 0) + a.amount;
    }
    return tree;
  }

  function renderTree(types, title) {
    const cache = UsawaApp.cache;
    const panel = UsawaApp.panel;
    const { agg } = cache;
    const sym = agg.totals.unit;
    const u = agg.units[sym];
    if (!u) {
      UsawaApp.info("No unit definition for " + sym);
      return;
    }
    const fmt = (v) => UsawaApp.fmtAmount(v || 0, u.precision);

    const h = document.createElement("h3");
    h.className = "agg-unit";
    h.textContent = sym + " \u2014 " + title;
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

    for (const type of types) {
      const children = tree[type] || {};
      const names = Object.keys(children).sort();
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
        tdN.textContent = type + "/" + name;
        const tdA = document.createElement("td");
        tdA.textContent = fmt(children[name]);
        tr.appendChild(tdN);
        tr.appendChild(tdA);
        tbl.appendChild(tr);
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
