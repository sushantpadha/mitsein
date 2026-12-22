// Firebase bootstrap: config, emulators in dev, sign-in. Nothing starts until `startFirebase`, so the
// dev sandbox never touches it.
import { initializeApp } from "firebase/app";
import { browserSessionPersistence, getAuth, GoogleAuthProvider, initializeAuth, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { useClient } from "./client";
import { connectEmulators, devSignIn, emulatorConfig } from "./dev";
import { firebaseStore } from "./firebase-store";
import { roomClient } from "./room-client";

/** Starts Firebase and makes it the app's `client`. */
export function startFirebase() {
  const app = initializeApp(
    import.meta.env.DEV
      ? emulatorConfig
      : {
          apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
          authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
          databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
          appId: import.meta.env.VITE_FIREBASE_APP_ID,
        },
  );
  // Dev `?as=` tabs keep their sign-in per tab; shared storage made bob sign alice out.
  const devAs = import.meta.env.DEV ? new URLSearchParams(location.search).get("as") : null;
  const auth = import.meta.env.DEV && devAs ? initializeAuth(app, { persistence: browserSessionPersistence }) : getAuth(app);
  const db = getDatabase(app);
  if (import.meta.env.DEV) connectEmulators(auth, db, location.hostname);

  useClient(roomClient(auth, firebaseStore(db)));

  /** `?as=<name>` in dev; otherwise null. */
  const devName = import.meta.env.DEV ? new URLSearchParams(location.search).get("as") : null;

  /** Resolves with the signed-in person once auth has settled (null if signed out). */
  function signedInPerson(): Promise<User | null> {
    return new Promise((resolve) => {
      const stop = onAuthStateChanged(auth, async (u) => {
        stop();
        if (import.meta.env.DEV && devName && u?.email !== `${devName}@example.com`) u = await devSignIn(auth, devName);
        resolve(u);
      });
    });
  }

  async function signIn() {
    if (import.meta.env.DEV && devName) return devSignIn(auth, devName);
    return (await signInWithPopup(auth, new GoogleAuthProvider())).user;
  }

  const signOutNow = () => signOut(auth);

  return { signedInPerson, signIn, signOutNow };
}
