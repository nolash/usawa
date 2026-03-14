// Hardcoded XML file to load
const XML_FILE = "ledger_0.xml";

// Parse digest from XML
function parseDigest(xmlDoc) {
  const digestElem = xmlDoc.querySelector("digest");
  return digestElem ? digestElem.textContent : "Not found";
}

// Parse signature from XML
function parseSignature(xmlDoc) {
  const sigElem = xmlDoc.querySelector("sig");
  return sigElem ? sigElem.textContent : "Not found";
}

// Parse signature key ID
function parseKeyId(xmlDoc) {
  const sigElem = xmlDoc.querySelector("sig");
  return sigElem ? sigElem.getAttribute("keyid") : "Not found";
}

// Load and parse XML file
function loadXMLFile() {
  fetch(XML_FILE)
    .then((response) => response.text())
    .then((xmlText) => {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(xmlText, "text/xml");

      // Check for parsing errors
      if (xmlDoc.getElementsByTagName("parsererror").length) {
        showError("Error parsing XML");
        return;
      }

      // Display parsed data
      document.getElementById("digest").textContent = parseDigest(xmlDoc);
      document.getElementById("signature").textContent = parseSignature(xmlDoc);
      document.getElementById("keyid").textContent = parseKeyId(xmlDoc);
      document.getElementById("rawxml").textContent = xmlText;
    })
    .catch((err) => {
      showError(`Error loading file: ${err.message}`);
    });
}

// Display error message
function showError(message) {
  document.getElementById("error").innerHTML =
    `<div class="error">${message}</div>`;
}

// Auto-load on page load
window.onload = loadXMLFile;
