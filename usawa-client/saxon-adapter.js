/**
 * SaxonJS 3 XSLT Adapter
 */

const XSLTAdapter = (() => {
  
  const stylesheetCache = new Map();
  
  async function loadStylesheet(sefPath) {
    if (stylesheetCache.has(sefPath)) {
      return stylesheetCache.get(sefPath);
    }
    
    try {
      const response = await fetch(sefPath);
      if (!response.ok) {
        throw new Error(`Failed to load stylesheet: ${sefPath}`);
      }
      
      const sef = await response.json();
      stylesheetCache.set(sefPath, sef);
      return sef;
    } catch (error) {
      throw new Error(`Error loading stylesheet ${sefPath}: ${error.message}`);
    }
  }
  
  async function transformToDocument(xmlDoc, stylesheetPath) {
    try {
      if (!window.SaxonJS || !window.SaxonJS.transform) {
        throw new Error('SaxonJS library not loaded');
      }
      
      let sourceText;
      if (typeof xmlDoc === 'string') {
        sourceText = xmlDoc;
      } else if (xmlDoc.documentElement) {
        sourceText = new XMLSerializer().serializeToString(xmlDoc);
      } else {
        throw new Error('Invalid XML input');
      }
      
      const result = await window.SaxonJS.transform({
        stylesheetLocation: stylesheetPath,
        sourceText: sourceText,
        destination: 'serialized'
      }, 'async');
      
      let output = null;
      if (result && typeof result === 'object') {
        output = result.principalResult || result.result || result.output || result;
      } else if (typeof result === 'string') {
        output = result;
      }
      
      if (output && typeof output === 'string') {
        return new DOMParser().parseFromString(output, 'application/xml');
      } else {
        throw new Error('Transform produced no result - got: ' + JSON.stringify(result));
      }
    } catch (error) {
      throw new Error(`XSLT transformation failed: ${error.message}`);
    }
  }
  
  class SaxonXSLTProcessor {
    constructor(stylesheetPath) {
      this.stylesheetPath = stylesheetPath;
    }
    
    async transformToDocument(xmlDoc) {
      return transformToDocument(xmlDoc, this.stylesheetPath);
    }
  }
  
  function createProcessor(stylesheetPath) {
    return new SaxonXSLTProcessor(stylesheetPath);
  }
  
  return {
    transformToDocument,
    createProcessor,
    loadStylesheet
  };
})();

// Make it globally available
window.XSLTAdapter = XSLTAdapter;