// transactions.js — sort, filter, verify ticks, detail expansion

const UsawaTransactions = (() => {
  // Sort / filter state (persists across re-renders)

  let sort = { key: "serial", asc: true };
  let filter = { keyword: null, date: null, type: null };

  // Date-only → end of day (23:59:59.999); full ISO kept as-is.
  function toTimestamp(dateStr) {
    if (!dateStr) return 0;
    if (dateStr.includes("T")) return new Date(dateStr).getTime();
    return new Date(dateStr + "T23:59:59.999").getTime();
  }

  function sortEntries(entries) {
    const sorted = entries.slice();
    const dir = sort.asc ? 1 : -1;

    sorted.sort((a, b) => {
      if (sort.key === "serial") {
        return (a.serial - b.serial) * dir;
      }
      const ta = toTimestamp(a.date);
      const tb = toTimestamp(b.date);
      if (ta !== tb) return (ta - tb) * dir;
      return (a.serial - b.serial) * dir;
    });
    return sorted;
  }

  function filterEntries(entries) {
    let result = entries;

    // Apply keyword filter
    if (filter.keyword) {
      const kw = filter.keyword.toLowerCase();
      result = result.filter((e) => {
        const hay = [
          e.description,
          ...e.debits.map((d) => d.type + "/" + d.account),
          ...e.credits.map((c) => c.type + "/" + c.account),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(kw);
      });
    }

    // Apply date filter
    if (filter.date && (filter.date.from || filter.date.to)) {
      const from = filter.date.from
        ? new Date(filter.date.from + "T00:00:00").getTime()
        : -Infinity;
      const to = filter.date.to ? new Date(filter.date.to + "T23:59:59.999").getTime() : Infinity;
      result = result.filter((e) => {
        const t = toTimestamp(e.date);
        return t >= from && t <= to;
      });
    }

    // Apply type filter
    if (filter.type) {
      result = result.filter((e) => {
        const types = e.debits
          .map((d) => d.type)
          .concat(e.credits.map((c) => c.type));
        return types.includes(filter.type);
      });
    }

    return result;
  }

  function verifiedSerials(cache) {
    if (!cache.verify) return new Set();
    const set = new Set();
    for (const s of cache.verify.log) {
      if (s.type === "entry" && s.ok) set.add(String(s.serial));
    }
    return set;
  }

  function buildToolbar(panel) {
    const bar = document.createElement("div");
    bar.className = "tx-bar";

    const sortGroup = document.createElement("span");
    sortGroup.className = "tx-sort-group";
    sortGroup.innerHTML = "Sort: ";

    const mkSort = (label, key) => {
      const btn = document.createElement("button");
      btn.className = "tx-sort-btn" + (sort.key === key ? " active" : "");
      btn.textContent =
        label + (sort.key === key ? (sort.asc ? " \u2191" : " \u2193") : "");
      btn.onclick = () => {
        if (sort.key === key) sort.asc = !sort.asc;
        else {
          sort.key = key;
          sort.asc = true;
        }
        UsawaApp.renderTab("transactions");
      };
      return btn;
    };
    sortGroup.appendChild(mkSort("Serial", "serial"));
    sortGroup.appendChild(mkSort("Date", "date"));
    bar.appendChild(sortGroup);

    const filterGroup = document.createElement("span");
    filterGroup.className = "tx-filter-group";
    filterGroup.innerHTML = "Filter: ";

    const typeSel = document.createElement("select");
    typeSel.className = "tx-filter-sel";
    const typeOpt = (val, label) => {
      const o = document.createElement("option");
      o.value = val;
      o.textContent = label;
      return o;
    };
    typeSel.appendChild(typeOpt("", "All types"));
    for (const t of ["income", "expense", "asset", "liability"])
      typeSel.appendChild(typeOpt(t, t));
    if (filter.type) typeSel.value = filter.type;
    typeSel.onchange = () => {
      filter.type = typeSel.value || null;
      UsawaApp.renderTab("transactions");
    };
    filterGroup.appendChild(typeSel);

    const kwInput = document.createElement("input");
    kwInput.type = "text";
    kwInput.className = "tx-filter-kw";
    kwInput.placeholder = "keyword\u2026";
    if (filter.keyword) kwInput.value = filter.keyword;
    kwInput.addEventListener("blur", () => {
      const kw = kwInput.value.trim();
      filter.keyword = kw || null;
      UsawaApp.renderTab("transactions");
    });
    filterGroup.appendChild(kwInput);

    const dateFrom = document.createElement("input");
    dateFrom.type = "date";
    dateFrom.className = "tx-filter-date";
    dateFrom.tabIndex = 1;
    const dateTo = document.createElement("input");
    dateTo.type = "date";
    dateTo.className = "tx-filter-date";
    dateTo.tabIndex = 2;
    if (filter.date) {
      dateFrom.value = filter.date.from || "";
      dateTo.value = filter.date.to || "";
    }
    const applyDate = () => {
      if (dateFrom.value || dateTo.value) {
        filter.date = { from: dateFrom.value, to: dateTo.value };
      } else {
        filter.date = null;
      }
      UsawaApp.renderTab("transactions");
    };
    
    // Only update filter state on start date blur, don't trigger search
    dateFrom.addEventListener("blur", () => {
      if (dateFrom.value || dateTo.value) {
        filter.date = { from: dateFrom.value, to: dateTo.value };
      } else {
        filter.date = null;
      }
    });
    dateFrom.addEventListener("keydown", (ev) => {
      if (ev.key === "Tab" && !ev.shiftKey) {
        ev.preventDefault();
        ev.stopPropagation();
        dateTo.focus();
      }
    });
    dateFrom.addEventListener("change", () => {
      if (dateFrom.value) {
        dateTo.min = dateFrom.value;
      }
    });
    dateTo.addEventListener("blur", applyDate);
    dateTo.addEventListener("keydown", (ev) => {
      if (ev.key === "Tab" && ev.shiftKey) {
        ev.preventDefault();
        ev.stopPropagation();
        dateFrom.focus();
      }
    });

    const dateSep = document.createElement("span");
    dateSep.textContent = " \u2013 ";
    dateSep.className = "tx-date-sep";
    filterGroup.appendChild(dateFrom);
    filterGroup.appendChild(dateSep);
    filterGroup.appendChild(dateTo);

    if (filter.mode !== "none") {
      const clr = document.createElement("button");
      clr.className = "tx-filter-clear";
      clr.textContent = "\u2715";
      clr.title = "Clear filter";
      clr.onclick = () => {
        filter = { mode: "none" };
        UsawaApp.renderTab("transactions");
      };
      filterGroup.appendChild(clr);
    }

    bar.appendChild(filterGroup);
    panel.appendChild(bar);
  }

  function toggleDetail(tr, entry, cache) {
    const existing = tr.nextElementSibling;
    if (existing && existing.classList.contains("tx-detail-row")) {
      existing.remove();
      tr.classList.remove("tx-expanded");
      return;
    }

    const table = tr.closest('table');
    const allExpanded = table.querySelectorAll('.tx-expanded');
    const allDetails = table.querySelectorAll('.tx-detail-row');
    
    allExpanded.forEach(row => row.classList.remove('tx-expanded'));
    allDetails.forEach(detail => detail.remove());

    tr.classList.add("tx-expanded");
    const detail = document.createElement("tr");
    detail.className = "tx-detail-row";
    const td = document.createElement("td");
    td.colSpan = 7;

    const dl = document.createElement("dl");
    dl.className = "tx-detail";

    const add = (label, value) => {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      
      if (typeof value === 'string' || typeof value === 'number') {
        dd.textContent = value;
      } else if (value && value.nodeType) {
        // Handle DOM elements
        dd.appendChild(value);
      } else {
        // Fallback for other types
        dd.textContent = String(value);
      }
      
      dl.appendChild(dt);
      dl.appendChild(dd);
    };

    add("Serial", entry.serial);
    add("Reference", entry.ref);
    add("Date", entry.date);
    add("Description", entry.description);

    // Create structured debit/credit display
    if (entry.debits && entry.debits.length) {
      const debitContainer = document.createElement("div");
      debitContainer.className = "tx-entries";
      for (const d of entry.debits) {
        const unit = cache.agg.units[d.unit] || (d.unit ? { precision: 2 } : cache.agg.units[cache.jrn.unit]) || { precision: 2 };
        const fmtAmount = UsawaApp.fmtAmount(d.amount || 0, unit.precision);
        const unitName = d.unit || cache.jrn.unit;
        const entryDiv = document.createElement("div");
        entryDiv.className = "tx-entry";
        entryDiv.innerHTML = `<span class="tx-account">${d.type}/${d.account} (${unitName})</span><span class="tx-amount">${fmtAmount}</span>`;
        debitContainer.appendChild(entryDiv);
      }
      add("Debits", debitContainer);
    }
    
    if (entry.credits && entry.credits.length) {
      const creditContainer = document.createElement("div");
      creditContainer.className = "tx-entries";
      for (const c of entry.credits) {
        const unit = cache.agg.units[c.unit] || (c.unit ? { precision: 2 } : cache.agg.units[cache.jrn.unit]) || { precision: 2 };
        const fmtAmount = UsawaApp.fmtAmount(c.amount || 0, unit.precision);
        const unitName = c.unit || cache.jrn.unit;
        const entryDiv = document.createElement("div");
        entryDiv.className = "tx-entry";
        entryDiv.innerHTML = `<span class="tx-account">${c.type}/${c.account} (${unitName})</span><span class="tx-amount">${fmtAmount}</span>`;
        creditContainer.appendChild(entryDiv);
      }
      add("Credits", creditContainer);
    }

    if (entry.attachments && entry.attachments.length) {
      for (const att of entry.attachments) {
        const parts = [att.filename || att.uuid];
        if (att.mime) parts.push(att.mime);
        if (att.digest) parts.push(att.digest.slice(0, 16) + "\u2026");
        
        const attachmentInfo = parts.join("  ");
        const downloadBtn = UsawaAttachments.createDownloadButton(att);
        
        // Create a wrapper for the attachment info and button
        const wrapper = document.createElement('span');
        wrapper.textContent = attachmentInfo;
        wrapper.appendChild(document.createTextNode('  '));
        wrapper.appendChild(downloadBtn);
        
        add("Attachment", wrapper);
      }
    }

    const verified = verifiedSerials(cache);
    if (verified.has(String(entry.serial))) {
      add("Authenticity", "\u2713 Confirmed authentic");
    } else if (cache.verify) {
      add("Authenticity", "\u2717 Could not confirm");
    } else {
      add("Authenticity", "\u2026 Checking");
    }

    const xmlContent = cache.xmlBySerial && cache.xmlBySerial[entry.serial];
    if (xmlContent) {
      const xmlPre = document.createElement("pre");
      xmlPre.className = "tx-xml";
      xmlPre.textContent = xmlContent.trim();
      add("Entry XML", xmlPre);
    }

    td.appendChild(dl);
    detail.appendChild(td);
    tr.after(detail);
  }

  function render() {
    const cache = UsawaApp.cache;
    const panel = UsawaApp.panel;
    const { agg, jrn } = cache;
    const verified = verifiedSerials(cache);

    buildToolbar(panel);

    const filtered = filterEntries(jrn.entries);
    const entries = sortEntries(filtered);

    const h = document.createElement("h3");
    h.className = "agg-unit";
    h.textContent = entries.length + " of " + jrn.entries.length + " entries";
    panel.appendChild(h);

    const wrap = document.createElement("div");
    wrap.className = "tx-scroll";

    const tbl = document.createElement("table");
    tbl.className = "agg-table journal-table";

    const thead = document.createElement("tr");
    for (const hText of [
      "",
      "#",
      "Date",
      "Description",
      "Debit",
      "Credit",
      "",
    ]) {
      const th = document.createElement("th");
      th.textContent = hText;
      thead.appendChild(th);
    }
    tbl.appendChild(thead);

    for (const e of entries) {
      const tr = document.createElement("tr");
      tr.className = "tx-row";

      const tdV = document.createElement("td");
      tdV.className = "tx-verify";
      if (verified.has(String(e.serial))) {
        tdV.textContent = "\u2713";
        tdV.classList.add("tx-verified");
        tdV.title = "Authentic \u00b7 not tampered with";
      } else if (cache.verify && cache.verify.log) {
        const failed = cache.verify.log.find(entry => entry.type === "entry" && !entry.ok && entry.serial == e.serial);
        const hasAnyEntryLogs = cache.verify.log.some(entry => entry.type === "entry");
        if (failed) {
          tdV.textContent = "\u2717";
          tdV.classList.add("tx-unverified");
          tdV.title = "Verification failed: " + (failed.msg || "Unknown error");
        } else if (hasAnyEntryLogs) {
          tdV.textContent = "\u2717";
          tdV.classList.add("tx-unverified");
          tdV.title = "Could not confirm authenticity";
        } else {
          tdV.textContent = "\u2026";
          tdV.title = "Checking\u2026";
        }
      } else {
        tdV.textContent = "\u2026";
        tdV.title = "Checking\u2026";
      }
      tr.appendChild(tdV);

      const tdS = document.createElement("td");
      tdS.textContent = e.serial;
      tr.appendChild(tdS);

      const tdD = document.createElement("td");
      tdD.textContent = e.date;
      tr.appendChild(tdD);

      const tdDesc = document.createElement("td");
      tdDesc.textContent = e.description;
      tr.appendChild(tdDesc);

      const tdDr = document.createElement("td");
      for (const d of e.debits) {
        const unit = agg.units[d.unit] || (d.unit ? { precision: 2 } : agg.units[jrn.unit]) || { precision: 2 };
        const fmtAmount = UsawaApp.fmtAmount(d.amount || 0, unit.precision);
        const unitName = d.unit || jrn.unit;
        const entryDiv = document.createElement("div");
        entryDiv.className = "tx-entry";
        entryDiv.innerHTML = `<span class="tx-account">${d.type}/${d.account} (${unitName})</span><span class="tx-amount">${fmtAmount}</span>`;
        tdDr.appendChild(entryDiv);
      }
      tr.appendChild(tdDr);

      const tdCr = document.createElement("td");
      for (const c of e.credits) {
        const unit = agg.units[c.unit] || (c.unit ? { precision: 2 } : agg.units[jrn.unit]) || { precision: 2 };
        const fmtAmount = UsawaApp.fmtAmount(c.amount || 0, unit.precision);
        const unitName = c.unit || jrn.unit;
        const entryDiv = document.createElement("div");
        entryDiv.className = "tx-entry";
        entryDiv.innerHTML = `<span class="tx-account">${c.type}/${c.account} (${unitName})</span><span class="tx-amount">${fmtAmount}</span>`;
        tdCr.appendChild(entryDiv);
      }
      tr.appendChild(tdCr);

      const tdDl = document.createElement("td");
      const xml = cache.xmlBySerial && cache.xmlBySerial[e.serial];
      if (xml) {
        const a = document.createElement("a");
        a.className = "dl-btn";
        a.textContent = "\u2b07";
        a.title = "Download entry " + e.serial + " XML";
        a.download = "entry_" + e.serial + ".xml";
        a.href = URL.createObjectURL(
          new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + xml], {
            type: "application/xml",
          }),
        );
        tdDl.appendChild(a);
      }
      tr.appendChild(tdDl);

      tr.style.cursor = "pointer";
      tr.onclick = (ev) => {
        if (ev.target.closest(".dl-btn")) return;
        toggleDetail(tr, e, cache);
      };

      tbl.appendChild(tr);
    }

    wrap.appendChild(tbl);
    panel.appendChild(wrap);
  }

  return { render };
})();
