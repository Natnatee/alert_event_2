'use client';

import { useState } from 'react';

interface CheckResult {
  label: string;
  status: 'pending' | 'pass' | 'fail' | 'warn';
  detail: string;
}

export default function DebugPage() {
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);
  const [fcmToken, setFcmToken] = useState('');
  const [pushTestResult, setPushTestResult] = useState('');

  const updateCheck = (index: number, update: Partial<CheckResult>) => {
    setChecks(prev => {
      const next = [...prev];
      next[index] = { ...next[index], ...update };
      return next;
    });
  };

  const runAllChecks = async () => {
    setRunning(true);
    setPushTestResult('');
    const initial: CheckResult[] = [
      { label: '1. HTTPS', status: 'pending', detail: 'Checking...' },
      { label: '2. Service Worker Support', status: 'pending', detail: 'Checking...' },
      { label: '3. Service Worker Registered', status: 'pending', detail: 'Checking...' },
      { label: '4. Service Worker Active', status: 'pending', detail: 'Checking...' },
      { label: '5. Notification API', status: 'pending', detail: 'Checking...' },
      { label: '6. Notification Permission', status: 'pending', detail: 'Checking...' },
      { label: '7. Push Manager', status: 'pending', detail: 'Checking...' },
      { label: '8. Push Subscription', status: 'pending', detail: 'Checking...' },
      { label: '9. FCM Token', status: 'pending', detail: 'Checking...' },
      { label: '10. API Route /api/send-push', status: 'pending', detail: 'Checking...' },
    ];
    setChecks(initial);

    // 1. HTTPS
    const isHttps = location.protocol === 'https:' || location.hostname === 'localhost';
    updateCheck(0, {
      status: isHttps ? 'pass' : 'fail',
      detail: isHttps
        ? `✅ ${location.protocol}//${location.hostname}`
        : `❌ ต้องใช้ HTTPS เพื่อให้ push ทำงานได้ (ปัจจุบัน: ${location.protocol})`,
    });

    // 2. Service Worker Support
    const swSupport = 'serviceWorker' in navigator;
    updateCheck(1, {
      status: swSupport ? 'pass' : 'fail',
      detail: swSupport ? '✅ Browser รองรับ Service Worker' : '❌ Browser ไม่รองรับ Service Worker',
    });

    if (!swSupport) { setRunning(false); return; }

    // 3. Service Worker Registered
    let swReg: ServiceWorkerRegistration | null = null;
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      const fcmSw = regs.find(r => r.active?.scriptURL.includes('firebase-messaging-sw.js'));
      if (fcmSw) {
        swReg = fcmSw;
        updateCheck(2, { status: 'pass', detail: `✅ Registered: ${fcmSw.active?.scriptURL}` });
      } else if (regs.length > 0) {
        swReg = regs[0];
        updateCheck(2, {
          status: 'warn',
          detail: `⚠️ มี SW ${regs.length} ตัว แต่ไม่เจอ firebase-messaging-sw.js — ลอง register ใหม่...`,
        });
        // ลอง register
        try {
          swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
          updateCheck(2, { status: 'pass', detail: '✅ Re-registered firebase-messaging-sw.js สำเร็จ' });
        } catch (e) {
          updateCheck(2, { status: 'fail', detail: `❌ Register ล้มเหลว: ${e}` });
        }
      } else {
        // ลอง register
        try {
          swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
          updateCheck(2, { status: 'pass', detail: '✅ Registered firebase-messaging-sw.js สำเร็จ' });
        } catch (e) {
          updateCheck(2, { status: 'fail', detail: `❌ Register ล้มเหลว: ${e}` });
        }
      }
    } catch (e) {
      updateCheck(2, { status: 'fail', detail: `❌ Error: ${e}` });
    }

    // 4. Service Worker Active
    if (swReg) {
      await navigator.serviceWorker.ready;
      const activeReg = await navigator.serviceWorker.ready;
      if (activeReg.active) {
        updateCheck(3, { status: 'pass', detail: `✅ Active (state: ${activeReg.active.state})` });
      } else {
        updateCheck(3, { status: 'fail', detail: '❌ Service Worker ไม่ active' });
      }
    } else {
      updateCheck(3, { status: 'fail', detail: '❌ ไม่มี Service Worker registration' });
    }

    // 5. Notification API
    const notiSupport = 'Notification' in window;
    updateCheck(4, {
      status: notiSupport ? 'pass' : 'fail',
      detail: notiSupport ? '✅ Browser รองรับ Notification API' : '❌ Browser ไม่รองรับ Notification',
    });

    // 6. Notification Permission
    if (notiSupport) {
      const perm = Notification.permission;
      updateCheck(5, {
        status: perm === 'granted' ? 'pass' : perm === 'denied' ? 'fail' : 'warn',
        detail: perm === 'granted'
          ? '✅ Permission: granted'
          : perm === 'denied'
            ? '❌ Permission: denied — ต้องไปเปิดใน Settings ของ Browser'
            : '⚠️ Permission: default — ยังไม่ได้กด Allow (กลับไปหน้าหลักแล้วกด Enable)',
      });
    } else {
      updateCheck(5, { status: 'fail', detail: '❌ ไม่รองรับ' });
    }

    // 7. Push Manager
    if (swReg) {
      const readyReg = await navigator.serviceWorker.ready;
      if (readyReg.pushManager) {
        updateCheck(6, { status: 'pass', detail: '✅ PushManager พร้อมใช้งาน' });

        // 8. Push Subscription
        try {
          const sub = await readyReg.pushManager.getSubscription();
          if (sub) {
            updateCheck(7, {
              status: 'pass',
              detail: `✅ Push Subscription active\nEndpoint: ${sub.endpoint.substring(0, 80)}...`,
            });
          } else {
            updateCheck(7, {
              status: 'warn',
              detail: '⚠️ ยังไม่มี Push Subscription — กลับไปหน้าหลักแล้วกด "Enable Lock Screen Alerts"',
            });
          }
        } catch (e) {
          updateCheck(7, { status: 'fail', detail: `❌ Error: ${e}` });
        }
      } else {
        updateCheck(6, { status: 'fail', detail: '❌ PushManager ไม่พร้อม' });
        updateCheck(7, { status: 'fail', detail: '❌ ไม่สามารถตรวจสอบได้' });
      }
    } else {
      updateCheck(6, { status: 'fail', detail: '❌ ไม่มี Service Worker' });
      updateCheck(7, { status: 'fail', detail: '❌ ไม่มี Service Worker' });
    }

    // 9. FCM Token
    try {
      const { getMessaging, getToken } = await import('firebase/messaging');
      const { initializeApp, getApps } = await import('firebase/app');

      const firebaseConfig = {
        apiKey: "AIzaSyCrWKHoDCe1P2818_6E3Zd7BT-v8zAcmk0",
        authDomain: "gastech-demo.firebaseapp.com",
        projectId: "gastech-demo",
        storageBucket: "gastech-demo.firebasestorage.app",
        messagingSenderId: "792356797764",
        appId: "1:792356797764:web:7871e5a56e371608f82b11",
      };
      const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
      const messaging = getMessaging(app);
      const readyReg = await navigator.serviceWorker.ready;

      const token = await getToken(messaging, {
        vapidKey: "BNH7C2sjGHfL3jZFRDybFWqYske9eLplKKNpl190gNG16ZbtvmAgghsM-yQWsq2x9TOpYxi2X6hrLdwneUrEH1E",
        serviceWorkerRegistration: readyReg,
      });

      if (token) {
        setFcmToken(token);
        updateCheck(8, {
          status: 'pass',
          detail: `✅ FCM Token: ${token.substring(0, 40)}...`,
        });
      } else {
        updateCheck(8, { status: 'fail', detail: '❌ ไม่ได้ FCM Token — อาจยังไม่ได้ Allow notification' });
      }
    } catch (e) {
      updateCheck(8, { status: 'fail', detail: `❌ Error: ${e}` });
    }

    // 10. API Route
    try {
      const res = await fetch('/api/send-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: '🧪 Debug Test',
          message: 'ถ้าเห็น noti นี้ แปลว่า FCM push ทำงานได้!',
          type: 'keynote',
          zone: 'all',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        updateCheck(9, {
          status: 'pass',
          detail: `✅ API Response: sent=${data.sent}, failed=${data.failed}, total=${data.total}`,
        });
        setPushTestResult(`✅ Push sent สำเร็จ! (${data.sent}/${data.total} devices) — ดู notification bar ของมือถือ`);
      } else {
        updateCheck(9, {
          status: 'fail',
          detail: `❌ API Error: ${JSON.stringify(data)}`,
        });
        setPushTestResult(`❌ Push ล้มเหลว: ${JSON.stringify(data)}`);
      }
    } catch (e) {
      updateCheck(9, { status: 'fail', detail: `❌ Fetch error: ${e}` });
      setPushTestResult(`❌ Fetch error: ${e}`);
    }

    setRunning(false);
  };

  const statusIcon = (s: string) =>
    s === 'pass' ? '✅' : s === 'fail' ? '❌' : s === 'warn' ? '⚠️' : '⏳';

  const statusColor = (s: string) =>
    s === 'pass' ? 'border-green-500/30 bg-green-500/5' :
    s === 'fail' ? 'border-red-500/30 bg-red-500/5' :
    s === 'warn' ? 'border-yellow-500/30 bg-yellow-500/5' :
    'border-white/10 bg-white/[0.02]';

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white/90 font-sans p-4 max-w-lg mx-auto">
      <h1 className="text-xl font-bold mb-1">🔧 FCM Push Debug</h1>
      <p className="text-sm text-white/50 mb-6">ตรวจสอบทุกขั้นตอนว่า push notification ทำงานได้</p>

      <button
        onClick={runAllChecks}
        disabled={running}
        className="w-full py-3 px-4 rounded-xl bg-blue-600 text-white font-semibold text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mb-6 transition-colors hover:bg-blue-700"
      >
        {running ? '🔄 กำลังตรวจสอบ...' : '▶️ Run All Checks + Send Test Push'}
      </button>

      {checks.length > 0 && (
        <div className="flex flex-col gap-2">
          {checks.map((c, i) => (
            <div key={i} className={`border rounded-xl p-3 ${statusColor(c.status)}`}>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <span>{statusIcon(c.status)}</span>
                <span>{c.label}</span>
              </div>
              <p className="text-xs text-white/60 mt-1 whitespace-pre-wrap break-all">{c.detail}</p>
            </div>
          ))}
        </div>
      )}

      {pushTestResult && (
        <div className="mt-6 p-4 rounded-xl border border-blue-500/30 bg-blue-500/10">
          <p className="text-sm font-semibold mb-1">🔔 Push Test Result</p>
          <p className="text-sm text-white/70">{pushTestResult}</p>
        </div>
      )}

      {fcmToken && (
        <div className="mt-4 p-3 rounded-xl border border-white/10 bg-white/[0.03]">
          <p className="text-xs text-white/40 mb-1">FCM Token (กด copy ได้):</p>
          <p className="text-[0.65rem] text-white/50 break-all font-mono cursor-pointer select-all">{fcmToken}</p>
        </div>
      )}

      <div className="mt-8 text-center">
        <a href="/" className="text-sm text-blue-400 underline">← กลับหน้าหลัก</a>
      </div>
    </div>
  );
}
