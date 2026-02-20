const XML_FILE = "state_1.xml";
const XSLT_FILE = "remove-sig.xslt";

function parseDigest(xmlDoc) {
  const digestElem = xmlDoc.querySelector("digest");
  return digestElem ? digestElem.textContent.trim() : null;
}

function parseSignature(xmlDoc) {
  const sigElem = xmlDoc.querySelector("sig");
  return sigElem ? sigElem.textContent.trim() : null;
}

function parseKeyId(xmlDoc) {
  const sigElem = xmlDoc.querySelector("sig");
  return sigElem ? sigElem.getAttribute("keyid") : null;
}

// Canonicalize using XSLT (does everything: remove sig, strip whitespace)
async function canonicalizeXML(xmlDoc) {
  const xsltResponse = await fetch(XSLT_FILE);
  const xsltText = await xsltResponse.text();

  const xsltParser = new DOMParser();
  const xsltDoc = xsltParser.parseFromString(xsltText, "text/xml");

  const xsltProcessor = new XSLTProcessor();
  xsltProcessor.importStylesheet(xsltDoc);

  const incomingElem = xmlDoc.querySelector("incoming");
  if (!incomingElem) {
    throw new Error("No <incoming> element");
  }

  // Transform
  const resultDoc = xsltProcessor.transformToDocument(incomingElem);
  const serializer = new XMLSerializer();
  let canonical = serializer.serializeToString(resultDoc.documentElement);

  // Final cleanup: ensure no extra whitespace between tags
  canonical = canonical.replace(/>\s+</g, "><").trim();

  console.log("\n--- Canonical XML ---");
  console.log(canonical);
  console.log("\nLength:", canonical.length);
  console.log("Has <sig>:", canonical.includes("<sig"));

  return canonical;
}

// Hash canonical XML
async function computeDigest(canonicalXML) {
  await sodium.ready;

  const xmlBytes = new TextEncoder().encode(canonicalXML);
  const hashBytes = sodium.crypto_hash(xmlBytes);
  const digestHex = sodium.to_hex(hashBytes);

  console.log("\n--- Digest ---");
  console.log(digestHex);

  return digestHex;
}

// Verify signature
async function verifySignature(digestHex, signatureHex, publicKeyHex) {
  await sodium.ready;

  const digestBytes = sodium.from_hex(digestHex);
  const signatureBytes = sodium.from_hex(signatureHex);
  const publicKeyBytes = sodium.from_hex(publicKeyHex);

  console.log("\n--- Verify ---");
  console.log("Digest:", digestHex);
  console.log("Signature:", signatureHex);
  console.log("Public Key:", publicKeyHex);
  console.log("\nBytes:");
  console.log("- Digest:", digestBytes.length);
  console.log("- Signature:", signatureBytes.length);
  console.log("- Public key:", publicKeyBytes.length);

  const isValid = sodium.crypto_sign_verify_detached(
    signatureBytes,
    digestBytes,
    publicKeyBytes,
  );

  console.log("\nValid:", isValid);
  return isValid;
}

function showError(message) {
  document.getElementById("error").innerHTML =
    `<div class="error">${message}</div>`;
  document.getElementById("error").style.display = "block";
}

function showSuccess(message) {
  document.getElementById("success").innerHTML =
    `<div class="success">${message}</div>`;
  document.getElementById("success").style.display = "block";
}

function clearMessages() {
  document.getElementById("error").style.display = "none";
  document.getElementById("success").style.display = "none";
}

async function loadAndVerifyXML() {
  try {
    await sodium.ready;
    console.log("=== Loading ===");

    const response = await fetch(XML_FILE);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const xmlText = await response.text();
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, "text/xml");

    const parserError = xmlDoc.getElementsByTagName("parsererror");
    if (parserError.length > 0) {
      showError("XML parse error");
      return;
    }

    const expectedDigest = parseDigest(xmlDoc);
    const signature = parseSignature(xmlDoc);
    const publicKey = parseKeyId(xmlDoc);

    console.log("\n--- From XML ---");
    console.log("Digest:", expectedDigest);
    console.log("Signature:", signature);
    console.log("Public Key:", publicKey);

    document.getElementById("digest").textContent =
      expectedDigest || "Not found";
    document.getElementById("signature").textContent = signature || "Not found";
    document.getElementById("keyid").textContent = publicKey || "Not found";
    document.getElementById("rawxml").textContent = xmlText;

    console.log("\n" + "=".repeat(60));

    // Canonicalize (XSLT does: remove sig, strip whitespace)
    const canonical = await canonicalizeXML(xmlDoc);

    // Hash
    const computedDigest = await computeDigest(canonical);

    document.getElementById("computedDigest").textContent = computedDigest;

    // Compare
    console.log("\n--- Compare ---");
    console.log("Expected:", expectedDigest);
    console.log("Computed:", computedDigest);
    const match = expectedDigest.toLowerCase() === computedDigest.toLowerCase();

    const matchElem = document.getElementById("digestMatch");
    matchElem.textContent = match ? "✓" : "✗";
    matchElem.style.color = match ? "green" : "red";

    if (!match) {
      showError("✗ Digest mismatch");
      return;
    }

    // Verify
    const valid = await verifySignature(computedDigest, signature, publicKey);

    if (valid) {
      showSuccess("✓ Verified");
    } else {
      showError("✗ Invalid");
    }
  } catch (err) {
    console.error("Error:", err);
    showError(`Error: ${err.message}`);
  }
}
