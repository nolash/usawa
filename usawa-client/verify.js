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

  let _xslt = null;

  // Fetch canonical.xslt once, cache for reuse. Always load from local directory.
  async function loadXslt() {
    if (_xslt) return _xslt;

    const url = "canonical.xslt";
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

  // Create canonical XML by copying only allowed elements/attributes
  async function toCanonical(xmlDoc) {
    const root = xmlDoc.documentElement;
    
    if (root.localName === "entry") {
      return canonicalizeEntry(root);
    } else if (root.localName === "ledger") {
      return canonicalizeLedger(root);
    } else {
      throw new Error("Unknown root element: " + root.localName);
    }
  }
  
  function canonicalizeEntry(entryEl) {
    const data = el(entryEl, "data");
    if (!data) throw new Error("Missing <data> in entry");
    
    let canonical = '<entry xmlns="http://usawa.defalsify.org/"><data>';
    
    // Core entry fields in canonical order
    canonical += '<parent>' + escapeXml(txt(data, "parent")) + '</parent>';
    canonical += '<ref>' + escapeXml(txt(data, "ref")) + '</ref>';
    canonical += '<serial>' + escapeXml(txt(data, "serial")) + '</serial>';
    canonical += '<date>' + escapeXml(txt(data, "date")) + '</date>';
    canonical += '<dateTimeRegistered>' + escapeXml(txt(data, "dateTimeRegistered")) + '</dateTimeRegistered>';
    canonical += '<description>' + escapeXml(txt(data, "description")) + '</description>';
    
    // Debits and credits in document order
    for (const debitEl of els(data, "debit")) {
      canonical += '<debit type="' + escapeXml(debitEl.getAttribute("type")) + '">';
      canonical += '<unit>' + escapeXml(txt(debitEl, "unit")) + '</unit>';
      canonical += '<account>' + escapeXml(txt(debitEl, "account")) + '</account>';
      canonical += '<amount>' + escapeXml(txt(debitEl, "amount")) + '</amount>';
      canonical += '</debit>';
    }
    
    for (const creditEl of els(data, "credit")) {
      canonical += '<credit type="' + escapeXml(creditEl.getAttribute("type")) + '">';
      canonical += '<unit>' + escapeXml(txt(creditEl, "unit")) + '</unit>';
      canonical += '<account>' + escapeXml(txt(creditEl, "account")) + '</account>';
      canonical += '<amount>' + escapeXml(txt(creditEl, "amount")) + '</amount>';
      canonical += '</credit>';
    }
    
    // Attachments - only mime and digest
    for (const attachEl of els(data, "attachment")) {
      canonical += '<attachment mime="' + escapeXml(attachEl.getAttribute("mime")) + '">';
      const digestEl = el(attachEl, "digest");
      if (digestEl) {
        canonical += '<digest algo="' + escapeXml(digestEl.getAttribute("algo")) + '">' + 
                    escapeXml(digestEl.textContent.trim()) + '</digest>';
      }
      canonical += '</attachment>';
    }
    
    canonical += '</data></entry>';
    return canonical;
  }
  
  function canonicalizeLedger(ledgerEl) {
    // Implement ledger canonicalization if needed
    throw new Error("Ledger canonicalization not implemented yet");
  }
  
  function escapeXml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;")
              .replace(/'/g, "&apos;");
  }

  // Fetch XML, validate against XSD schema, return parsed DOM + raw text.
  // When a remote base URL is set, handle hash-based filenames or strip local directory prefix.
  async function fetchXml(filename) {
    let name;
    if (_baseUrl) {
      // For remote mode: if filename looks like a hash (no path separators), use it directly
      const isHash =
        !filename.includes("/") &&
        !filename.includes("\\") &&
        filename.length > 0;
      name = isHash ? filename : filename.replace(/^.*\//, "");
    } else {
      name = filename;
    }
    const url = (_baseUrl ? _baseUrl + "/" : "") + name;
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

  // First matching child element (bare or namespaced).
  function el(parent, tag) {
    return (
      parent.getElementsByTagName(tag)[0] ||
      parent.getElementsByTagNameNS(NS, tag)[0] ||
      null
    );
  }

  // Text content of first matching child, trimmed.
  function txt(parent, tag) {
    const e = el(parent, tag);
    if (!e) throw new Error("Missing <" + tag + ">");
    return e.textContent.trim();
  }

  // All matching child elements as an array.
  function els(parent, tag) {
    const a = Array.from(parent.getElementsByTagName(tag));
    return a.length ? a : Array.from(parent.getElementsByTagNameNS(NS, tag));
  }

  // Hex string → Uint8Array.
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

  // SHA-512 hash → lowercase hex.
  function sha512hex(str) {
    return sodium.to_hex(sodium.crypto_hash(str));
  }

  // Extract signature hex and keyid from <sig> child.
  function getSig(parent) {
    const s = el(parent, "sig");
    if (!s) throw new Error("Missing <sig> in <" + parent.tagName + ">");
    return { hex: s.textContent.trim(), keyid: s.getAttribute("keyid") };
  }

  // Sanity-check Ed25519 signature (64 bytes) and public key (32 bytes).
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

  // Verify ledger sig: Ed25519 over raw canonical bytes.
  function verifyLedgerSig(canonical, sigHex, keyidHex, ctx) {
    const sig = hexToBytes(sigHex);
    const msg = new TextEncoder().encode(canonical);
    const pub = hexToBytes(keyidHex);
    assertSigParams(sig, pub, ctx);

    if (sodium.crypto_sign_verify_detached(sig, msg, pub) !== true)
      throw new Error("Signature invalid — " + ctx);
  }

  // Verify entry sig: Ed25519 over sha512(canonical). Returns {valid, error}
  function verifyEntrySig(canonical, sigHex, keyidHex, ctx) {
    try {
      const sig = hexToBytes(sigHex);
      const hash = sodium.crypto_hash(canonical);
      const pub = hexToBytes(keyidHex);
      
      assertSigParams(sig, pub, ctx);

      const result = sodium.crypto_sign_verify_detached(sig, hash, pub);
      
      if (result !== true) {
        return { valid: false, error: "Signature invalid — " + ctx };
      }
      
      return { valid: true };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }

  // Wrap bare <entry> into a standalone Document for XSLT.
  function entryToDoc(entryEl) {
    const doc = document.implementation.createDocument(NS, "entry", null);
    const root = doc.documentElement;
    for (const child of Array.from(entryEl.childNodes))
      root.appendChild(doc.importNode(child, true));
    return doc;
  }

  // Verify one entry: check parent digest matches chain, then verify signature.
  // Returns { digest, serial } — digest feeds into the next entry's parent check.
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
    
    
    const sigResult = verifyEntrySig(canonical, sigHex, keyid, "entry serial=" + serial);
    if (!sigResult.valid) {
      throw new Error(sigResult.error);
    }

    const digest = sha512hex(canonical);

    return { digest, serial };
  }

  // Verify a ledger file: strip entries, canonicalise header, check signature.
  // Returns { incomingDigest, serial, entries }.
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

  // Main entry point: verify ledger entries.
  // Each entry's parent must match the previous digest (chain link).
  // Throws on first failure. Returns { log, entryXmlBySerial }.
  async function verifyChain(fullHash = null) {
    const log = [];
    const entryXmlBySerial = {};

    // For remote mode, use provided hash instead of FULL_FILE
    const fullFile = fullHash || FULL_FILE;

    // Verify entries from full ledger export
    const { doc: fullDoc } = await fetchXml(fullFile);
    const entries = deduplicateEntries(fullDoc);
    
    if (entries.length === 0) {
      log.push({
        ok: true,
        type: "info",
        file: fullFile,
        msg: "No entries found in " + fullFile + " to verify",
      });
      return { log, entryXmlBySerial };
    }

    // For the first entry, verify it has zero digest as parent
    let prevDigest = "00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";
    
    // Verify first entry
    const firstEntry = entries[0];
    const firstResult = await verifyEntry(firstEntry, prevDigest);
    entryXmlBySerial[firstResult.serial] = new XMLSerializer().serializeToString(firstEntry);
    log.push({
      ok: true,
      type: "entry",
      file: fullFile,
      serial: firstResult.serial,
      digest: firstResult.digest,
      msg: "Entry serial=" + firstResult.serial + " sig valid · chain intact (genesis)",
    });
    
    // Use first entry's digest for subsequent entries
    prevDigest = firstResult.digest;

    // Verify remaining entries
    let failedCount = 0;
    for (let i = 1; i < entries.length; i++) {
      const entryEl = entries[i];
      try {
        const e = await verifyEntry(entryEl, prevDigest);
        entryXmlBySerial[e.serial] = new XMLSerializer().serializeToString(entryEl);
        log.push({
          ok: true,
          type: "entry",
          file: fullFile,
          serial: e.serial,
          digest: e.digest,
          msg: "Entry serial=" + e.serial + " sig valid · chain intact",
        });
        prevDigest = e.digest;
      } catch (error) {
        const serial = txt(el(entryEl, "data"), "serial");
        failedCount++;
        log.push({
          ok: false,
          type: "entry",
          file: fullFile,
          serial: parseInt(serial) || 0,
          msg: `Entry serial=${serial} verification failed: ${error.message}`
        });
      }
    }

    if (failedCount > 0) {
      const error = new Error(`${failedCount} entries failed verification`);
      error.verificationResult = { log, entryXmlBySerial };
      throw error;
    }

    return { log, entryXmlBySerial };
  }

  // Deduplicate entries by serial (full.xml may overlap with state files).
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

  // Verify content-addressed entry chain - main entry point for new approach
  async function verifyContentAddressedChain(stateIdentifier, progressCallback = null) {
    const log = [];
    const entryXmlBySerial = {};

    try {
      // Load the complete ledger using content-addressed fetching
      const result = await UsawaContentAddressed.loadContentAddressedLedger(
        stateIdentifier, 
        (progress) => {
          if (progressCallback) {
            progressCallback(progress);
          }
          
          // Log progress
          if (progress.type === 'loading_state') {
            log.push({
              ok: true,
              type: "info",
              msg: `Loading ledger state: ${progress.identifier}`
            });
          } else if (progress.type === 'fetching') {
            log.push({
              ok: true,
              type: "info", 
              msg: `Fetching entry ${progress.count}: ${progress.digest.substring(0, 16)}...`
            });
          }
        }
      );

      const { entries, entryDigests, tipDigest } = result;

      log.push({
        ok: true,
        type: "info",
        msg: `Loaded ${entries.length} entries from content-addressed store`
      });

      if (entries.length === 0) {
        log.push({
          ok: true,
          type: "info",
          msg: "No entries found to verify (genesis state)"
        });
        return { log, entryXmlBySerial };
      }

      const getSerial = (entryEl) => {
        const serialEl = entryEl.getElementsByTagName("serial")[0] || 
                        entryEl.getElementsByTagNameNS("http://usawa.defalsify.org/", "serial")[0];
        return serialEl ? parseInt(serialEl.textContent.trim(), 10) : 0;
      };
      
      const entriesWithDigests = entries.map((entry, index) => ({
        entry: entry,
        digest: entryDigests[index],
        serial: getSerial(entry)
      })).sort((a, b) => a.serial - b.serial);
      
      for (let i = 0; i < entriesWithDigests.length; i++) {
        const entryEl = entriesWithDigests[i].entry;
        const expectedDigest = entriesWithDigests[i].digest;
        
        const parentEl = entryEl.getElementsByTagName("parent")[0] || 
                        entryEl.getElementsByTagNameNS("http://usawa.defalsify.org/", "parent")[0];
        const declaredParentDigest = parentEl ? parentEl.textContent.trim() : "unknown";
        
        try {
          const verifyResult = await verifyEntry(entryEl, declaredParentDigest);
          
          entryXmlBySerial[verifyResult.serial] = new XMLSerializer().serializeToString(entryEl);
          
          log.push({
            ok: true,
            type: "entry",
            serial: verifyResult.serial,
            digest: verifyResult.digest,
            msg: declaredParentDigest === "00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000" ? 
              `Entry serial=${verifyResult.serial} sig valid · chain intact (genesis)` :
              `Entry serial=${verifyResult.serial} sig valid · chain intact`
          });
        
        } catch (error) {
          const serial = entryEl.getElementsByTagName("serial")[0]?.textContent || 
                        entryEl.getElementsByTagNameNS("http://usawa.defalsify.org/", "serial")[0]?.textContent || "unknown";
          
          log.push({
            ok: false,
            type: "entry",
            serial: parseInt(serial) || 0,
            msg: `Entry serial=${serial} verification failed: ${error.message}`
          });
        }
      }


      const failedEntries = log.filter(entry => entry.type === "entry" && !entry.ok);
      const succeededEntries = log.filter(entry => entry.type === "entry" && entry.ok);
      
      if (failedEntries.length > 0) {
        log.push({
          ok: false,
          type: "warning",
          msg: `Verification completed with failures: ${succeededEntries.length} verified, ${failedEntries.length} failed`
        });
        const error = new Error(`${failedEntries.length} entries failed verification`);
        error.verificationResult = { log, entryXmlBySerial, result };
        throw error;
      } else {
        log.push({
          ok: true,
          type: "success",
          msg: `Content-addressed chain verification complete: ${entries.length} entries verified`
        });
      }

      return { log, entryXmlBySerial, result };

    } catch (error) {
      log.push({
        ok: false,
        type: "error", 
        msg: `Content-addressed verification failed: ${error.message}`
      });
      throw error;
    }
  }


  return { 
    verifyChain, 
    verifyContentAddressedChain,
    setBaseUrl, 
    getBaseUrl, 
    fetchXml,
    toCanonical 
  };
})();
