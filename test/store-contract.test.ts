import { afterEach, describe } from "vitest";
import { memoryServer } from "../src/memory-store";
import { storeContract } from "./store-contract";

let server = memoryServer();
afterEach(() => void (server = memoryServer()));

describe("the in-memory store", () => {
  storeContract(() => {
    const store = server.connect();
    return { store, offline: () => store.goOffline(), online: () => store.goOnline() };
  }, true);
});
