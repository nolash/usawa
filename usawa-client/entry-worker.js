// Entry fetcher worker
self.addEventListener('message', async function(e) {
  const { type, data, taskId } = e.data;
  
  try {
    switch (type) {
      case 'FETCH_ENTRY':
        await fetchEntry(data, taskId);
        break;
      case 'INIT_WORKER':
        await initWorker(data, taskId);
        break;
      default:
        throw new Error(`Unknown task type: ${type}`);
    }
  } catch (error) {
    self.postMessage({
      taskId,
      type: 'ERROR',
      error: error.message
    });
  }
});

async function initWorker(config, taskId) {
  // Import necessary functions or setup
  self.config = config;
  self.postMessage({
    taskId,
    type: 'INIT_COMPLETE'
  });
}

async function fetchEntry(data, taskId) {
  const { digest, sources, cacheData } = data;
  
  // Try each source until one succeeds
  for (const source of sources) {
    try {
      const response = await fetch(source.url + "?cb=" + Date.now(), { cache: "no-store" });
      if (!response.ok) continue;
      
      const text = await response.text();
      const parser = new DOMParser();
      const doc = parser.parseFromString(text, "application/xml");
      
      if (doc.querySelector("parsererror")) continue;
      
      const entryEl = doc.documentElement;
      if (entryEl.tagName !== "entry" && entryEl.localName !== "entry") continue;
      
      // Success - return the entry data
      self.postMessage({
        taskId,
        type: 'ENTRY_FETCHED',
        data: {
          digest,
          text,
          parentDigest: getParentDigest(entryEl)
        }
      });
      return;
    } catch (error) {
      continue;
    }
  }
  
  throw new Error(`Failed to fetch entry ${digest} from any source`);
}

function getParentDigest(entryEl) {
  const parentEl = entryEl.querySelector('parent') || entryEl.querySelector('[localName="parent"]');
  if (!parentEl) return "00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";
  return parentEl.textContent.trim();
}