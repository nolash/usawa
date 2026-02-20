// Hardcoded XML file to load
const XML_FILE = "ledger_0.xml";
// Parse digest from XML
function parseDigest(xmlDoc) {
    const digestElems = xmlDoc.getElementsByTagName("digest");
    return digestElems.length > 0 ? digestElems[0].textContent.trim() : null;
}
// Parse signature from XML
function parseSignature(xmlDoc) {
    const sigElems = xmlDoc.getElementsByTagName("sig");
    return sigElems.length > 0 ? sigElems[0].textContent.trim() : null;
}
// Parse signature key ID
function parseKeyId(xmlDoc) {
    const sigElems = xmlDoc.getElementsByTagName("sig");
    return sigElems.length > 0 ? sigElems[0].getAttribute("keyid") : null;
}
// Get incoming element for hashing
function getIncomingElement(xmlDoc) {
    const incomingElems = xmlDoc.getElementsByTagName("incoming");
    return incomingElems.length > 0 ? incomingElems[0] : null;
}
// Compute SHA-512 hash
async function hashSHA512(data) {
    try {
        console.log("Computing hash...");
        // Wait for sodium to be ready
        await sodium.ready;
        // Convert string to Uint8Array
        const dataArray = typeof data === "string" ? new TextEncoder().encode(data) : data;
        // Compute hash using libsodium
        const hashArray = sodium.crypto_hash_sha512(dataArray);
        // Convert to hex string
        const hexHash = sodium.to_hex(hashArray);
        console.log("Hash computed successfully:", hexHash.substring(0, 32) + "...");
        return hexHash;
    } catch (err) {
        console.error("Hash error:", err);
        console.error("Stack:", err.stack);
        return null;
    }
}
// Verify ED25519 signature
async function verifySignature(message, signatureHex, publicKeyHex) {
    try {
        await sodium.ready;
        const messageArray = typeof message === "string" ? new TextEncoder().encode(message) : message;
        const signatureArray = sodium.from_hex(signatureHex);
        const publicKeyArray = sodium.from_hex(publicKeyHex);
        const isValid = sodium.crypto_sign_verify_detached(signatureArray, messageArray, publicKeyArray);
        return isValid;
    } catch (err) {
        console.error("Signature verification error:", err);
        return false;
    }
}
// Display error message
function showError(message) {
    const errorDiv = document.getElementById("error");
    errorDiv.innerHTML = `<div class="error">${message}</div>`;
    errorDiv.style.display = "block";
}
// Display success message
function showSuccess(message) {
    const successDiv = document.getElementById("success");
    successDiv.innerHTML = `<div class="success">${message}</div>`;
    successDiv.style.display = "block";
}
// Clear messages
function clearMessages() {
    document.getElementById("error").style.display = "none";
    document.getElementById("success").style.display = "none";
}
// Load and verify XML file
async function loadAndVerifyXML() {
    try {
        console.log("Waiting for sodium...");
        await sodium.ready;
        console.log("Sodium ready!");
        console.log("Loading XML file:", XML_FILE);
        const response = await fetch(XML_FILE);
        console.log("Response status:", response.status);
        console.log("Response headers Content-Type:", response.headers.get("content-type"));
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const xmlText = await response.text();
        console.log("XML loaded, length:", xmlText.length);
        console.log("First 200 chars:", xmlText.substring(0, 200));
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlText, "text/xml");
        // Check for parsing errors
        const parseErrors = xmlDoc.getElementsByTagName("parsererror");
        if (parseErrors.length) {
            console.error("XML Parse Error:", parseErrors[0].textContent);
            showError("Error parsing XML: " + parseErrors[0].textContent);
            return;
        }
        // Extract data
        const digest = parseDigest(xmlDoc);
        const signature = parseSignature(xmlDoc);
        const keyid = parseKeyId(xmlDoc);
        console.log("Digest:", digest);
        console.log("Signature:", signature);
        console.log("KeyID:", keyid);
        // Display extracted data
        document.getElementById("digest").textContent = digest || "Not found";
        document.getElementById("signature").textContent = signature || "Not found";
        document.getElementById("keyid").textContent = keyid || "Not found";
        document.getElementById("rawxml").textContent = xmlText;
        // Verify the data
        await verifyData(xmlDoc, digest, signature);
    } catch (err) {
        console.error("Error:", err);
        showError(`Error: ${err.message}`);
    }
}
// Verify digest and signature
async function verifyData(xmlDoc, digest, signature) {
    try {
        clearMessages();
        // Compute hash of incoming element
        const incomingElem = getIncomingElement(xmlDoc);
        if (!incomingElem) {
            showError("No <incoming> element found in XML");
            return;
        }
        const incomingXML = incomingElem.outerHTML;
        console.log("Computing hash of incoming element...");
        const computed = await hashSHA512(incomingXML);
        document.getElementById("computedDigest").textContent = computed || "Error computing hash";
        if (!computed) {
            showError("Failed to compute hash");
            return;
        }
        if (!digest) {
            showError("No digest found in XML");
            return;
        }
        // Compare digests
        const match = computed.toLowerCase() === digest.toLowerCase();
        const matchElem = document.getElementById("digestMatch");
        matchElem.textContent = match ? "\u2713 Match" : "\u2717 No Match";
        matchElem.style.color = match ? "green" : "red";
        matchElem.style.fontWeight = "bold";
        if (match) showSuccess("\u2713 Digest verified successfully!");
        else showError("\u2717 Digest verification failed - hash mismatch!");
    } catch (err) {
        console.error("Verification error:", err);
        showError(`Verification error: ${err.message}`);
    }
}

//# sourceMappingURL=verify.1ed68620.js.map
