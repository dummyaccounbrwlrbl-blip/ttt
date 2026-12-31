import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/youtube.force-ssl'];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
// In-memory cache only (never stored in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

export function isLikelyTvOrEmbeddedBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  return (
    ua.includes('aftb') ||
    ua.includes('aftm') ||
    ua.includes('aftt') ||
    ua.includes('afts') ||
    ua.includes('android tv') ||
    ua.includes('smarttv') ||
    ua.includes('downloader') ||
    ua.includes('; wv') ||
    ua.includes('tv bro')
  );
}

export function formatAuthError(err: any): string {
  const code = String(err?.code || '');
  const message = String(err?.message || '');

  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser or TV. Use "Sign in (TV Redirect)" below instead.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'This browser does not support pop-up sign-in. Try "Sign in (TV Redirect)" below or open DeckTV in Chrome / TV Bro.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Sign-in is blocked for "${host}". Add "${host}" to Authorized Domains in Firebase Console (Project: ${firebaseConfig.projectId} → Authentication → Settings → Authorized domains).`;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before finishing. Please try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'A previous sign-in window was cancelled. Click Sign in with Google again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Google sign-in. Check your internet connection and try again.';
  }
  if (code === 'auth/invalid-oauth-client-id' || code === 'auth/configuration-not-found') {
    return 'Google Sign-In is not fully configured for this app yet. Please verify Google provider is enabled in Firebase Console.';
  }
  if (message.toLowerCase().includes('disallowed_useragent')) {
    return 'Google blocked sign-in inside this embedded WebView (like Downloader). Open the DeckTV link in Chrome, TV Bro, or the compiled DeckTV APK.';
  }
  if (code) {
    return `Sign-in failed (${code}): ${message || 'Please try again or use Sign in (TV Redirect).'}`;
  }
  return message || 'Sign-in was cancelled or failed. Please try again.';
}

export const completeRedirectSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    const result = await getRedirectResult(auth);
    if (!result) return null;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return a YouTube access token after redirect.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    throw err;
  }
};

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return a YouTube access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const googleSignInRedirect = async (): Promise<void> => {
  isSigningIn = true;
  await signInWithRedirect(auth, provider);
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
