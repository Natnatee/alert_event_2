importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

// Firebase config
firebase.initializeApp({
  apiKey: "AIzaSyCrWKHoDCe1P2818_6E3Zd7BT-v8zAcmk0",
  authDomain: "gastech-demo.firebaseapp.com",
  projectId: "gastech-demo",
  storageBucket: "gastech-demo.firebasestorage.app",
  messagingSenderId: "792356797764",
  appId: "1:792356797764:web:7871e5a56e371608f82b11"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  const title = (payload.notification && payload.notification.title) || (payload.data && payload.data.title) || '🚨 GASTECH ALERT';
  const body = (payload.notification && payload.notification.body) || (payload.data && payload.data.message) || '';
  const notificationOptions = {
    body: body,
    icon: '/icon/gastech bangkok.jpg',
    badge: '/icon/gastech bangkok.jpg',
    vibrate: [500, 200, 500, 200, 500, 200, 500],
    tag: 'gastech-alert',
    renotify: true,
    requireInteraction: true,
    data: payload.data || {}
  };

  self.registration.showNotification(title, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (let client of clientList) {
        if (client.url && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
    })
  );
});
