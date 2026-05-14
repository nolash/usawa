const UsawaApp = (() => {

  let sodiumReady = false;

  const cache = {
    doc: null,
    text: null,
    agg: null,
    jrn: null,
    verify: null,
    xmlBySerial: null,
  };

  let activeTab = "transactions";

  const panel = document.getElementById("panel");
  const status = document.getElementById("status");
  const badge = document.getElementById("trustBadge");

  function statusMsg(cls, msg) {
    const s = document.createElement("span");
    s.className = cls;
    s.textContent = msg;
    status.appendChild(s);
  }
  const ok = (m) => statusMsg("ok", "\u2713 " + m);
  const err = (m) => statusMsg("err", "\u2717 " + m);
  const info = (m) => statusMsg("info", "  " + m);

  function fmtAmount(raw, precision) {
    const d = Math.pow(10, precision);
    return (raw / d).toFixed(precision);
  }

  function mkTable(headers) {
    const tbl = document.createElement("table");
    tbl.className = "agg-table";
    const tr = document.createElement("tr");
    for (const h of headers) {
      const th = document.createElement("th");
      th.textContent = h;
      tr.appendChild(th);
    }
    tbl.appendChild(tr);
    return tbl;
  }

  function addRow(tbl, cells) {
    const tr = document.createElement("tr");
    for (const c of cells) {
      const td = document.createElement("td");
      td.textContent = c;
      tr.appendChild(td);
    }
    tbl.appendChild(tr);
  }


  function waitForSodium(cb, maxTries) {
    maxTries = maxTries || 50;
    let n = 0;
    const t = setInterval(() => {
      if (typeof sodium !== "undefined" && sodium.ready) {
        clearInterval(t);
        sodium.ready.then(cb).catch((e) => err("Sodium error: " + e.message));
      } else if (++n >= maxTries) {
        clearInterval(t);
        err("Sodium failed to load");
      }
    }, 100);
  }

  window.addEventListener("load", () =>
    waitForSodium(() => {
      sodiumReady = true;
      if (typeof UsawaContentAddressed !== 'undefined' && UsawaContentAddressed.clearCache) {
        UsawaContentAddressed.clearCache();
      }
      invalidateCache();
      loadContentAddressedData();
    }),
  );


  function srcUrl(filename) {
    const b = UsawaVerifier.getBaseUrl();
    if (!b) return filename;
    
    // For remote mode: if filename looks like a hash (no path separators), use it directly
    const isHash = !filename.includes('/') && !filename.includes('\\') && filename.length > 0;
    if (isHash) {
      return b + "/" + filename;
    }
    
    // Strip local directory prefix when fetching from a remote base URL.
    const name = filename.replace(/^.*\//, "");
    return b + "/" + name;
  }


  function invalidateCache() {
    cache.doc = cache.text = cache.agg = cache.jrn = null;
    cache.verify = cache.xmlBySerial = cache.contentAddressedResult = null;
    if (typeof UsawaContentAddressed !== 'undefined' && UsawaContentAddressed.clearCache) {
      UsawaContentAddressed.clearCache();
    }
  }

  async function loadContentAddressedData(stateIdentifier = null) {
    if (!sodiumReady) return;

    status.innerHTML = "";
    panel.innerHTML = `
      <div class="panel-loading">
        <div>Loading your ledger...</div>
        <div class="progress-container">
          <div class="progress-bar" id="loadProgress"></div>
        </div>
        <div id="loadStatus">Getting ready...</div>
      </div>`;
    badge.className = "badge-loading";
    badge.textContent = "\u23f3";
    badge.title = "Loading and verifying\u2026";

    try {
      let totalEntries = 0;
      const result = await UsawaContentAddressed.loadContentAddressedLedger(stateIdentifier, (progress) => {
        const progressBar = document.getElementById('loadProgress');
        const statusDiv = document.getElementById('loadStatus');
        
        if (progress.type === 'using_configured_tip') {
          info(`Using configured ledger: ${progress.tipDigest.substring(0, 16)}...`);
          if (statusDiv) statusDiv.textContent = 'Found your ledger...';
        } else if (progress.type === 'loading_configured_ledger') {
          info(`Loading configured ledger file: ${progress.tipDigest.substring(0, 16)}...`);
          if (statusDiv) statusDiv.textContent = 'Opening ledger...';
        } else if (progress.type === 'discovering_chain') {
          if (statusDiv) statusDiv.textContent = progress.message || 'Discovering entry chain...';
          if (progressBar) progressBar.style.width = '5%';
        } else if (progress.type === 'chain_discovery') {
          let percent = Math.min(15, Math.round((progress.count / 1000) * 10) + 5);
          if (progressBar) progressBar.style.width = percent + '%';
          if (statusDiv) statusDiv.textContent = `Mapping chain structure (${progress.count} entries)...`;
        } else if (progress.type === 'parallel_fetching') {
          totalEntries = progress.total;
          if (progressBar) progressBar.style.width = '20%';
          if (statusDiv) statusDiv.textContent = progress.message;
          info(`Starting parallel fetch of ${progress.total} entries`);
        } else if (progress.type === 'parallel_progress') {
          let percent = Math.round((progress.completed / progress.total) * 30) + 20;
          if (progressBar) progressBar.style.width = percent + '%';
          if (statusDiv) statusDiv.textContent = `Loading entries ${progress.completed}/${progress.total} (${progress.percent}%)...`;
          
          if (typeof UsawaPerformanceSettings !== 'undefined') {
            UsawaPerformanceSettings.updateWorkerStats();
          }
        } else if (progress.type === 'fetching') {
          totalEntries = Math.max(totalEntries, progress.count);
          const percent = totalEntries > 0 ? (progress.count / totalEntries) * 50 : 0;
          if (progressBar) progressBar.style.width = percent + '%';
          if (statusDiv) statusDiv.textContent = `Loading entries (${progress.count}/${totalEntries})...`;
          info(`Fetching entry ${progress.count}: ${progress.digest.substring(0, 16)}...`);
        } else if (progress.type === 'complete') {
          totalEntries = progress.entryCount;
          if (progressBar) progressBar.style.width = '50%';
          if (statusDiv) statusDiv.textContent = `Preparing your data...`;
          info(`Loaded ${progress.entryCount} entries from content-addressed store`);
        }
      });

      const { doc, text } = result;
      
      cache.doc = doc;
      cache.text = text;
      cache.contentAddressedResult = result;

      const progressBar = document.getElementById('loadProgress');
      const statusDiv = document.getElementById('loadStatus');
      
      if (statusDiv) statusDiv.textContent = 'Organizing your transactions...';
      if (progressBar) progressBar.style.width = '75%';
      
      cache.agg = await UsawaAggregator.aggregate(doc);
      cache.jrn = await UsawaAggregator.journal(doc);

      buildXmlBySerial(doc);
      
      if (progressBar) progressBar.style.width = '100%';
      if (statusDiv) statusDiv.textContent = 'Ready to view!';
      
      setTimeout(() => {
        renderTab(activeTab);
        if (result.tipDigest) {
          verifyContentAddressedInBackground(result.tipDigest);
        }
      }, 200);
      
    } catch (e) {
      panel.innerHTML = "";
      err(e.message);
      badge.className = "badge-fail";
      badge.textContent = "\u2717";
      badge.title = e.message;
    }
  }

  async function loadData(hash = null) {
    if (!sodiumReady) return;

    status.innerHTML = "";
    panel.innerHTML = '<div class="panel-loading">Loading\u2026</div>';
    badge.className = "badge-loading";
    badge.textContent = "\u23f3";
    badge.title = "Verifying\u2026";

    try {
      const isRemote = MODE === "remote";
      const fetchUrl = isRemote && hash ? srcUrl(hash) : srcUrl(FULL_FILE);
      
      const resp = await fetch(fetchUrl, { cache: "no-store" });
      if (!resp.ok) throw new Error("Failed to fetch " + (hash || FULL_FILE));
      const text = await resp.text();

      const v = UsawaSchema.validate(text);
      if (!v.valid)
        throw new Error(
          (hash || FULL_FILE) + " schema errors:\n  " + v.errors.join("\n  "),
        );

      const doc = new DOMParser().parseFromString(text, "application/xml");
      if (doc.querySelector("parsererror"))
        throw new Error("XML parse error in " + (hash || FULL_FILE));

      cache.doc = doc;
      cache.text = text;

      cache.agg = await UsawaAggregator.aggregate(doc);
      cache.jrn = await UsawaAggregator.journal(doc);

      buildXmlBySerial(doc);
      renderTab(activeTab);
      verifyInBackground(hash);
    } catch (e) {
      panel.innerHTML = "";
      err(e.message);
      badge.className = "badge-fail";
      badge.textContent = "\u2717";
      badge.title = e.message;
    }
  }

  function buildXmlBySerial(doc) {
    const NS = "http://usawa.defalsify.org/";
    const all = Array.from(doc.getElementsByTagName("entry")).concat(
      Array.from(doc.getElementsByTagNameNS(NS, "entry")),
    );
    const map = {};
    for (const el of all) {
      const d =
        el.getElementsByTagName("data")[0] ||
        el.getElementsByTagNameNS(NS, "data")[0];
      if (!d) continue;
      const s =
        d.getElementsByTagName("serial")[0] ||
        d.getElementsByTagNameNS(NS, "serial")[0];
      if (!s) continue;
      const serial = s.textContent.trim();
      if (!map[serial]) map[serial] = new XMLSerializer().serializeToString(el);
    }
    cache.xmlBySerial = map;
  }

  async function verifyInBackground(fullHash = null) {
    try {
      cache.verify = await UsawaVerifier.verifyChain(fullHash);
      badge.className = "badge-ok";
      badge.textContent = "\u2713";
      badge.title = "All entries are authentic and untampered";
      if (activeTab === "transactions") renderTab("transactions");
    } catch (e) {
      if (e.verificationResult) {
        cache.verify = e.verificationResult;
      }
      badge.className = "badge-fail";
      badge.textContent = "\u2717";
      badge.title = "Could not confirm authenticity: " + e.message;
      if (activeTab === "transactions") renderTab("transactions");
    }
  }

  async function verifyContentAddressedInBackground(stateIdentifier) {
    try {
      cache.verify = await UsawaVerifier.verifyContentAddressedChain(stateIdentifier);
      badge.className = "badge-ok";
      badge.textContent = "\u2713";
      badge.title = "All entries are authentic and untampered (content-addressed)";
      if (activeTab === "transactions") renderTab("transactions");
    } catch (e) {
      if (e.verificationResult) {
        cache.verify = e.verificationResult;
      }
      badge.className = "badge-fail";
      badge.textContent = "\u2717";
      badge.title = "Could not confirm authenticity: " + e.message;
      if (activeTab === "transactions") renderTab("transactions");
    }
  }


  document.getElementById("tabBar").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".tab");
    if (!btn) return;
    const tab = btn.dataset.tab;
    if (tab === activeTab) return;

    document
      .querySelectorAll("#tabBar .tab")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeTab = tab;
    renderTab(tab);
  });


  function renderTab(tab) {
    panel.innerHTML = "";
    status.innerHTML = "";

    if (!cache.doc) {
      panel.innerHTML = '<div class="panel-empty">No data loaded.</div>';
      return;
    }

    switch (tab) {
      case "balances":
        UsawaBalances.renderBalances();
        break;
      case "income":
        UsawaBalances.renderIncome();
        break;
      case "transactions":
        UsawaTransactions.render();
        break;
    }
  }

  return {
    cache,
    panel,
    fmtAmount,
    info,
    renderTab,
    mkTable,
    addRow,
  };
})();
