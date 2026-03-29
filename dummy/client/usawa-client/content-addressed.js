const UsawaContentAddressed = (() => {
  const NS = "http://usawa.defalsify.org/";
  const ZERO_DIGEST =
    "00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";

  const entryCache = new Map();
  const stateCache = new Map();
  async function fetchEntryByDigest(digest) {
    if (entryCache.has(digest)) {
      return entryCache.get(digest);
    }

    console.log(`Fetching entry: ${digest.substring(0, 16)}...`);

    const sources = [];
    const resolvers = getAllResolvers();
    for (const resolver of resolvers) {
      sources.push({
        url: resolver.url + digest,
        type: "resolver_metadata",
        description: `${resolver.algo} resolver (metadata) at ${resolver.url}`,
      });
    }

    sources.push({
      url: buildEntryUrl(digest),
      type: "direct",
      description: `Direct ${MODE} access`,
    });
    for (const source of sources) {
      try {
        console.log(`  Trying ${source.description}: ${source.url}`);

        const response = await fetch(source.url, { cache: "no-store" });
        if (!response.ok) {
          console.log(`  ✗ ${source.description}: HTTP ${response.status}`);
          continue;
        }

        const text = await response.text();

        const doc = new DOMParser().parseFromString(text, "application/xml");
        if (doc.querySelector("parsererror")) {
          console.log(`  ✗ ${source.description}: XML parse error`);
          continue;
        }

        const entryEl = doc.documentElement;

        if (entryEl.tagName !== "entry" && entryEl.localName !== "entry") {
          console.log(
            `  ✗ ${source.description}: Not an entry element (got ${entryEl.tagName})`,
          );
          continue;
        }

        entryCache.set(digest, entryEl);

        console.log(`  ✓ Entry fetched from ${source.description}`);
        return entryEl;
      } catch (error) {
        console.log(`  ✗ ${source.description}: ${error.message}`);
        continue;
      }
    }

    throw new Error(
      `Failed to fetch entry ${digest} from any source (tried ${sources.length} sources)`,
    );
  }

  async function fetchLedgerState(identifier) {
    if (stateCache.has(identifier)) {
      return stateCache.get(identifier);
    }

    const url = buildStateUrl(identifier);
    console.log(`Fetching ledger state: ${identifier}`);

    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(
          `Failed to fetch ledger state ${identifier}: HTTP ${response.status}`,
        );
      }

      const text = await response.text();

      if (typeof UsawaSchema !== "undefined") {
        const v = UsawaSchema.validate(text);
        if (!v.valid) {
          throw new Error(
            `Ledger state ${identifier} schema errors: ${v.errors.join(", ")}`,
          );
        }
      }

      const doc = new DOMParser().parseFromString(text, "application/xml");
      if (doc.querySelector("parsererror")) {
        throw new Error(`XML parse error in ledger state ${identifier}`);
      }

      stateCache.set(identifier, doc);
      return doc;
    } catch (error) {
      console.error(`Failed to fetch ledger state ${identifier}:`, error);
      throw error;
    }
  }

  function getAllResolvers() {
    const resolvers = [];

    if (typeof RESOLVER_PATH !== "undefined") {
      resolvers.push({
        algo: "sha256",
        url: RESOLVER_PATH.endsWith("/") ? RESOLVER_PATH : RESOLVER_PATH + "/",
      });
    }

    const cache = typeof UsawaApp !== "undefined" ? UsawaApp.cache : null;
    if (cache && cache.doc) {
      const resolverEls = cache.doc.getElementsByTagName("resolver");
      for (const el of resolverEls) {
        const algo = el.getAttribute("algo") || "sha256";
        const proto = el.getAttribute("proto") || "https";
        const endpoint = el.textContent.trim();

        if (endpoint) {
          resolvers.push({
            algo,
            url: `${proto}://${endpoint}${endpoint.endsWith("/") ? "" : "/"}`,
          });
        }
      }
    }

    return resolvers;
  }

  function buildEntryUrl(digest) {
    return `${RESOLVER_PATH}${digest}`;
  }

  function buildStateUrl(identifier) {
    return identifier;
  }

  function getCurrentChainTip(ledgerDoc) {
    const incoming =
      ledgerDoc.getElementsByTagName("incoming")[0] ||
      ledgerDoc.getElementsByTagNameNS(NS, "incoming")[0];

    if (!incoming) {
      throw new Error("No <incoming> element found in ledger state");
    }

    const digestEl =
      incoming.getElementsByTagName("digest")[0] ||
      incoming.getElementsByTagNameNS(NS, "digest")[0];

    if (!digestEl) {
      throw new Error("No <digest> element found in <incoming>");
    }

    return digestEl.textContent.trim();
  }

  function getParentDigest(entryEl) {
    const data =
      entryEl.getElementsByTagName("data")[0] ||
      entryEl.getElementsByTagNameNS(NS, "data")[0];

    if (!data) {
      throw new Error("No <data> element found in entry");
    }

    const parentEl =
      data.getElementsByTagName("parent")[0] ||
      data.getElementsByTagNameNS(NS, "parent")[0];

    if (!parentEl) {
      throw new Error("No <parent> element found in entry data");
    }

    return parentEl.textContent.trim();
  }

  function getEntrySerial(entryEl) {
    const data =
      entryEl.getElementsByTagName("data")[0] ||
      entryEl.getElementsByTagNameNS(NS, "data")[0];

    if (!data) {
      throw new Error("No <data> element found in entry");
    }

    const serialEl =
      data.getElementsByTagName("serial")[0] ||
      data.getElementsByTagNameNS(NS, "serial")[0];

    if (!serialEl) {
      throw new Error("No <serial> element found in entry data");
    }

    return parseInt(serialEl.textContent.trim(), 10);
  }

  async function fetchEntryChain(tipDigest, progressCallback = null) {
    const entries = [];
    const entryDigests = [];
    let currentDigest = tipDigest;
    let fetchCount = 0;

    console.log(
      `Starting chain fetch from tip: ${tipDigest.substring(0, 16)}...`,
    );

    while (currentDigest !== ZERO_DIGEST) {
      if (progressCallback) {
        progressCallback({
          type: "fetching",
          digest: currentDigest,
          count: fetchCount + 1,
        });
      }

      const entryEl = await fetchEntryByDigest(currentDigest);
      entries.unshift(entryEl); // Add to beginning for forward order
      entryDigests.unshift(currentDigest);

      currentDigest = getParentDigest(entryEl);
      fetchCount++;

      console.log(
        `Fetched entry ${getEntrySerial(entryEl)}, parent: ${currentDigest.substring(0, 16)}...`,
      );

      if (fetchCount > 10000) {
        throw new Error(
          "Chain traversal exceeded safety limit (10000 entries)",
        );
      }
    }

    console.log(`Fetched complete chain: ${entries.length} entries`);

    return {
      entries,
      entryDigests,
      count: entries.length,
    };
  }

  async function discoverLedgerTip(progressCallback = null) {
    if (progressCallback) {
      progressCallback({
        type: "discovering_tip",
        message: "Starting tip discovery through sequential scanning",
      });
    }

    let highestSerial = 0;
    let tipDigest = ZERO_DIGEST;
    let scanCount = 0;
    const maxScans = 1000; // Safety limit

    console.log("Starting sequential tip discovery...");

    for (let serial = 1; serial <= maxScans; serial++) {
      try {
        if (progressCallback && serial % 10 === 0) {
          progressCallback({
            type: "scanning_serial",
            serial,
            highestFound: highestSerial,
          });
        }

        const entry = await findEntryBySerial(serial);
        if (entry) {
          const entryDigest = await computeEntryDigest(entry);
          highestSerial = serial;
          tipDigest = entryDigest;
          scanCount++;
          console.log(
            `Found entry ${serial}: ${entryDigest.substring(0, 16)}...`,
          );
        } else {
          if (highestSerial > 0) {
            break;
          }
        }
      } catch (error) {
        if (highestSerial > 0 && serial > highestSerial + 10) {
          break;
        }
      }
    }

    console.log(
      `Tip discovery complete: found ${scanCount} entries, highest serial: ${highestSerial}`,
    );

    if (progressCallback) {
      progressCallback({
        type: "tip_discovered",
        tipDigest,
        highestSerial,
        entriesFound: scanCount,
      });
    }

    return {
      tipDigest,
      highestSerial,
      entriesFound: scanCount,
    };
  }

  async function discoverTipByDirectoryScan(progressCallback = null) {
    if (progressCallback) {
      progressCallback({
        type: "discovering_tip",
        message: "Scanning content-addressed directory for highest serial",
      });
    }

    console.log("Scanning content-addressed directory to find tip...");

    let highestSerial = 0;
    let tipDigest = ZERO_DIGEST;
    let scannedCount = 0;

    const files = await getContentStoreFiles();

    for (const filename of files) {
      if (filename.includes(".xml") || filename.length !== 128) {
        continue;
      }

      try {
        console.log(`  Scanning entry: ${filename.substring(0, 16)}...`);

        const entryEl = await fetchEntryByDigest(filename);
        const serial = getEntrySerial(entryEl);

        scannedCount++;

        if (serial > highestSerial) {
          highestSerial = serial;
          tipDigest = filename;
          console.log(
            `  ✓ New tip found: serial ${serial}, digest ${tipDigest.substring(0, 16)}...`,
          );
        }

        if (progressCallback) {
          progressCallback({
            type: "scanning_entry",
            filename: filename.substring(0, 16) + "...",
            serial,
            currentHighest: highestSerial,
            scanned: scannedCount,
          });
        }
      } catch (error) {
        console.log(
          `  ✗ Failed to scan ${filename.substring(0, 16)}...: ${error.message}`,
        );
        continue;
      }
    }

    console.log(
      `Directory scan complete: found tip with serial ${highestSerial}, scanned ${scannedCount} entries`,
    );

    if (progressCallback) {
      progressCallback({
        type: "tip_discovered",
        tipDigest,
        highestSerial,
        entriesScanned: scannedCount,
      });
    }

    if (tipDigest === ZERO_DIGEST) {
      throw new Error("No entries found in content-addressed directory");
    }

    return {
      tipDigest,
      highestSerial,
      entriesScanned: scannedCount,
    };
  }

  async function getContentStoreFiles() {
    try {
      const response = await fetch(RESOLVER_PATH, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Failed to list directory: HTTP ${response.status}`);
      }

      const html = await response.text();

      const filenames = [];
      const linkRegex = /<a href="([^"]+)">([^<]+)<\/a>/g;
      let match;

      while ((match = linkRegex.exec(html)) !== null) {
        const filename = match[1];
        if (
          filename !== "../" &&
          filename !== "./" &&
          !filename.endsWith("/")
        ) {
          filenames.push(filename);
        }
      }

      return filenames;
    } catch (error) {
      console.error("Failed to get content store file list:", error);
      throw new Error(`Cannot scan content store directory: ${error.message}`);
    }
  }

  function isLedgerState(xmlDoc, text = null) {
    const root = xmlDoc.documentElement;

    if (root.tagName !== "ledger" && root.localName !== "ledger") {
      return false;
    }

    const hasIncoming =
      root.getElementsByTagName("incoming").length > 0 ||
      root.getElementsByTagNameNS(NS, "incoming").length > 0;

    const entryElements = Array.from(root.getElementsByTagName("entry")).concat(
      Array.from(root.getElementsByTagNameNS(NS, "entry")),
    );

    const hasEntries = entryElements.length > 0;
    const isSmallFile = text && text.length < 10000; // State files are typically small

    const isState = hasIncoming && !hasEntries;
    const isLikelyState = hasIncoming && !hasEntries && isSmallFile;

    if (hasIncoming && !hasEntries) {
      const incoming =
        root.getElementsByTagName("incoming")[0] ||
        root.getElementsByTagNameNS(NS, "incoming")[0];
      const digestEl =
        incoming.getElementsByTagName("digest")[0] ||
        incoming.getElementsByTagNameNS(NS, "digest")[0];

      return digestEl && digestEl.textContent.trim().length > 0;
    }

    return false;
  }

  function getStateEndpoints() {
    const endpoints = [];

    if (typeof STATE_ENDPOINTS !== "undefined") {
      for (const endpointUrl of STATE_ENDPOINTS) {
        endpoints.push({
          url: endpointUrl.endsWith("/") ? endpointUrl : endpointUrl + "/",
          type: "state_endpoint",
        });
      }
    }

    return endpoints;
  }

  async function loadContentAddressedLedger(
    stateIdentifier = null,
    progressCallback = null,
  ) {
    try {
      const tipInfo = await discoverTipByDirectoryScan(progressCallback);
      const { tipDigest, highestSerial } = tipInfo;

      console.log(
        `Tip discovery complete: serial ${highestSerial}, digest: ${tipDigest.substring(0, 16)}...`,
      );

      let entries = [];
      let entryDigests = [];

      if (tipDigest !== ZERO_DIGEST) {
        const chainResult = await fetchEntryChain(tipDigest, progressCallback);
        entries = chainResult.entries;
        entryDigests = chainResult.entryDigests;
      }

      const stateDoc = createMinimalLedgerState(tipDigest, highestSerial);

      const completeLedger = constructCompleteLedger(stateDoc, entries);

      if (progressCallback) {
        progressCallback({
          type: "complete",
          entryCount: entries.length,
          tipDigest: tipDigest,
          highestSerial: highestSerial,
        });
      }

      return {
        doc: completeLedger,
        text: new XMLSerializer().serializeToString(completeLedger),
        stateDoc,
        entries,
        entryDigests,
        tipDigest,
        discoveredTip: tipInfo,
      };
    } catch (error) {
      console.error("Failed to load content-addressed ledger:", error);
      throw error;
    }
  }

  async function loadFromLedgerState(stateIdentifier, progressCallback = null) {
    if (progressCallback) {
      progressCallback({ type: "loading_state", identifier: stateIdentifier });
    }

    const stateDoc = await fetchLedgerState(stateIdentifier);
    const tipDigest = getCurrentChainTip(stateDoc);

    console.log(
      `Ledger state loaded, chain tip: ${tipDigest.substring(0, 16)}...`,
    );

    let entries = [];
    let entryDigests = [];

    if (tipDigest !== ZERO_DIGEST) {
      const chainResult = await fetchEntryChain(tipDigest, progressCallback);
      entries = chainResult.entries;
      entryDigests = chainResult.entryDigests;
    }

    const completeLedger = constructCompleteLedger(stateDoc, entries);

    if (progressCallback) {
      progressCallback({
        type: "complete",
        entryCount: entries.length,
        tipDigest: tipDigest,
      });
    }

    return {
      doc: completeLedger,
      text: new XMLSerializer().serializeToString(completeLedger),
      stateDoc,
      entries,
      entryDigests,
      tipDigest,
    };
  }

  async function loadFromTipDiscovery(progressCallback = null) {
    if (progressCallback) {
      progressCallback({
        type: "starting_discovery",
        message: "Starting ledger discovery",
      });
    }

    const tipInfo = await discoverLedgerTip(progressCallback);
    const { tipDigest, highestSerial } = tipInfo;

    console.log(
      `Tip discovery complete: serial ${highestSerial}, digest: ${tipDigest.substring(0, 16)}...`,
    );

    let entries = [];
    let entryDigests = [];

    if (tipDigest !== ZERO_DIGEST) {
      const chainResult = await fetchEntryChain(tipDigest, progressCallback);
      entries = chainResult.entries;
      entryDigests = chainResult.entryDigests;
    }

    const stateDoc = createMinimalLedgerState(tipDigest, highestSerial);

    const completeLedger = constructCompleteLedger(stateDoc, entries);

    if (progressCallback) {
      progressCallback({
        type: "complete",
        entryCount: entries.length,
        tipDigest: tipDigest,
        highestSerial: highestSerial,
      });
    }

    return {
      doc: completeLedger,
      text: new XMLSerializer().serializeToString(completeLedger),
      stateDoc,
      entries,
      entryDigests,
      tipDigest,
      discoveredTip: tipInfo,
    };
  }

  function createMinimalLedgerState(tipDigest, serial) {
    const doc = document.implementation.createDocument(
      "http://usawa.defalsify.org/",
      "ledger",
      null,
    );
    const root = doc.documentElement;
    root.setAttribute("version", "1");

    const topic = doc.createElement("topic");
    topic.textContent = "discovered-ledger-" + Date.now();
    root.appendChild(topic);

    const generated = doc.createElement("generated");
    generated.textContent = new Date().toISOString();
    root.appendChild(generated);

    const src = doc.createElement("src");
    src.textContent = "content-addressed-discovery";
    root.appendChild(src);

    const units = doc.createElement("units");
    units.setAttribute("base", "BTC");
    const unit = doc.createElement("unit");
    unit.setAttribute("sym", "BTC");
    const precision = doc.createElement("precision");
    precision.textContent = "2";
    unit.appendChild(precision);
    const exchange = doc.createElement("exchange");
    exchange.textContent = "1000000000";
    unit.appendChild(exchange);
    units.appendChild(unit);
    root.appendChild(units);

    const identity = doc.createElement("identity");
    identity.setAttribute("keyid", "discovered");
    identity.setAttribute("didtype", "usawa");
    root.appendChild(identity);

    const incoming = doc.createElement("incoming");
    incoming.setAttribute("serial", serial.toString());

    const real = doc.createElement("real");
    real.setAttribute("unit", "BTC");
    const asset = doc.createElement("asset");
    asset.textContent = "0";
    real.appendChild(asset);
    const liability = doc.createElement("liability");
    liability.textContent = "0";
    real.appendChild(liability);
    incoming.appendChild(real);

    const digest = doc.createElement("digest");
    digest.setAttribute("algo", "sha512");
    digest.textContent = tipDigest;
    incoming.appendChild(digest);

    const sig = doc.createElement("sig");
    sig.setAttribute("keyid", "discovered");
    sig.setAttribute("type", "ed25519");
    sig.textContent = "0".repeat(128);
    incoming.appendChild(sig);

    root.appendChild(incoming);

    return doc;
  }

  function constructCompleteLedger(stateDoc, entries) {
    const completeLedger = stateDoc.cloneNode(true);
    const root = completeLedger.documentElement;

    for (const entryEl of entries) {
      const importedEntry = completeLedger.importNode(entryEl, true);
      root.appendChild(importedEntry);
    }

    return completeLedger;
  }

  function clearCache() {
    entryCache.clear();
    stateCache.clear();
  }

  return {
    fetchEntryByDigest,
    fetchLedgerState,
    fetchEntryChain,
    loadContentAddressedLedger,
    loadFromLedgerState,
    loadFromTipDiscovery,
    discoverTipByDirectoryScan,
    discoverLedgerTip,
    getCurrentChainTip,
    getParentDigest,
    getEntrySerial,
    getAllResolvers,
    isLedgerState,
    clearCache,

    _entryCache: entryCache,
    _stateCache: stateCache,
  };
})();

window.UsawaContentAddressed = UsawaContentAddressed;
