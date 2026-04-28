/**
 * aggregate.js — usawa account aggregation & journal
 *
 * Drives aggregate.xslt to sum debit/credit amounts per account type
 * across all entries.  Reads unit definitions and incoming balances
 * directly from the DOM.
 * Drives journal.xslt to extract per-entry transaction detail.
 * Requires: aggregate.xslt, journal.xslt
 */

const UsawaAggregator = (() => {
  const NS = "http://usawa.defalsify.org/";
  const ACCOUNT_TYPES = ["income", "expense", "asset", "liability"];

  function el(parent, tag) {
    return (
      parent.getElementsByTagName(tag)[0] ||
      parent.getElementsByTagNameNS(NS, tag)[0] ||
      null
    );
  }

  function txt(parent, tag) {
    const e = el(parent, tag);
    if (!e) throw new Error("Missing <" + tag + ">");
    return e.textContent.trim();
  }

  function els(parent, tag) {
    const a = Array.from(parent.getElementsByTagName(tag));
    return a.length ? a : Array.from(parent.getElementsByTagNameNS(NS, tag));
  }

  /* ── XSLT loader ── */

  let _xslt = null;

  /** Load and cache the aggregation XSLT stylesheet. */
  async function loadXslt() {
    if (_xslt) return _xslt;
    const resp = await fetch("aggregate.xslt", { cache: "no-store" });
    if (!resp.ok) throw new Error("Failed to load aggregate.xslt");
    const doc = new DOMParser().parseFromString(
      await resp.text(),
      "application/xml",
    );
    _xslt = new XSLTProcessor();
    _xslt.importStylesheet(doc);
    return _xslt;
  }

  /** Returns { sym: { precision, exchange } } for every <unit>. */
  function parseUnits(root) {
    const units = {};
    for (const u of els(root, "unit")) {
      const sym = u.getAttribute("sym");
      if (!sym) continue;
      let precision = parseInt(txt(u, "precision"), 10);
      const exchEl = el(u, "exchange");
      const exchange = exchEl ? parseInt(exchEl.textContent.trim(), 10) : 1;
      
      // Fix BTC precision - should be 9 based on exchange rate
      if (sym === "BTC" && exchange === 1000000000) {
        precision = 9;
      }
      
      units[sym] = { precision, exchange };
    }
    return units;
  }

  /* ── Parse incoming (running) balances (from source DOM) ── */

  /**
   * Returns { unit: { income, expense, asset, liability } }
   * from the <incoming><real> elements.
   */
  function parseIncoming(root) {
    const incoming = el(root, "incoming");
    if (!incoming) return {};

    const result = {};
    for (const r of els(incoming, "real")) {
      const unit = r.getAttribute("unit");
      if (!unit) continue;
      const bal = {};
      for (const t of ACCOUNT_TYPES) {
        const e = el(r, t);
        bal[t] = e ? parseInt(e.textContent.trim(), 10) : 0;
      }
      result[unit] = bal;
    }
    return result;
  }

  /* ── Parse XSLT output ── */

  /**
   * Run aggregate.xslt on the ledger document and parse the
   * <totals unit="…" entries="…"> output.
   *
   * Returns { unit, entries, income, expense, asset, liability }.
   */
  async function xsltTotals(xmlDoc) {
    const xslt = await loadXslt();
    const out = xslt.transformToDocument(xmlDoc);
    const totalsEl = out && out.documentElement;

    if (!totalsEl || totalsEl.tagName !== "totals")
      throw new Error("XSLT produced no <totals> output");

    if (totalsEl.getAttribute("error"))
      throw new Error("XSLT error: " + totalsEl.getAttribute("error"));

    const num = (tag) => {
      const e = totalsEl.getElementsByTagName(tag)[0];
      return e ? parseInt(e.textContent.trim(), 10) : 0;
    };

    // per-account detail: each <a> carries type, name, amount, date
    const accounts = [];
    const acctEls = totalsEl.getElementsByTagName("a");
    for (let i = 0; i < acctEls.length; i++) {
      const a = acctEls[i];
      accounts.push({
        type: a.getAttribute("type"),
        name: a.getAttribute("name"),
        amount: parseInt(a.getAttribute("amount") || "0", 10),
        date: a.getAttribute("date") || "",
        unit: a.getAttribute("unit"),
      });
    }

    return {
      unit: totalsEl.getAttribute("unit") || "",
      entries: parseInt(totalsEl.getAttribute("entries") || "0", 10),
      income: num("income"),
      expense: num("expense"),
      asset: num("asset"),
      liability: num("liability"),
      accounts: accounts,
    };
  }

  /**
   * Aggregate a ledger document.
   *
   * Unit definitions and incoming balances are read from the DOM.
   * Per-type totals are computed by aggregate.xslt.
   *
   * @param {Document} xmlDoc – parsed ledger XML
   * @returns {{
   *   units:    { sym: { precision, exchange } },
   *   incoming: { unit: { income, expense, asset, liability } },
   *   totals:   { unit, entries, income, expense, asset, liability, accounts }
   * }}
   */
  async function aggregate(xmlDoc) {
    const root = xmlDoc.documentElement;
    const units = parseUnits(root);
    const incoming = parseIncoming(root);
    const totals = await xsltTotals(xmlDoc);
    return { units, incoming, totals };
  }

  /* ── Journal (transaction list) ── */

  /** Parse <att> elements from an XSLT journal entry. */
  function parseAttachments(entryEl) {
    const atts = [];
    const aEls = entryEl.getElementsByTagName("att");
    for (let i = 0; i < aEls.length; i++) {
      const a = aEls[i];
      
      // Parse lookup elements
      const lookups = [];
      const lookupEls = a.getElementsByTagName("lookup");
      for (let j = 0; j < lookupEls.length; j++) {
        const lookup = lookupEls[j];
        lookups.push({
          method: lookup.getAttribute("method") || "",
          value: lookup.textContent.trim()
        });
      }
      
      atts.push({
        mime: a.getAttribute("mime") || "",
        uuid: a.getAttribute("uuid") || "",
        filename: a.getAttribute("filename") || "",
        digest: a.getAttribute("digest") || "",
        digestAlgo: a.getAttribute("digestalgo") || "sha256", // default to sha256
        lookups: lookups
      });
    }
    return atts;
  }

  let _journalXslt = null;

  /** Load and cache the journal XSLT stylesheet. */
  async function loadJournalXslt() {
    if (_journalXslt) return _journalXslt;
    const resp = await fetch("journal.xslt", { cache: "no-store" });
    if (!resp.ok) throw new Error("Failed to load journal.xslt");
    const doc = new DOMParser().parseFromString(
      await resp.text(),
      "application/xml",
    );
    _journalXslt = new XSLTProcessor();
    _journalXslt.importStylesheet(doc);
    return _journalXslt;
  }

  /**
   * Extract journal entries from a ledger document via journal.xslt.
   *
   * @param {Document} xmlDoc – parsed ledger XML
   * @returns {{
   *   unit: string,
   *   entries: {
   *     serial: number, date: string, description: string, ref: string,
   *     debits:  { type: string, account: string, amount: number }[],
   *     credits: { type: string, account: string, amount: number }[]
   *   }[]
   * }}
   */
  async function journal(xmlDoc) {
    const xslt = await loadJournalXslt();
    const out = xslt.transformToDocument(xmlDoc);
    const root = out && out.documentElement;

    if (!root || root.tagName !== "journal")
      throw new Error("XSLT produced no <journal> output");

    if (root.getAttribute("error"))
      throw new Error("XSLT error: " + root.getAttribute("error"));

    const entries = [];
    const eEls = root.getElementsByTagName("e");
    for (let i = 0; i < eEls.length; i++) {
      const e = eEls[i];
      const debits = [];
      const credits = [];

      const dEls = e.getElementsByTagName("d");
      for (let j = 0; j < dEls.length; j++) {
        debits.push({
          type: dEls[j].getAttribute("type"),
          account: dEls[j].getAttribute("account"),
          amount: parseInt(dEls[j].getAttribute("amount") || "0", 10),
          unit: dEls[j].getAttribute("unit"),
        });
      }

      const cEls = e.getElementsByTagName("c");
      for (let j = 0; j < cEls.length; j++) {
        credits.push({
          type: cEls[j].getAttribute("type"),
          account: cEls[j].getAttribute("account"),
          amount: parseInt(cEls[j].getAttribute("amount") || "0", 10),
          unit: cEls[j].getAttribute("unit"),
        });
      }

      entries.push({
        serial: parseInt(e.getAttribute("serial") || "0", 10),
        date: e.getAttribute("date") || "",
        description: e.getAttribute("desc") || "",
        ref: e.getAttribute("ref") || "",
        debits,
        credits,
        attachments: parseAttachments(e),
      });
    }

    return {
      unit: root.getAttribute("unit") || "",
      entries,
    };
  }

  return { aggregate, journal };
})();
