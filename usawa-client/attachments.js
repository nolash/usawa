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
      const bytes = new Uint8Array(arrayBuffer);
      console.log("CBOR bytes length:", bytes.length);
      console.log(
        "First 10 bytes:",
        Array.from(bytes.slice(0, 10))
          .map((b) => "0x" + b.toString(16).padStart(2, "0"))
          .join(" "),
      );
      return decodeCbor(bytes);
    } catch (error) {
      console.error(
        "CBOR decode error at position:",
        error.position || "unknown",
      );
      console.error("Error details:", error.message);
      throw new Error("Failed to decode CBOR: " + error.message);
    }
  }

  function decodeCbor(bytes) {
    let offset = 0;

    function readByte() {
      if (offset >= bytes.length) {
        const error = new Error("Unexpected end of CBOR data");
        error.position = offset;
        throw error;
      }
      return bytes[offset++];
    }

    function readBytes(count) {
      if (offset + count > bytes.length)
        throw new Error("Unexpected end of CBOR data");
      const result = bytes.slice(offset, offset + count);
      offset += count;
      return result;
    }

    function readUint(bytes) {
      let result = 0;
      for (let i = 0; i < bytes.length; i++) {
        result = result * 256 + bytes[i];
      }
      return result;
    }

    function decode() {
      const startOffset = offset;
      const byte = readByte();
      const majorType = byte >> 5;
      const additionalInfo = byte & 0x1f;

      try {
        let length;
        if (additionalInfo < 24) {
          length = additionalInfo;
        } else if (additionalInfo === 24) {
          length = readByte();
        } else if (additionalInfo === 25) {
          length = readUint(readBytes(2));
        } else if (additionalInfo === 26) {
          length = readUint(readBytes(4));
        } else if (additionalInfo === 27) {
          length = readUint(readBytes(8));
        } else if (additionalInfo === 28) {
          if (majorType === 7) {
            // Simple value - don't read as length
            length = 28;
          } else {
            length = readByte();
          }
        } else if (additionalInfo === 29) {
          if (majorType === 7) {
            // Simple value - don't read as length
            length = 29;
          } else {
            length = readUint(readBytes(2));
          }
        } else if (additionalInfo === 30) {
          if (majorType === 7) {
            // Simple value - don't read as length
            length = 30;
          } else {
            length = readUint(readBytes(4));
          }
        } else if (additionalInfo === 31) {
          if (
            majorType === 2 ||
            majorType === 3 ||
            majorType === 4 ||
            majorType === 5
          ) {
            length = -1;
          } else {
            throw new Error(
              "Invalid indefinite length for major type: " + majorType,
            );
          }
        } else {
          throw new Error("Unsupported additional info: " + additionalInfo);
        }

        switch (majorType) {
          case 0:
            return length;
          case 1:
            return -1 - length;
          case 2:
            if (length === -1) {
              const chunks = [];
              while (true) {
                const nextByte = bytes[offset];
                if (nextByte === 0xff) {
                  readByte();
                  break;
                }
                chunks.push(readBytes(decode()));
              }
              const totalLength = chunks.reduce(
                (sum, chunk) => sum + chunk.length,
                0,
              );
              const result = new Uint8Array(totalLength);
              let pos = 0;
              for (const chunk of chunks) {
                result.set(chunk, pos);
                pos += chunk.length;
              }
              return new TextDecoder().decode(result);
            }
            return new TextDecoder().decode(readBytes(length));
          case 3:
            if (length === -1) {
              const chunks = [];
              while (true) {
                const nextByte = bytes[offset];
                if (nextByte === 0xff) {
                  readByte();
                  break;
                }
                chunks.push(decode());
              }
              return chunks.join("");
            }
            try {
              return new TextDecoder("utf-8", { fatal: false }).decode(
                readBytes(length),
              );
            } catch (e) {
              // Fallback for invalid UTF-8 - go back and read bytes again
              offset -= length;
              const bytesToDecode = readBytes(length);
              return Array.from(bytesToDecode)
                .map((b) => String.fromCharCode(b))
                .join("");
            }
          case 4: {
            const array = [];
            if (length === -1) {
              while (true) {
                const nextByte = bytes[offset];
                if (nextByte === 0xff) {
                  readByte();
                  break;
                }
                array.push(decode());
              }
            } else {
              for (let i = 0; i < length; i++) {
                array.push(decode());
              }
            }
            return array;
          }
          case 5: {
            const obj = {};
            if (length === -1) {
              while (true) {
                const nextByte = bytes[offset];
                if (nextByte === 0xff) {
                  readByte();
                  break;
                }
                const key = decode();
                const value = decode();
                obj[key] = value;
              }
            } else {
              for (let i = 0; i < length; i++) {
                const key = decode();
                const value = decode();
                obj[key] = value;
              }
            }
            return obj;
          }
          case 6: {
            const tag = length;
            const value = decode();
            if (tag === 0) {
              return new Date(value);
            } else if (tag === 1) {
              return new Date(value * 1000);
            } else if (tag === 2 || tag === 3) {
              return value;
            } else {
              return { tag, value };
            }
          }
          case 7:
            if (additionalInfo === 20) return false;
            if (additionalInfo === 21) return true;
            if (additionalInfo === 22) return null;
            if (additionalInfo === 23) return undefined;
            if (additionalInfo === 24) {
              return { simpleValue: readByte() };
            }
            if (additionalInfo === 25) {
              const bytes = readBytes(2);
              const view = new DataView(
                bytes.buffer,
                bytes.byteOffset,
                bytes.byteLength,
              );
              const halfFloat = view.getUint16(0, false);
              const sign = (halfFloat & 0x8000) >> 15;
              const exponent = (halfFloat & 0x7c00) >> 10;
              const fraction = halfFloat & 0x03ff;

              if (exponent === 0) {
                return (
                  (sign ? -1 : 1) *
                  Math.pow(2, -14) *
                  (fraction / Math.pow(2, 10))
                );
              } else if (exponent === 0x1f) {
                return fraction ? NaN : sign ? -Infinity : Infinity;
              } else {
                return (
                  (sign ? -1 : 1) *
                  Math.pow(2, exponent - 15) *
                  (1 + fraction / Math.pow(2, 10))
                );
              }
            }
            if (additionalInfo === 26) {
              const bytes = readBytes(4);
              const view = new DataView(
                bytes.buffer,
                bytes.byteOffset,
                bytes.byteLength,
              );
              return view.getFloat32(0, false);
            }
            if (additionalInfo === 27) {
              const bytes = readBytes(8);
              const view = new DataView(
                bytes.buffer,
                bytes.byteOffset,
                bytes.byteLength,
              );
              return view.getFloat64(0, false);
            }
            if (additionalInfo === 28) {
              // Simple value in next byte
              return { simpleValue: readByte() };
            }
            if (additionalInfo === 29) {
              // Simple value in next 2 bytes
              return { simpleValue: readUint(readBytes(2)) };
            }
            if (additionalInfo === 30) {
              // Simple value in next 4 bytes
              return { simpleValue: readUint(readBytes(4)) };
            }
            if (additionalInfo === 31) {
              return Symbol("break");
            }
            if (additionalInfo < 20) {
              return { simpleValue: additionalInfo };
            }
            throw new Error("Unsupported simple value: " + additionalInfo);
          default:
            throw new Error("Unsupported major type: " + majorType);
        }
      } catch (error) {
        error.position = startOffset;
        error.majorType = majorType;
        error.additionalInfo = additionalInfo;
        throw error;
      }
    }

    return decode();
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
