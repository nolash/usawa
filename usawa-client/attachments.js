// attachments.js — attachment download and content retrieval

const UsawaAttachments = (() => {
  
  // Create download button for attachment
  function createDownloadButton(attachment) {
    if (!attachment.digest) {
      const span = document.createElement('span');
      span.className = 'download-unavailable';
      span.textContent = 'No digest';
      return span;
    }
    
    const btn = document.createElement('button');
    btn.textContent = '⬇ Download';
    btn.className = 'download-btn';
    btn.onclick = () => downloadAttachment(attachment);
    return btn;
  }
  
  // Download attachment with proper filename
  async function downloadAttachment(attachment) {
    const { digest, filename, mime, uuid } = attachment;
    
    try {
      const content = await fetchAttachmentContent(attachment);
      const blob = new Blob([content], { type: mime || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || uuid || digest.slice(0, 16);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      alert('Download failed: ' + error.message);
    }
  }
  
  // Fetch attachment content from resolver path only
  async function fetchAttachmentContent(attachment) {
    const { digest, digestAlgo = 'sha512' } = attachment;
    
    // Only try RESOLVER_PATH (same as entries)
    if (typeof RESOLVER_PATH !== 'undefined') {
      const content = await tryFetchAndVerify(RESOLVER_PATH + digest, digest, digestAlgo);
      if (content) return content;
    }
    
    throw new Error(`Could not fetch attachment ${digest.substring(0, 16)}... from resolver path`);
  }
  
  // Try fetch URL and verify digest
  async function tryFetchAndVerify(url, expectedDigest, algo) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) return null;
      
      const content = await response.arrayBuffer();
      const computedDigest = await computeDigest(content, algo);
      
      if (computedDigest === expectedDigest) {
        return content;
      } else {
        console.warn(`Digest mismatch for ${url}: expected ${expectedDigest}, got ${computedDigest}`);
        return null;
      }
    } catch (error) {
      console.warn(`Failed to fetch ${url}: ${error.message}`);
      return null;
    }
  }
  
  // Get resolvers from config and ledger header (shared with content-addressed)
  function getResolvers() {
    // Use the shared resolver function from content-addressed module if available
    if (typeof UsawaContentAddressed !== 'undefined' && UsawaContentAddressed.getAllResolvers) {
      return UsawaContentAddressed.getAllResolvers();
    }
    
    // Fallback to local implementation
    const resolvers = [];
    
    // Add configured resolver path
    if (typeof RESOLVER_PATH !== 'undefined') {
      resolvers.push({
        algo: 'sha256', // All content uses sha256
        url: RESOLVER_PATH.endsWith('/') ? RESOLVER_PATH : RESOLVER_PATH + '/'
      });
    }
    
    // Add resolvers from ledger header
    const cache = UsawaApp.cache;
    if (cache && cache.doc) {
      const resolverEls = cache.doc.getElementsByTagName('resolver');
      for (const el of resolverEls) {
        const algo = el.getAttribute('algo') || 'sha256';
        const proto = el.getAttribute('proto') || 'https';
        const endpoint = el.textContent.trim();
        
        if (endpoint) {
          resolvers.push({
            algo,
            url: `${proto}://${endpoint}${endpoint.endsWith('/') ? '' : '/'}`
          });
        }
      }
    }
    
    return resolvers;
  }
  
  // Compute digest for verification
  async function computeDigest(content, algo = 'sha256') {
    const hashAlgo = algo.toUpperCase().replace('SHA', 'SHA-');
    const hashBuffer = await crypto.subtle.digest(hashAlgo, content);
    const hashArray = new Uint8Array(hashBuffer);
    return Array.from(hashArray).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  
  return {
    createDownloadButton,
    downloadAttachment,
    fetchAttachmentContent
  };
})();