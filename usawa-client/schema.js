/**
 * schema.js — usawa XML validator
 *
 * Validates ledger XML against the usawa XSD rules.
 * Well-formedness via DOMParser; structural checks in JS.
 * Exposes: window.UsawaSchema.validate(xmlString)
 */

const UsawaSchema = (() => {
  const NS = "http://usawa.defalsify.org/";
  const ACCOUNT_TYPES = ["income", "expense", "asset", "liability"];

  // Get first child element matching tag (bare or namespaced).
  function el(parent, tag) {
    return (
      parent.getElementsByTagName(tag)[0] ||
      parent.getElementsByTagNameNS(NS, tag)[0] ||
      null
    );
  }

  // All matching child elements as array.
  function els(parent, tag) {
    const a = Array.from(parent.getElementsByTagName(tag));
    return a.length ? a : Array.from(parent.getElementsByTagNameNS(NS, tag));
  }

  // Require an element exists; push error if missing.
  function req(parent, tag, ctx, errors) {
    const e = el(parent, tag);
    if (!e) errors.push("Missing required <" + tag + "> in " + ctx);
    return e;
  }

  // Validate <unit> element.
  function checkUnit(u, errors) {
    const sym = u.getAttribute("sym");
    const ctx = "<unit" + (sym ? ' sym="' + sym + '"' : "") + ">";
    req(u, "precision", ctx, errors);
    if (!el(u, "exchange") && els(u, "rate").length === 0)
      errors.push(ctx + " needs <exchange> or <rate>");
  }

  // Validate <incoming> element.
  function checkIncoming(inc, errors) {
    const reals = els(inc, "real");
    if (reals.length === 0) errors.push("<incoming> needs at least one <real>");
    for (const r of reals) checkBalance(r, "incoming/real", errors);
    req(inc, "digest", "<incoming>", errors);
    if (els(inc, "sig").length === 0)
      errors.push("<incoming> needs at least one <sig>");
  }

  // Validate a <real> or <virt> balance element.
  function checkBalance(bal, ctx, errors) {
    req(bal, "asset", ctx, errors);
    req(bal, "liability", ctx, errors);
  }

  // Validate an <entry> element.
  function checkEntry(entry, errors) {
    const data = req(entry, "data", "<entry>", errors);
    if (els(entry, "sig").length === 0)
      errors.push("<entry> needs at least one <sig>");
    if (!data) return;

    const serial = el(data, "serial");
    const ctx =
      "<entry serial=" + (serial ? serial.textContent.trim() : "?") + ">";

    req(data, "parent", ctx, errors);
    req(data, "ref", ctx, errors);
    req(data, "serial", ctx, errors);
    req(data, "date", ctx, errors);
    req(data, "dateTimeRegistered", ctx, errors);

    const debits = els(data, "debit");
    const credits = els(data, "credit");
    if (debits.length === 0) errors.push(ctx + " needs at least one <debit>");
    if (credits.length === 0) errors.push(ctx + " needs at least one <credit>");

    for (const d of debits) checkEntryPart(d, "debit", ctx, errors);
    for (const c of credits) checkEntryPart(c, "credit", ctx, errors);
  }

  // Validate a <debit> or <credit> entry part.
  function checkEntryPart(part, side, ctx, errors) {
    const partCtx = ctx + "/" + side;
    req(part, "unit", partCtx, errors);
    req(part, "account", partCtx, errors);
    req(part, "amount", partCtx, errors);

    const type = part.getAttribute("type");
    if (!type) {
      errors.push(partCtx + " missing @type attribute");
    } else if (!ACCOUNT_TYPES.includes(type)) {
      errors.push(
        partCtx +
          ' invalid @type="' +
          type +
          '"' +
          " (expected: " +
          ACCOUNT_TYPES.join(", ") +
          ")",
      );
    }
  }

  /**
   * Validate an XML string against usawa schema rules.
   * Returns { valid: boolean, errors: string[] }.
   */
  function validate(xmlString) {
    const errors = [];

    // Well-formedness check via DOMParser.
    const doc = new DOMParser().parseFromString(xmlString, "application/xml");
    const pe = doc.querySelector("parsererror");
    if (pe) {
      errors.push("XML parse error: " + pe.textContent.trim());
      return { valid: false, errors };
    }

    const root = doc.documentElement;
    const tag = root.localName || root.tagName;
    if (tag !== "ledger") {
      errors.push("Root element must be <ledger>, got <" + tag + ">");
      return { valid: false, errors };
    }

    // Required top-level elements.
    req(root, "topic", "<ledger>", errors);
    req(root, "generated", "<ledger>", errors);
    req(root, "src", "<ledger>", errors);

    // Units.
    const units = req(root, "units", "<ledger>", errors);
    if (units) {
      const unitEls = els(units, "unit");
      if (unitEls.length === 0)
        errors.push("<units> needs at least one <unit>");
      for (const u of unitEls) checkUnit(u, errors);
    }

    // Identity.
    if (els(root, "identity").length === 0)
      errors.push("<ledger> needs at least one <identity>");

    // Incoming (optional).
    const inc = el(root, "incoming");
    if (inc) checkIncoming(inc, errors);

    // Entries.
    for (const entry of els(root, "entry")) checkEntry(entry, errors);

    return { valid: errors.length === 0, errors };
  }

  /**
   * Validate an XML file by URL.
   * Returns { valid: boolean, errors: string[] }.
   */
  async function validateUrl(url) {
    const resp = await fetch(url, { cache: "no-store" });
    if (!resp.ok) return { valid: false, errors: ["Failed to fetch " + url] };
    return validate(await resp.text());
  }

  return { validate, validateUrl };
})();
