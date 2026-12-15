const staffCredentials = (() => {
  "use strict";
  const {access, random, hex, encrypt, decrypt} = vaultStore;
  const encoder = new TextEncoder();

  async function derive(value, salt, legacy = false) {
    const bytes = encoder.encode(value.normalize("NFC"));
    try {
      const source = await crypto.subtle.importKey("raw", bytes, "PBKDF2", false, ["deriveBits"]);
      const bits = new Uint8Array(await crypto.subtle.deriveBits({
        name:"PBKDF2", hash:"SHA-256", iterations:600000,
        salt:encoder.encode(legacy ? salt : "CRT/wrap/v2/" + salt)
      }, source, 256));
      try {
        if (legacy) return {verifier:hex(bits)};
        const hash = await crypto.subtle.digest("SHA-256", bits);
        return {verifier:hex(new Uint8Array(hash)),
          key:await crypto.subtle.importKey("raw", bits, "AES-GCM", false, ["encrypt","decrypt"])};
      } finally {
        bits.fill(0);
      }
    } finally {
      bytes.fill(0);
    }
  }

  async function wrap(raw, password) {
    const salt = hex(random(16));
    const {key, verifier} = await derive(password, salt);
    const box = await encrypt(key, "key/" + salt, raw);
    const check = await decrypt(key, "key/" + salt, box);
    try {
      if (!raw.every((byte, i) => byte === check[i])) throw new Error("Key verification failed");
    } finally { check.fill(0); }
    return {version:2, salt, verifier, box};
  }

  async function verify(expected, current, replacement) {
    const before = await access();
    if (before?.salt !== expected || (!before && !replacement)) return {changed:true};
    if (before?.until > Date.now()) return {until:before.until};
    const migrating = before?.version !== 2;
    const proof = before && await derive(current, before.salt, migrating);
    const valid = !before || proof.verifier === before.verifier;
    let next = before, key, migration;
    if (valid) {
      const raw = migrating ? random(32) : await decrypt(proof.key, "key/" + before.salt, before.box);
      try {
        key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt","decrypt"]);
        if (replacement || migrating) next = await wrap(raw, replacement || current);
        if (migrating) migration = await trainingDB.prepareMigration(key);
        else await trainingDB.checkCatalog(key);
      } finally {
        raw.fill(0);
      }
    }

    const result = await access((row, write) => {
      if (row?.salt !== expected || row?.version !== before?.version) return {changed:true};
      if (row?.until > Date.now()) return {until:row.until};
      if (!valid) {
        const failures = (row.failures + 1) % 5;
        const until = failures === 0 ? Date.now() + 30000 : 0;
        write({...row, failures, until});
        return {failures, until};
      }
      write({...next, failures:0, until:0});
      return {ok:true, salt:next.salt, key, migrated:migration?.counts};
    }, migration);
    if (result.ok && migrating && before) await vaultStore.discardLegacyVerifier().catch(() => {});
    return result;
  }

  return {read:() => access(), verify};
})();
