// Dev-only helpers: emulator config and the fake `?as=<name>` sign-in.
// Only imported behind `import.meta.env.DEV`, so production builds drop it.
import { connectAuthEmulator, GoogleAuthProvider, signInWithCredential, type Auth } from "firebase/auth";
import { connectDatabaseEmulator, type Database } from "firebase/database";

export const emulatorConfig = {
  projectId: "demo-mitsein",
  apiKey: "fake-api-key",
  authDomain: "localhost",
  databaseURL: "https://demo-mitsein-default-rtdb.firebaseio.com",
};

/** `npm run dev:play` has emulators of its own, so that another checkout loading its rules can't break a playtest. */
const AUTH_PORT = Number(import.meta.env.VITE_AUTH_PORT ?? 9099), DB_PORT = Number(import.meta.env.VITE_DB_PORT ?? 9000);

export function connectEmulators(auth: Auth, db: Database, host = "127.0.0.1") {
  connectAuthEmulator(auth, `http://${host}:${AUTH_PORT}`, { disableWarnings: true });
  connectDatabaseEmulator(db, host, DB_PORT);
}

/** True when both emulators answer. The database path is one that gives a 200, so the console stays clean. */
export async function emulatorsUp(host: string) {
  const ping = (port: number, path = "") => fetch(`http://${host}:${port}/${path}`, { mode: "no-cors", signal: AbortSignal.timeout(5000) }).then(() => true, () => false);
  return (await Promise.all([ping(AUTH_PORT), ping(DB_PORT, `.json?ns=${emulatorConfig.projectId}&shallow=true`)])).every(Boolean);
}

/** Signs in a fake Google account through the Auth emulator, no popup. */
export async function devSignIn(auth: Auth, name: string) {
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);
  const token = JSON.stringify({ sub: `fake-${name}`, email: `${name}@example.com`, email_verified: true, name: displayName });
  const cred = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  return cred.user;
}
