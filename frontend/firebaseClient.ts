import { initializeApp, getApps } from 'firebase/app';
import { getDatabase, ref, runTransaction, onValue } from 'firebase/database';

let db: any = null;

export async function initFirebaseFromUrl(configUrl = '/firebase-config.json') {
  const res = await fetch(configUrl);
  if (!res.ok) throw new Error('firebase config not found');
  const cfg = await res.json();
  if (!getApps().length) initializeApp(cfg);
  db = getDatabase();
  // allow optional cloud function url field in config
  return { cloudFunctionUrl: (cfg as any).cloudFunctionUrl || null };
}

export async function incrementVisitRemote() {
  if (!db) throw new Error('firebase not initialized');
  const visitRef = ref(db, 'visits');
  const todayKey = new Date().toISOString().slice(0, 10);
  const result = await runTransaction(visitRef, (cur: any) => {
    if (!cur) return { total: 1, today: 1, date: todayKey };
    if (cur.date !== todayKey) {
      cur.total = (cur.total || 0) + 1;
      cur.today = 1;
      cur.date = todayKey;
    } else {
      cur.total = (cur.total || 0) + 1;
      cur.today = (cur.today || 0) + 1;
    }
    return cur;
  });
  return result.snapshot.val();
}

export function subscribeVisits(cb: (value: any) => void) {
  if (!db) return () => {};
  const r = ref(db, 'visits');
  const off = onValue(r, (snap) => cb(snap.val()));
  return off;
}

export async function callIncrementFunction(url: string) {
  const res = await fetch(url, { method: 'POST' });
  if (!res.ok) throw new Error('cloud function failed');
  return res.json();
}
