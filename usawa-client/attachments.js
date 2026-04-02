const UsawaAttachments = (() => {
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
  
  async function fetchAttachmentContent(attachment) {
    const { digest } = attachment;
    
    if (typeof RESOLVER_PATH !== 'undefined') {
      const response = await fetch(RESOLVER_PATH + digest, { cache: 'no-store' });
      if (response.ok) {
        return await response.arrayBuffer();
      }
    }
    
    throw new Error(`Could not fetch attachment ${digest.substring(0, 16)}... from resolver path`);
  }
  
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
  
  function getResolvers() {
    if (typeof UsawaContentAddressed !== 'undefined' && UsawaContentAddressed.getAllResolvers) {
      return UsawaContentAddressed.getAllResolvers();
    }
    
    const resolvers = [];
    
    if (typeof RESOLVER_PATH !== 'undefined') {
      resolvers.push({
        algo: 'sha256',
        url: RESOLVER_PATH.endsWith('/') ? RESOLVER_PATH : RESOLVER_PATH + '/'
      });
    }
    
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