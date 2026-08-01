import { initializeApp, getApps, cert, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { getDatabase } from 'firebase-admin/database';

// Service Account Key จาก Firebase Console
// ไปที่: Project Settings > Service accounts > Generate new private key
// แล้วใส่ค่าใน .env.local

const serviceAccount: ServiceAccount = {
  projectId: process.env.FIREBASE_PROJECT_ID!,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')!,
};

const adminApp = getApps().length === 0
  ? initializeApp({
      credential: cert(serviceAccount),
      databaseURL: "https://gastech-demo-default-rtdb.asia-southeast1.firebasedatabase.app",
    })
  : getApps()[0];

export const adminMessaging = getMessaging(adminApp);
export const adminDatabase = getDatabase(adminApp);
