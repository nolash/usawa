const UsawaAttachments = (() => {
  function createDownloadButton(attachment) {
    if (!attachment.digest) {
      const span = document.createElement("span");
      span.className = "download-unavailable";
      span.textContent = "No digest";
      return span;
    }

    const btn = document.createElement("button");
    btn.textContent = "⬇ Download";
    btn.className = "download-btn";
    btn.onclick = () => downloadAttachment(attachment);
    return btn;
  }

  async function downloadAttachment(attachment) {
    const { digest, filename, mime, uuid } = attachment;

    try {
      const content = await fetchAttachmentContent(attachment);
      let downloadContent = content;
      let downloadMime = mime || "application/octet-stream";
      let downloadFilename = filename || uuid || digest.slice(0, 16);

      if (mime === "application/cbor") {
        try {
          const jsonData = await convertCborToJson(content);
          downloadContent = new TextEncoder().encode(
            JSON.stringify(jsonData, null, 2),
          );
          downloadMime = "application/json";
          downloadFilename = downloadFilename.replace(/\.cbor$/i, ".json");
          if (!downloadFilename.endsWith(".json")) {
            downloadFilename += ".json";
          }
        } catch (cborError) {
          console.warn(
            "CBOR conversion failed, downloading as binary:",
            cborError,
          );
        }
      }

      const blob = new Blob([downloadContent], { type: downloadMime });
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = downloadFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      alert("Download failed: " + error.message);
    }
  }

  async function convertCborToJson(arrayBuffer) {
    try {
      if (typeof CBOR === 'undefined') {
        throw new Error('CBOR library not loaded');
      }
      return CBOR.decode(arrayBuffer);
    } catch (error) {
      console.error("CBOR decode error:", error.message);
      throw new Error("Failed to decode CBOR: " + error.message);
    }
  }


  async function fetchAttachmentContent(attachment) {
    const { digest } = attachment;

    if (typeof RESOLVER_PATH !== "undefined") {
      const response = await fetch(RESOLVER_PATH + digest, {
        cache: "no-store",
      });
      if (response.ok) {
        return await response.arrayBuffer();
      }
    }

    throw new Error(
      `Could not fetch attachment ${digest.substring(0, 16)}... from resolver path`,
    );
  }

  return {
    createDownloadButton,
    downloadAttachment,
    fetchAttachmentContent,
    convertCborToJson,
  };
})();
