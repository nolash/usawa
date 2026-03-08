// Config

const ZERO_FILE = "zero.xml";
const FULL_FILE = "full.xml";
const STATE_FILES = ["state_1.xml", "state_2.xml"];

const UsawaVerifier = (() => {
  const NS = "http://usawa.defalsify.org/";

  // Configurable URL prefix for all XML fetches.
  let _baseUrl = "";

  function setBaseUrl(url) {
    _baseUrl = url.replace(/\/$/, "");
    // Bust XSLT cache when source changes.
    _xslt = null;
  }

  function getBaseUrl() {
    return _baseUrl;
  }

  //  XSLT canonicalisation

  let _xslt = null;

  /** Load and cache the XSLT stylesheet. */
  async function loadXslt() {
    if (_xslt) return _xslt;
    const url = (_baseUrl ? _baseUrl + "/" : "") + "canonical.xslt";
    const resp = await fetch(url, { cache: "no-store" });
    if (!resp.ok) throw new Error("Failed to load canonical.xslt");
    const doc = new DOMParser().parseFromString(
      await resp.text(),
      "application/xml",
    );
    _xslt = new XSLTProcessor();
    _xslt.importStylesheet(doc);
    return _xslt;
  }

  // Produce a deterministic string from an XML doc via XSLT.
  // This is what gets signed / hashed — same input always yields same output.
  async function toCanonical(xmlDoc) {
    const xslt = await loadXslt();
    const out = xslt.transformToDocument(xmlDoc);
    const el = out && out.documentElement;
    const c = el && el.getAttribute("c");
    if (!c) throw new Error("XSLT produced no canonical output");
    return c;
  }

  // Fetch an XML file, validate against schema, parse into DOM.
  // This is the single entry point for all XML loading.
  async function fetchXml(filename) {
    const url = (_baseUrl ? _baseUrl + "/" : "") + filename;
    const resp = await fetch(url, { cache: "no-store" });
    if (!resp.ok) throw new Error("Failed to fetch " + filename);
    const text = await resp.text();

    // Schema validation before parsing.
    if (typeof UsawaSchema !== "undefined") {
      const v = UsawaSchema.validate(text);
      if (!v.valid)
        throw new Error(
          filename + " schema errors:\n  " + v.errors.join("\n  "),
        );
    }

    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.querySelector("parsererror"))
      throw new Error("XML parse error in " + filename);
    return { doc, text };
  }

  /** First matching element (tries bare tag, then namespaced). */
  function el(parent, tag) {
    return (
      parent.getElementsByTagName(tag)[0] ||
      parent.getElementsByTagNameNS(NS, tag)[0] ||
      null
    );
  }

  /** Trimmed text content of first matching element. */
  function txt(parent, tag) {
    const e = el(parent, tag);
    if (!e) throw new Error("Missing <" + tag + ">");
    return e.textContent.trim();
  }

  /** All matching elements as an array.. */
  function els(parent, tag) {
    const a = Array.from(parent.getElementsByTagName(tag));
    return a.length ? a : Array.from(parent.getElementsByTagNameNS(NS, tag));
  }

  //  Crypto primitives

  /** Convert a hex string to Uint8Array. Throws on invalid hex. */
  function hexToBytes(hex) {
    if (hex.length % 2 !== 0) throw new Error("Odd-length hex string");
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
      const b = parseInt(hex.slice(i, i + 2), 16);
      if (isNaN(b)) throw new Error("Invalid hex at position " + i);
      bytes[i / 2] = b;
    }
    return bytes;
  }

  /** SHA-512 hash of a string, returned as lowercase hex. */
  function sha512hex(str) {
    return sodium.to_hex(sodium.crypto_hash(str));
  }

  /** Extract { hex, keyid } from the first <sig> child of an element. */
  function getSig(parent) {
    const s = el(parent, "sig");
    if (!s) throw new Error("Missing <sig> in <" + parent.tagName + ">");
    return { hex: s.textContent.trim(), keyid: s.getAttribute("keyid") };
  }

  /** Validate Ed25519 parameter sizes. */
  function assertSigParams(sigBytes, pubkeyBytes, ctx) {
    if (sigBytes.length !== 64)
      throw new Error(
        "Bad signature length (" + sigBytes.length + ") — " + ctx,
      );
    if (pubkeyBytes.length !== 32)
      throw new Error(
        "Bad public key length (" + pubkeyBytes.length + ") — " + ctx,
      );
  }

  // Verify a ledger (state file) signature.
  // Ledger sigs sign the raw canonical bytes directly (not hashed).
  function verifyLedgerSig(canonical, sigHex, keyidHex, ctx) {
    const sig = hexToBytes(sigHex);
    const msg = new TextEncoder().encode(canonical);
    const pub = hexToBytes(keyidHex);
    assertSigParams(sig, pub, ctx);

    if (sodium.crypto_sign_verify_detached(sig, msg, pub) !== true)
      throw new Error("Signature invalid — " + ctx);
  }

  // Verify an entry signature.
  // Entry sigs sign sha512(canonical), not the raw bytes.
  function verifyEntrySig(canonical, sigHex, keyidHex, ctx) {
    const sig = hexToBytes(sigHex);
    const hash = sodium.crypto_hash(canonical);
    const pub = hexToBytes(keyidHex);
    assertSigParams(sig, pub, ctx);

    if (sodium.crypto_sign_verify_detached(sig, hash, pub) !== true)
      throw new Error("Signature invalid — " + ctx);
  }

  // Wrap a bare <entry> element into its own Document so XSLT can process it.
  function entryToDoc(entryEl) {
    const doc = document.implementation.createDocument(NS, "entry", null);
    const root = doc.documentElement;
    for (const child of Array.from(entryEl.childNodes))
      root.appendChild(doc.importNode(child, true));
    return doc;
  }

  // Verify one entry in the chain:
  //   1. Its <parent> must equal the digest of the previous entry (chain link).
  //   2. Canonicalise, then verify Ed25519 sig over sha512(canonical).
  // Returns { digest, serial } — digest becomes the next expectedParent.
  async function verifyEntry(entryEl, expectedParent) {
    const data = el(entryEl, "data");
    const serial = txt(data, "serial");
    const parent = txt(data, "parent");

    // Chain link check
    if (parent !== expectedParent)
      throw new Error(
        "Entry serial=" +
          serial +
          " parent mismatch\n" +
          "  expected: " +
          expectedParent +
          "\n" +
          "  got:      " +
          parent,
      );

    // Canonicalise and verify signature
    const canonical = await toCanonical(entryToDoc(entryEl));
    const { hex: sigHex, keyid } = getSig(entryEl);
    verifyEntrySig(canonical, sigHex, keyid, "entry serial=" + serial);

    return { digest: sha512hex(canonical), serial };
  }

  // Verify a ledger state file (zero.xml or state_N.xml):
  //   1. Strip entries, canonicalise the header.
  //   2. Verify Ed25519 sig over the canonical header bytes.
  // Returns { incomingDigest, serial, entries }.
  // incomingDigest is the chain head at this serial.
  async function verifyLedgerDoc(doc, filename) {
    const root = doc.documentElement;
    const incoming = el(root, "incoming");
    const serial = incoming.getAttribute("serial");

    // Remove entries before canonicalising
    const clone = doc.cloneNode(true);
    for (const e of els(clone.documentElement, "entry"))
      clone.documentElement.removeChild(e);

    const canonical = await toCanonical(clone);
    const { hex: sigHex, keyid } = getSig(incoming);
    verifyLedgerSig(canonical, sigHex, keyid, filename + " serial=" + serial);

    return {
      incomingDigest: txt(incoming, "digest"),
      serial,
      entries: Array.from(els(root, "entry")),
    };
  }

  // Full chain verification — the main entry point.
  //   Step 1: Verify zero.xml (genesis). Get the initial chain head digest.
  //   Step 2: Walk entries in full.xml by serial. For each entry, check
  //           parent == previous digest, verify signature, advance chain head.
  //   Step 3: For each state snapshot, confirm its digest matches the
  //           entry digest at that serial (proves the snapshot is consistent).
  // Returns { log, entryXmlBySerial }. Throws on first failure.
  async function verifyChain() {
    const log = [];
    const entryXmlBySerial = {};

    // Step 1 — genesis ledger
    const { doc: zeroDoc } = await fetchXml(ZERO_FILE);
    const zero = await verifyLedgerDoc(zeroDoc, ZERO_FILE);
    log.push({
      ok: true,
      type: "ledger",
      file: ZERO_FILE,
      serial: zero.serial,
      digest: zero.incomingDigest,
      msg: "Ledger " + ZERO_FILE + " sig valid (serial=" + zero.serial + ")",
    });

    // Step 2 — walk entries from full.xml
    const { doc: fullDoc } = await fetchXml(FULL_FILE);
    const entries = deduplicateEntries(fullDoc);
    const digestBySerial = {};
    let prevDigest = zero.incomingDigest;

    for (const entryEl of entries) {
      const e = await verifyEntry(entryEl, prevDigest);
      entryXmlBySerial[e.serial] = new XMLSerializer().serializeToString(
        entryEl,
      );
      log.push({
        ok: true,
        type: "entry",
        file: FULL_FILE,
        serial: e.serial,
        digest: e.digest,
        msg: "Entry serial=" + e.serial + " sig valid · chain intact",
      });
      digestBySerial[e.serial] = e.digest;
      prevDigest = e.digest;
    }

    // Step 3 — verify state snapshots
    for (const filename of STATE_FILES) {
      const { doc: stateDoc } = await fetchXml(filename);
      const state = await verifyLedgerDoc(stateDoc, filename);

      const expected = digestBySerial[state.serial];
      if (!expected)
        throw new Error(
          filename + " serial=" + state.serial + " — no matching entry",
        );

      if (state.incomingDigest !== expected)
        throw new Error(
          filename +
            " chain broken\n" +
            "  expected: " +
            expected +
            "\n" +
            "  got:      " +
            state.incomingDigest,
        );

      log.push({
        ok: true,
        type: "state",
        file: filename,
        serial: state.serial,
        digest: state.incomingDigest,
        msg:
          "Ledger " +
          filename +
          " sig valid · chain intact (serial=" +
          state.serial +
          ")",
      });

      for (const entryEl of state.entries) {
        const e = await verifyEntry(entryEl, prevDigest);
        entryXmlBySerial[e.serial] = new XMLSerializer().serializeToString(
          entryEl,
        );
        log.push({
          ok: true,
          type: "entry",
          file: filename,
          serial: e.serial,
          digest: e.digest,
          msg: "Entry serial=" + e.serial + " sig valid · chain intact",
        });
        digestBySerial[e.serial] = e.digest;
        prevDigest = e.digest;
      }
    }

    return { log, entryXmlBySerial };
  }

  // Collect all <entry> elements, keeping only the first per serial.
  // full.xml may contain entries that also appear in state files.
  function deduplicateEntries(doc) {
    const all = Array.from(doc.getElementsByTagName("entry")).concat(
      Array.from(doc.getElementsByTagNameNS(NS, "entry")),
    );
    const seen = new Set();
    return all.filter((e) => {
      const s = txt(el(e, "data"), "serial");
      return !seen.has(s) && seen.add(s);
    });
  }

  return { verifyChain, setBaseUrl, getBaseUrl, fetchXml };
})();
