import { initializeApp, getApps } from 'firebase/app';
import { getDatabase, ref, set, onValue, get } from 'firebase/database';
import { getMessaging, getToken } from 'firebase/messaging';

// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyCrWKHoDCe1P2818_6E3Zd7BT-v8zAcmk0",
  authDomain: "gastech-demo.firebaseapp.com",
  databaseURL: "https://gastech-demo-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "gastech-demo",
  storageBucket: "gastech-demo.firebasestorage.app",
  messagingSenderId: "792356797764",
  appId: "1:792356797764:web:7871e5a56e371608f82b11",
  measurementId: "G-55FJMQ6SMW"
};

// Initialize Firebase (prevent duplicate init)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const database = getDatabase(app);

export const VAPID_KEY = "BNH7C2sjGHfL3jZFRDybFWqYske9eLplKKNpl190gNG16ZbtvmAgghsM-yQWsq2x9TOpYxi2X6hrLdwneUrEH1E";

// -------------------------------------------------------------
// 1. Realtime Database Alert Listeners
// -------------------------------------------------------------

export interface AlertData {
  title: string;
  message: string;
  zone: string;
  type: string;
  sender?: string;
  timestamp?: number;
  ttlMinutes?: number;
}

// Admin: Send alert to DB
export const sendRealtimeAlert = async (alertData: AlertData) => {
  const alertRef = ref(database, 'active_alert');
  await set(alertRef, {
    ...alertData,
    timestamp: Date.now()
  });
};

// Admin: Clear alert
export const clearRealtimeAlert = async () => {
  const alertRef = ref(database, 'active_alert');
  await set(alertRef, null);
};

// Attendee: Listen to alerts
export const listenToAlerts = (callback: (data: AlertData | null) => void) => {
  const alertRef = ref(database, 'active_alert');
  return onValue(alertRef, (snapshot) => {
    const data = snapshot.val();
    callback(data);
  });
};

// -------------------------------------------------------------
// 2. Web Push Notification (FCM) - Token Management
// -------------------------------------------------------------

export const requestNotificationPermission = async (customVapidKey?: string) => {
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      console.log('Notification permission granted.');
      const keyToUse = customVapidKey || VAPID_KEY;
      if (keyToUse) {
        const messaging = getMessaging(app);
        let swRegistration: ServiceWorkerRegistration | undefined = undefined;
        if ('serviceWorker' in navigator) {
          swRegistration = await navigator.serviceWorker.ready;
        }

        const token = await getToken(messaging, {
          vapidKey: keyToUse,
          serviceWorkerRegistration: swRegistration
        });
        console.log('FCM Token generated successfully:', token);

        // Save FCM token to Realtime Database
        if (token) {
          const tokenClean = token.replace(/[.#$[\]\/%:]/g, '_');
          const tokenRef = ref(database, `fcm_tokens/${tokenClean}`);
          await set(tokenRef, { token, timestamp: Date.now() });
        }

        return token;
      }
      return 'granted';
    } else {
      console.warn('Permission denied');
      return 'denied';
    }
  } catch (error) {
    console.error('Error requesting notification permission:', error);
    return null;
  }
};

// -------------------------------------------------------------
// 3. Send FCM Push via Next.js API Route (NOT legacy HTTP API)
// -------------------------------------------------------------

export const sendFcmPushViaApi = async (alertData: AlertData) => {
  try {
    const response = await fetch('/api/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(alertData)
    });
    const result = await response.json();
    console.log('FCM Push API response:', result);
    return result;
  } catch (err) {
    console.error('Error calling send-push API:', err);
    return null;
  }
};
