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

export function connectEmulators(auth: Auth, db: Database, host = "127.0.0.1") {
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectDatabaseEmulator(db, host, 9000);
}

/** Signs in a fake Google account through the Auth emulator, no popup. */
export async function devSignIn(auth: Auth, name: string) {
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);
  const token = JSON.stringify({ sub: `fake-${name}`, email: `${name}@example.com`, email_verified: true, name: displayName });
  const cred = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  return cred.user;
}
