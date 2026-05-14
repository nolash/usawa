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
      description: "Direct access",
    });
    for (const source of sources) {
      try {

        const response = await fetch(source.url + "?cb=" + Date.now(), { cache: "no-store" });
        if (!response.ok) {
          continue;
        }

        const text = await response.text();

        const doc = new DOMParser().parseFromString(text, "application/xml");
        if (doc.querySelector("parsererror")) {
          continue;
        }

        const entryEl = doc.documentElement;

        if (entryEl.tagName !== "entry" && entryEl.localName !== "entry") {
          continue;
        }

        entryCache.set(digest, entryEl);

        return entryEl;
      } catch (error) {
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
    const settings = typeof UsawaPerformanceSettings !== 'undefined' 
      ? UsawaPerformanceSettings.get() 
      : { enableWorkers: false, batchSize: 20 };

    if (settings.enableWorkers && typeof UsawaWorkerManager !== 'undefined') {
      return fetchEntryChainParallel(tipDigest, progressCallback);
    } else {
      return fetchEntryChainSequential(tipDigest, progressCallback);
    }
  }

  async function fetchEntryChainSequential(tipDigest, progressCallback = null) {
    const entries = [];
    const entryDigests = [];
    let currentDigest = tipDigest;
    let fetchCount = 0;

    while (currentDigest !== ZERO_DIGEST) {
      if (progressCallback) {
        progressCallback({
          type: "fetching",
          digest: currentDigest,
          count: fetchCount + 1,
        });
      }

      const entryEl = await fetchEntryByDigest(currentDigest);
      entries.unshift(entryEl);
      entryDigests.unshift(currentDigest);

      currentDigest = getParentDigest(entryEl);
      fetchCount++;

      if (fetchCount > 10000) {
        throw new Error("Chain traversal exceeded safety limit (10000 entries)");
      }
    }

    return { entries, entryDigests, count: entries.length };
  }

  async function fetchEntryChainParallel(tipDigest, progressCallback = null) {
    const settings = UsawaPerformanceSettings.get();
    const batchSize = settings.batchSize || 20;
    
    // First, discover the chain structure sequentially (faster than parallel for this)
    const chainDigests = [];
    let currentDigest = tipDigest;
    let discoveryCount = 0;

    if (progressCallback) {
      progressCallback({
        type: "discovering_chain",
        message: "Mapping entry chain structure..."
      });
    }

    // Quick chain discovery with minimal processing
    while (currentDigest !== ZERO_DIGEST && discoveryCount < 10000) {
      chainDigests.push(currentDigest);
      
      if (progressCallback && discoveryCount % 50 === 0) {
        progressCallback({
          type: "chain_discovery",
          count: discoveryCount + 1,
          digest: currentDigest
        });
      }

      // Fetch just to get parent digest - cache will help with parallel fetch
      const entryEl = await fetchEntryByDigest(currentDigest);
      currentDigest = getParentDigest(entryEl);
      discoveryCount++;
    }

    if (progressCallback) {
      progressCallback({
        type: "parallel_fetching",
        total: chainDigests.length,
        message: `Fetching ${chainDigests.length} entries in parallel...`
      });
    }

    // Now fetch all entries in parallel batches
    const entries = new Array(chainDigests.length);
    let completedCount = 0;

    for (let i = 0; i < chainDigests.length; i += batchSize) {
      const batch = chainDigests.slice(i, Math.min(i + batchSize, chainDigests.length));
      
      const batchPromises = batch.map(async (digest, batchIndex) => {
        const actualIndex = i + batchIndex;
        const entrySources = buildSourcesForDigest(digest);
        
        try {
          const result = await UsawaWorkerManager.fetchEntryParallel(digest, entrySources);
          const parser = new DOMParser();
          const doc = parser.parseFromString(result.text, "application/xml");
          entries[actualIndex] = doc.documentElement;
          
          completedCount++;
          if (progressCallback) {
            progressCallback({
              type: "parallel_progress",
              completed: completedCount,
              total: chainDigests.length,
              percent: Math.round((completedCount / chainDigests.length) * 100)
            });
          }
        } catch (error) {
          // Fallback to sequential fetch for failed entries
          entries[actualIndex] = await fetchEntryByDigest(digest);
          completedCount++;
        }
      });

      await Promise.all(batchPromises);
    }

    return {
      entries: entries.reverse(), // Reverse for forward chronological order
      entryDigests: chainDigests.reverse(),
      count: entries.length
    };
  }

  function buildSourcesForDigest(digest) {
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
      description: "Direct access",
    });
    
    return sources;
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

  async function getConfiguredTip(progressCallback = null) {
    // 1. Check query string for direct tip parameter
    const urlParams = new URLSearchParams(window.location.search);
    const queryTip = urlParams.get('tip');
    if (queryTip) {
      if (progressCallback) {
        progressCallback({
          type: "using_query_tip",
          tipDigest: queryTip,
        });
      }
      return {
        tipDigest: queryTip,
        source: "query_string",
      };
    }

    // 2. Use LEDGER_FILE as tip digest or fetch from ledger state
    if (typeof LEDGER_FILE !== "undefined" && LEDGER_FILE) {
      if (/^[a-f0-9]{128}$/i.test(LEDGER_FILE)) {
        if (progressCallback) {
          progressCallback({
            type: "using_direct_tip",
            tipDigest: LEDGER_FILE,
          });
        }
        return {
          tipDigest: LEDGER_FILE,
          source: "direct_hash",
        };
      }
      
      try {
        if (progressCallback) {
          progressCallback({
            type: "fetching_ledger_file",
            filename: LEDGER_FILE,
          });
        }

        const ledgerUrl = LEDGER_FILE;
        const response = await fetch(ledgerUrl, { cache: "no-store" });
        if (response.ok) {
          const text = await response.text();
          const doc = new DOMParser().parseFromString(text, "application/xml");
          
          if (!doc.querySelector("parsererror")) {
            const tipDigest = getCurrentChainTip(doc);
            
            if (progressCallback) {
              progressCallback({
                type: "using_ledger_file_tip",
                tipDigest: tipDigest,
                filename: LEDGER_FILE,
              });
            }

            return {
              tipDigest: tipDigest,
              source: "ledger_file",
              filename: LEDGER_FILE,
            };
          }
        }
      } catch (error) {
        if (progressCallback) {
          progressCallback({
            type: "ledger_file_failed",
            filename: LEDGER_FILE,
            error: error.message,
          });
        }
      }
    }

    throw new Error("No tip source available: no query string and ledger file failed");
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
      const tipInfo = await getConfiguredTip(progressCallback);
      const { tipDigest } = tipInfo;

      if (progressCallback) {
        progressCallback({
          type: "loading_configured_ledger",
          tipDigest: tipDigest,
        });
      }

      const url = buildEntryUrl(tipDigest);
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Failed to fetch configured ledger: HTTP ${response.status}`);
      }

      const text = await response.text();
      const doc = new DOMParser().parseFromString(text, "application/xml");
      if (doc.querySelector("parsererror")) {
        throw new Error("XML parse error in configured ledger");
      }

      const root = doc.documentElement;
      if (root.tagName === "ledger" || root.localName === "ledger") {
        if (progressCallback) {
          progressCallback({
            type: "complete",
            entryCount: doc.getElementsByTagName("entry").length,
            tipDigest: tipDigest,
          });
        }

        return {
          doc: doc,
          text: text,
          tipDigest,
          configuredTip: tipInfo,
          isCompleteLedger: true,
        };
      } else {
        let entries = [];
        let entryDigests = [];

        if (tipDigest !== ZERO_DIGEST) {
          const chainResult = await fetchEntryChain(tipDigest, progressCallback);
          entries = chainResult.entries;
          entryDigests = chainResult.entryDigests;
        }

        const highestSerial = entries.length > 0 ? 
          Math.max(...entries.map(entry => getEntrySerial(entry))) : 0;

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
          configuredTip: tipInfo,
          isCompleteLedger: false,
        };
      }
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

    const topic = doc.createElementNS("http://usawa.defalsify.org/", "topic");
    topic.textContent = "discovered-ledger-" + Date.now();
    root.appendChild(topic);

    const generated = doc.createElementNS("http://usawa.defalsify.org/", "generated");
    generated.textContent = new Date().toISOString();
    root.appendChild(generated);

    const src = doc.createElementNS("http://usawa.defalsify.org/", "src");
    src.textContent = "content-addressed-discovery";
    root.appendChild(src);

    const units = doc.createElementNS("http://usawa.defalsify.org/", "units");
    units.setAttribute("base", "BTC");
    const unit = doc.createElementNS("http://usawa.defalsify.org/", "unit");
    unit.setAttribute("sym", "BTC");
    const precision = doc.createElementNS("http://usawa.defalsify.org/", "precision");
    precision.textContent = "2";
    unit.appendChild(precision);
    const exchange = doc.createElementNS("http://usawa.defalsify.org/", "exchange");
    exchange.textContent = "1000000000";
    unit.appendChild(exchange);
    units.appendChild(unit);
    root.appendChild(units);

    const identity = doc.createElementNS("http://usawa.defalsify.org/", "identity");
    identity.setAttribute("keyid", "discovered");
    identity.setAttribute("didtype", "usawa");
    root.appendChild(identity);

    const incoming = doc.createElementNS("http://usawa.defalsify.org/", "incoming");
    incoming.setAttribute("serial", serial.toString());

    const real = doc.createElementNS("http://usawa.defalsify.org/", "real");
    real.setAttribute("unit", "BTC");
    const asset = doc.createElementNS("http://usawa.defalsify.org/", "asset");
    asset.textContent = "0";
    real.appendChild(asset);
    const liability = doc.createElementNS("http://usawa.defalsify.org/", "liability");
    liability.textContent = "0";
    real.appendChild(liability);
    incoming.appendChild(real);

    const digest = doc.createElementNS("http://usawa.defalsify.org/", "digest");
    digest.setAttribute("algo", "sha512");
    digest.textContent = tipDigest;
    incoming.appendChild(digest);

    const sig = doc.createElementNS("http://usawa.defalsify.org/", "sig");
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
    getConfiguredTip,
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
