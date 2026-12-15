// The catalog, encrypted sessions and password wrapper commit in one database.
const vaultStore = (() => {
  "use strict";
  let connection;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", {fatal:true});
  const random = count => crypto.getRandomValues(new Uint8Array(count));
  const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");

  async function encrypt(key, label, bytes) {
    const iv = random(12);
    const data = await crypto.subtle.encrypt({
      name:"AES-GCM", iv, additionalData:encoder.encode("CRT/v2/" + label)
    }, key, bytes);
    return {iv, data};
  }

  async function decrypt(key, label, box) {
    return new Uint8Array(await crypto.subtle.decrypt({
      name:"AES-GCM", iv:box.iv, additionalData:encoder.encode("CRT/v2/" + label)
    }, key, box.data));
  }

  async function seal(key, label, value) {
    const bytes = encoder.encode(JSON.stringify(value));
    try { return await encrypt(key, label, bytes); }
    finally { bytes.fill(0); }
  }

  async function unseal(key, label, box) {
    const bytes = await decrypt(key, label, box);
    try { return JSON.parse(decoder.decode(bytes)); }
    finally { bytes.fill(0); }
  }

  // Version 19 stored only the password verifier in a separate database.
  function legacyAccess(cleanup = false) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("CRT-Staff", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("access");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("access", cleanup ? "readwrite" : "readonly");
        const store = tx.objectStore("access");
        const read = store.get("staff");
        read.onsuccess = () => {
          if (cleanup && read.result?.version === 1) store.delete("staff");
        };
        tx.oncomplete = () => resolve(read.result);
        tx.onabort = () => reject(tx.error);
        db.close();
      };
    });
  }

  async function connect() {
    const old = await legacyAccess();
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("CRT-Training", 2);
      request.onupgradeneeded = event => {
        const db = request.result;
        if (event.oldVersion === 0) {
          db.createObjectStore("patients", {keyPath:"id", autoIncrement:true});
          db.createObjectStore("sessions", {keyPath:"id", autoIncrement:true});
        }
        const meta = db.createObjectStore("vault");
        meta.add("pending", "state");
        if (old !== undefined) meta.add(old, "staff");
        db.createObjectStore("records");
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Close other CRT tabs"));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        resolve(db);
      };
    });
  }

  function database() {
    if (!connection) connection = connect().catch(error => {
      connection = null;
      throw error;
    });
    return connection;
  }

  // Web Crypto executes outside IDB transactions. Only synchronous work
  // is allowed inside the callback, after all requested values arrive.
  async function transact(stores, mode, run) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result, failure;
      tx.addEventListener("error", event => {
        if (event.target.error?.name === "QuotaExceededError") failure = event.target.error;
      });
      tx.onabort = () => reject(failure || tx.error || new Error("Storage transaction aborted"));
      tx.oncomplete = () => resolve(result);
      function finish(callback) {
        try { result = callback(); }
        catch (error) {
          failure = error;
          tx.abort();
        }
      }
      try { run(tx, finish); }
      catch (error) { failure = error; tx.abort(); }
    });
  }

  function access(change, migration) {
    const stores = migration ? ["vault","records","patients","sessions"] : ["vault"];
    return transact(stores, change ? "readwrite" : "readonly", (tx, finish) => {
      const meta = tx.objectStore("vault");
      const state = meta.get("state");
      const staff = meta.get("staff");
      staff.onsuccess = () => finish(() => {
        const row = staff.result;
        if (state.result === "ready") {
          if (row?.version !== 2 || !row.box) throw new Error("Missing key");
        } else if (state.result !== "pending" || (row !== undefined && row.version !== 1)) {
          throw new Error("Invalid migration state");
        }
        if (row && (!/^[a-f0-9]{32}$/.test(row.salt) || !/^[a-f0-9]{64}$/.test(row.verifier) ||
            !Number.isSafeInteger(row.failures) || row.failures < 0 || row.failures >= 5 ||
            !Number.isSafeInteger(row.until) || row.until < 0)) throw new Error("Invalid credentials");
        if (!change) return row;
        return change(row, value => {
          if (migration && value.version === 2) {
            if (state.result !== "pending") throw new Error("Concurrent migration");
            meta.add({revision:1, box:migration.catalog}, "catalog");
            const records = tx.objectStore("records");
            for (const [slot, box] of migration.records) records.add(box, slot);
            tx.objectStore("patients").clear();
            tx.objectStore("sessions").clear();
            meta.put("ready", "state");
          }
          meta.put(value, "staff");
        });
      });
    });
  }

  // Probe both auto-increment counters and abort intentionally. An aborted
  // transaction leaves even the next IDs unchanged, including deleted IDs.
  async function legacyData() {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(["patients","sessions"],"readwrite");
      const patients = tx.objectStore("patients");
      const sessions = tx.objectStore("sessions");
      const people = patients.getAll();
      const rows = sessions.getAll();
      const nextPatient = patients.add({});
      const nextSession = sessions.add({});
      let result;
      tx.onabort = () => result ? resolve(result) : reject(tx.error || new Error("ID check failed"));
      nextSession.onsuccess = () => {
        result = {patients:people.result, sessions:rows.result,
          nextPatient:nextPatient.result, nextSession:nextSession.result};
        tx.abort();
      };
    });
  }

  return {random, hex, encrypt, decrypt, seal, unseal, access, transact, legacyData,
    discardLegacyVerifier:() => legacyAccess(true)};
})();
