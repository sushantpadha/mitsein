// The contract on the Firebase store, in a namespace of its own with open rules: it tests the store, not the rules.
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectDatabaseEmulator, getDatabase, goOffline, goOnline } from "firebase/database";
import { afterEach, beforeAll, describe } from "vitest";
import { firebaseStore } from "../src/firebase-store";
import { storeContract } from "./store-contract";

const NS = "mitsein-contract";
const apps: FirebaseApp[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => deleteApp(a)));
});

beforeAll(async () => {
  const rules = { ".read": true, ".write": true, $test: { $list: { ".indexOn": ["at"] } } };
  const res = await fetch(`http://127.0.0.1:9000/.settings/rules.json?ns=${NS}`, { method: "PUT", headers: { Authorization: "Bearer owner" }, body: JSON.stringify({ rules }) });
  if (!res.ok) throw new Error(`rules not set: ${res.status} ${await res.text()}`);
});

describe("the Firebase store", () => {
  storeContract(() => {
    const app = initializeApp({ projectId: "demo-mitsein", databaseURL: `https://${NS}.firebaseio.com` }, `${NS}-${Math.random()}`);
    apps.push(app);
    const db = getDatabase(app);
    connectDatabaseEmulator(db, "127.0.0.1", 9000);
    return { store: firebaseStore(db), offline: () => goOffline(db), online: () => goOnline(db) };
  }, false);
});
