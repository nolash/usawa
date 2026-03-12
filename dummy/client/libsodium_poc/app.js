// app.js — application shell, state, data loading, tab dispatch

const UsawaApp = (() => {
  // State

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

  // DOM refs

  const panel = document.getElementById("panel");
  const status = document.getElementById("status");
  const badge = document.getElementById("trustBadge");

  // UI helpers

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

  // Sodium bootstrap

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
      loadData();
    }),
  );

  // Source selector

  function toggleSource() {
    const remote = document.querySelector(
      'input[name="src"][value="remote"]',
    ).checked;
    document.getElementById("remoteUrl").disabled = !remote;
    document.getElementById("srcApply").disabled = !remote;
    if (!remote) {
      UsawaVerifier.setBaseUrl("");
      document.getElementById("remoteUrl").value = "";
      invalidateCache();
      loadData();
    }
  }

  function applySource() {
    const url = document.getElementById("remoteUrl").value.trim();
    if (!url) {
      err("Enter a URL");
      return;
    }
    UsawaVerifier.setBaseUrl(url);
    invalidateCache();
    loadData();
  }

  function srcUrl(filename) {
    const b = UsawaVerifier.getBaseUrl();
    // Strip local directory prefix when fetching from a remote base URL.
    const name = b ? filename.replace(/^.*\//, "") : filename;
    return b ? b + "/" + name : filename;
  }

  // Data loading

  function invalidateCache() {
    cache.doc = cache.text = cache.agg = cache.jrn = null;
    cache.verify = cache.xmlBySerial = null;
  }

  async function loadData() {
    if (!sodiumReady) return;

    status.innerHTML = "";
    panel.innerHTML = '<div class="panel-loading">Loading\u2026</div>';
    badge.className = "badge-loading";
    badge.textContent = "\u23f3";
    badge.title = "Verifying\u2026";

    try {
      const resp = await fetch(srcUrl(FULL_FILE), { cache: "no-store" });
      if (!resp.ok) throw new Error("Failed to fetch " + FULL_FILE);
      const text = await resp.text();

      const v = UsawaSchema.validate(text);
      if (!v.valid)
        throw new Error(
          FULL_FILE + " schema errors:\n  " + v.errors.join("\n  "),
        );

      const doc = new DOMParser().parseFromString(text, "application/xml");
      if (doc.querySelector("parsererror"))
        throw new Error("XML parse error in " + FULL_FILE);

      cache.doc = doc;
      cache.text = text;

      cache.agg = await UsawaAggregator.aggregate(doc);
      cache.jrn = await UsawaAggregator.journal(doc);

      buildXmlBySerial(doc);
      renderTab(activeTab);
      verifyInBackground();
    } catch (e) {
      panel.innerHTML = "";
      err(e.message);
      badge.className = "badge-fail";
      badge.textContent = "\u2717";
      badge.title = e.message;
    }
  }

  // Serialise each <entry> keyed by serial for downloads.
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

  // Background verification; updates trust badge when done.
  async function verifyInBackground() {
    try {
      cache.verify = await UsawaVerifier.verifyChain();
      badge.className = "badge-ok";
      badge.textContent = "\u2713";
      badge.title = "All entries are authentic and untampered";
      if (activeTab === "transactions") renderTab("transactions");
    } catch (e) {
      badge.className = "badge-fail";
      badge.textContent = "\u2717";
      badge.title = "Could not confirm authenticity: " + e.message;
      if (activeTab === "transactions") renderTab("transactions");
    }
  }

  // Tab switching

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

  // Tab dispatch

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
    toggleSource,
    applySource,
  };
})();
