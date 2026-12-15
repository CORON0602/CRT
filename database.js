const trainingDB = (() => {
  "use strict";
  const {seal, unseal, transact, random, hex} = vaultStore;
  let activeKey;
  let assigned;
  const byId = (a,b) => a.id - b.id;

  function unlock(key) {
    activeKey = key;
    assigned = undefined;
  }

  // Patient mode keeps the ability to append to this assignment only.
  function restrict(patient) {
    assigned = Number(patient);
    if (!assigned) activeKey = undefined;
  }

  function requireKey(saveFor) {
    if (!activeKey || (assigned !== undefined && assigned !== saveFor)) {
      throw new Error("Storage locked");
    }
    return activeKey;
  }

  async function packSession(key, session, verify = false) {
    const slot = hex(random(16));
    const box = await seal(key, slot, session);
    if (verify) {
      const copy = await unseal(key, slot, box);
      if (JSON.stringify(copy) !== JSON.stringify(session)) throw new Error("Migration verification");
    }
    const {id, patient, attempt} = session;
    return {index:{slot, id, patient, attempt}, box};
  }

  async function prepareMigration(key) {
    const {patients, sessions, nextPatient, nextSession} = await vaultStore.legacyData();
    const catalog = {patients, nextPatient, nextSession, entries:[]};
    const ids = new Set(patients.map(p => p.id));
    const records = [];
    for (const session of sessions) {
      if (!ids.has(session.patient)) throw new Error("Missing patient");
      const {index, box} = await packSession(key, session, true);
      catalog.entries.push(index);
      records.push([index.slot, box]);
    }
    const encrypted = await seal(key, "catalog", catalog);
    const checked = await unseal(key, "catalog", encrypted);
    if (JSON.stringify(checked) !== JSON.stringify(catalog)) throw new Error("Catalog verification");
    return {catalog:encrypted, records, counts:{patients:patients.length, sessions:sessions.length}};
  }

  async function readCatalog(key) {
    const row = await transact(["vault"], "readonly", (tx, finish) => {
      const request = tx.objectStore("vault").get("catalog");
      request.onsuccess = () => finish(() => request.result);
    });
    const catalog = await unseal(key, "catalog", row.box);
    return {catalog, revision:row.revision};
  }

  async function checkCatalog(key) {
    await readCatalog(key);
  }

  function fetchBoxes(entries, revision) {
    return transact(["vault","records"], "readonly", (tx, finish) => {
      const head = tx.objectStore("vault").get("catalog");
      const store = tx.objectStore("records");
      const requests = entries.map(entry => store.get(entry.slot));
      const last = requests.at(-1) || head;
      last.onsuccess = () => finish(() => {
        if (head.result.revision !== revision) return null;
        return requests.map(request => request.result);
      });
    });
  }

  async function readRows(key, catalog, revision, id) {
    const entries = catalog.entries.filter(row => id === undefined || row.patient === id);
    const boxes = await fetchBoxes(entries, revision);
    if (!boxes) return null;
    const sessions = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const row = await unseal(key, entry.slot, boxes[i]);
      if (row.id !== entry.id || row.patient !== entry.patient || row.attempt !== entry.attempt) {
        throw new Error("Invalid record");
      }
      sessions.push(row);
    }
    return sessions.sort(byId);
  }

  // Compare the revision again under the write lock. A competing tab that
  // committed while encryption ran forces a fresh read and a new proposal.
  async function commit(key, revision, catalog, added, removed, guard) {
    const box = await seal(key, "catalog", catalog);
    return transact(["vault","records"], "readwrite", (tx, finish) => {
      const store = tx.objectStore("vault");
      const head = store.get("catalog");
      head.onsuccess = () => finish(() => {
        if (head.result.revision !== revision) return false;
        guard();
        const records = tx.objectStore("records");
        for (const slot of removed) records.delete(slot);
        for (const [slot, data] of added) records.add(data, slot);
        store.put({revision:revision + 1, box}, "catalog");
        return true;
      });
    });
  }

  async function change(fn, saveFor) {
    const key = requireKey(saveFor);
    for (let i = 0; i < 8; i++) {
      const {catalog, revision} = await readCatalog(key);
      const added = [], removed = [];
      const result = await fn(catalog, revision, added, removed, key);
      if (result?.retry) continue;
      if (result?.duplicate) return;
      const guard = () => {
        if (saveFor === undefined && (key !== requireKey() || !staffAccess.allowed())) {
          throw new Error("Session ended");
        }
        result?.beforeCommit?.();
      };
      if (!result?.metadata) catalog.lastChange = revision + 1;
      if (await commit(key, revision, catalog, added, removed, guard)) {
        window.dispatchEvent(new Event("crt-data-changed"));
        return result?.value;
      }
    }
    throw new Error("Concurrent update");
  }

  async function overview() {
    const key = requireKey();
    const {catalog} = await readCatalog(key);
    if (key !== requireKey()) throw new Error("Session ended");
    return {
      people:catalog.patients.sort(byId),
      count:catalog.entries.length,
      lastChange:catalog.lastChange || 1,
      backup:catalog.backup || {}
    };
  }

  async function patients() {
    return (await overview()).people.map(row => row.id);
  }

  function noteBackup(event) {
    return change(catalog => {
      const log = catalog.backup ||= {};
      if (event.verified) {
        if (event.change !== (catalog.lastChange || 1)) throw new Error("Data changed");
        log.verified = event;
      } else {
        log.latest = event;
        if (event.scope === "all") log.full = event;
      }
      return {metadata:true};
    });
  }

  function register() {
    return change(catalog => {
      const id = catalog.nextPatient++;
      if (!Number.isSafeInteger(catalog.nextPatient)) throw new Error("ID limit");
      catalog.patients.push({id, created:Date.now()});
      return {value:id};
    });
  }

  async function append(key, catalog, added, session) {
    if (!catalog.patients.some(p => p.id === session.patient)) throw new Error("Missing patient");
    const {index, box} = await packSession(key, session);
    catalog.entries.push(index);
    added.push([index.slot, box]);
    catalog.nextSession = Math.max(catalog.nextSession, session.id + 1);
  }

  function save(session, created) {
    return change(async (catalog, revision, added, removed, key) => {
      if (created !== undefined && !catalog.patients.some(p => p.id === session.patient && p.created === created)) {
        throw new Error("Patient changed");
      }
      if (catalog.entries.some(row => row.attempt === session.attempt)) return {duplicate:true};
      if (!Number.isSafeInteger(catalog.nextSession + 1)) throw new Error("ID limit");
      await append(key, catalog, added, {...session, id:catalog.nextSession});
    }, session.patient);
  }

  function remove(id, sessionId, expectedChange) {
    return change((catalog, revision, added, removed) => {
      if (expectedChange !== (catalog.lastChange || 1)) throw new Error("History changed");
      catalog.entries = catalog.entries.filter(row => {
        if (row.patient !== id || (sessionId !== undefined && row.id !== sessionId)) return true;
        removed.push(row.slot);
        return false;
      });
      if (sessionId === undefined) catalog.patients = catalog.patients.filter(row => row.id !== id);
    });
  }

  async function readSnapshot(id) {
    const key = requireKey();
    for (let i = 0; i < 8; i++) {
      const {catalog, revision} = await readCatalog(key);
      const sessions = await readRows(key, catalog, revision, id);
      if (key !== requireKey()) throw new Error("Session ended");
      if (sessions) return {
        data:{patients:catalog.patients.filter(p => id === undefined || p.id === id).sort(byId), sessions},
        change:catalog.lastChange || 1
      };
    }
    throw new Error("Concurrent update");
  }

  async function snapshot(id, apply) {
    if (!apply) return (await readSnapshot(id)).data;
    return change(async (catalog, revision, added, removed, key) => {
      const sessions = await readRows(key, catalog, revision);
      if (!sessions) return {retry:true};
      const current = {patients:catalog.patients.slice().sort(byId), sessions};
      const additions = apply(current);
      const patients = new Set(current.patients.map(p => p.id));
      const ids = new Set(sessions.map(row => row.id));
      const attempts = new Set(sessions.map(row => row.attempt));
      for (const patient of additions.patients) {
        if (patients.has(patient.id)) throw new Error("Duplicate patient");
        patients.add(patient.id);
        catalog.patients.push(patient);
        catalog.nextPatient = Math.max(catalog.nextPatient, patient.id + 1);
      }
      for (const row of additions.sessions) {
        if (ids.has(row.id) || attempts.has(row.attempt)) throw new Error("Duplicate session");
        ids.add(row.id);
        attempts.add(row.attempt);
        await append(key, catalog, added, row);
      }
      return {value:additions, beforeCommit:() => apply(current)};
    });
  }

  return {overview, readSnapshot, noteBackup, unlock, restrict, prepareMigration, checkCatalog, snapshot, patients, register, save, remove,
    historyFor:async id => (await snapshot(id)).sessions,
    allSessions:async () => (await snapshot()).sessions};
})();
