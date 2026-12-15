const backupCrypto = (() => {
  "use strict";
  // Format 1: fixed version marker, 16-byte salt, 12-byte IV, ciphertext, 16-byte tag.
  // All KDF parameters are fixed by version, never supplied by a file.
  const encoder = new TextEncoder();
  const marker = encoder.encode("CRTBAK01");
  const headerLength = marker.length + 16 + 12;

  async function encrypted(file) {
    const prefix = new Uint8Array(await file.slice(0, marker.length).arrayBuffer());
    return marker.every((byte, index) => byte === prefix[index]);
  }

  async function derive(password, header, usage) {
    const bytes = encoder.encode(password.normalize("NFC"));
    try {
      const source = await crypto.subtle.importKey("raw", bytes, "PBKDF2", false, ["deriveKey"]);
      return await crypto.subtle.deriveKey({
        name: "PBKDF2", hash: "SHA-256", iterations: 600000,
        salt: header.subarray(marker.length, marker.length + 16)
      }, source, {name: "AES-GCM", length: 256}, false, [usage]);
    } finally {
      bytes.fill(0);
    }
  }

  function cipher(header) {
    return {name: "AES-GCM", iv: header.subarray(-12), additionalData: header, tagLength: 128};
  }

  async function seal(data, password) {
    const header = crypto.getRandomValues(new Uint8Array(headerLength));
    header.set(marker);
    const key = await derive(password, header, "encrypt");
    const bytes = encoder.encode(JSON.stringify(data));
    try {
      const body = await crypto.subtle.encrypt(cipher(header), key, bytes);
      return new Blob([header, body], {type:"application/octet-stream"});
    } finally {
      bytes.fill(0);
    }
  }

  async function open(file, password) {
    if (file.size <= headerLength + 16 || !await encrypted(file)) throw new Error("Invalid backup");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const header = bytes.subarray(0, headerLength);
    const key = await derive(password, header, "decrypt");
    return new Uint8Array(await crypto.subtle.decrypt(cipher(header), key, bytes.subarray(headerLength)));
  }

  return { encrypted, seal, open };
})();
