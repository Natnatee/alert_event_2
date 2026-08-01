'use client';

import { useEffect, useRef, useState } from 'react';
import {
  sendRealtimeAlert,
  clearRealtimeAlert,
  listenToAlerts,
  requestNotificationPermission,
  sendFcmPushViaApi,
  type AlertData,
} from '@/lib/firebase';
import {
  Bell, BellOff, Volume2, Menu, X, AlertTriangle,
  Radio, Send, Trash2, Clock, MapPin, Users, ChevronRight,
  Shield, Wifi, WifiOff,
} from 'lucide-react';

const alertTypeConfig: Record<string, { label: string; color: string; bg: string; overlay: string }> = {
  emergency: { label: 'Emergency', color: '#dc2626', bg: 'rgba(220,38,38,0.12)', overlay: 'from-red-950/97 to-[#0a0e1a]/98' },
  keynote: { label: 'Keynote', color: '#2563eb', bg: 'rgba(37,99,235,0.12)', overlay: 'from-blue-950/97 to-[#0a0e1a]/98' },
  session: { label: 'Session', color: '#0891b2', bg: 'rgba(8,145,178,0.12)', overlay: 'from-cyan-950/97 to-[#0a0e1a]/98' },
  networking: { label: 'Networking', color: '#7c3aed', bg: 'rgba(124,58,237,0.12)', overlay: 'from-purple-950/97 to-[#0a0e1a]/98' },
};

const presetAlerts = [
  { type: 'emergency', title: 'Emergency Evacuation', message: 'Please proceed to the nearest exit immediately. Follow security personnel instructions.', zone: 'all' },
  { type: 'keynote', title: 'Keynote Starting Soon', message: 'The opening keynote address will begin in 2 minutes at Main Stage Hall A.', zone: 'all' },
  { type: 'session', title: 'Session Reminder', message: 'LNG Technology Innovation panel discussion is starting now at Conference Room B2.', zone: 'conference' },
  { type: 'networking', title: 'VIP Networking Event', message: 'Executive networking reception is now open at the Sky Lounge, Level 5.', zone: 'vip' },
];

export default function AlertApp() {
  const [view, setView] = useState<'attendee' | 'admin'>('attendee');
  const [activeAlert, setActiveAlert] = useState<AlertData | null>(null);
  const [userOS, setUserOS] = useState('Unknown');
  const [menuOpen, setMenuOpen] = useState(false);
  const [notiStatus, setNotiStatus] = useState('default');
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [connected, setConnected] = useState(false);

  // Admin state
  const [adminTitle, setAdminTitle] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const [adminZone, setAdminZone] = useState('all');
  const [alertType, setAlertType] = useState('emergency');
  const [sendStatus, setSendStatus] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastAlertTimestampRef = useRef<number | null>(null);

  // Register Service Worker + Detect OS
  useEffect(() => {
    // Register Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/firebase-messaging-sw.js').then((reg) => {
        console.log('Service Worker registered:', reg);
      }).catch((err) => {
        console.warn('SW registration failed:', err);
      });
    }

    // Detect OS
    const ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      setUserOS('iOS');
    } else if (/android/i.test(ua)) {
      setUserOS('Android');
    } else {
      setUserOS('Desktop');
    }

    // Check notification permission
    if ('Notification' in window) {
      setNotiStatus(Notification.permission);
      if (Notification.permission === 'granted') {
        requestNotificationPermission();
      }
    }
  }, []);

  // Listen to realtime alerts
  useEffect(() => {
    const unsubscribe = listenToAlerts((data) => {
      setConnected(true);
      if (!data) {
        setActiveAlert(null);
        return;
      }

      const ttlMinutes = data.ttlMinutes || 5;
      const isExpired = Date.now() - (data.timestamp || 0) > ttlMinutes * 60 * 1000;
      const dismissedTimestamp = localStorage.getItem('gastech_dismissed_alert');
      const isDismissed = dismissedTimestamp === String(data.timestamp);

      if (isExpired) {
        setActiveAlert(null);
        return;
      }

      setActiveAlert(data);

      if (!isDismissed && lastAlertTimestampRef.current !== data.timestamp) {
        lastAlertTimestampRef.current = data.timestamp || null;
        playAlertSound(data.type || 'emergency');
        triggerVibration();
        triggerNativeNotification(data);
      }
    });
    return () => unsubscribe();
  }, []);

  // Unlock audio context
  useEffect(() => {
    const unlockAudio = () => {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('click', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);
    return () => {
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  const triggerNativeNotification = (data: AlertData) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
        body: data.message || '',
        icon: '/icon/gastech bangkok.jpg',
        badge: '/icon/gastech bangkok.jpg',
        tag: 'gastech-' + data.timestamp,
        renotify: true,
        vibrate: [300, 100, 300, 100, 500],
        data: data,
      };
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready.then((reg) => {
          reg.showNotification(data.title || '🚨 GASTECH ALERT', options);
        }).catch(() => {
          new Notification(data.title || '🚨 GASTECH ALERT', options);
        });
      } else {
        new Notification(data.title || '🚨 GASTECH ALERT', options);
      }
    }
  };

  const playAlertSound = (type: string) => {
    try {
      const ctx = audioCtxRef.current || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (type === 'emergency') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(440, ctx.currentTime + 0.5);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 1.0);
        gain.gain.setValueAtTime(0.4, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 2.0);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 2.0);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587, ctx.currentTime);
        osc.frequency.setValueAtTime(784, ctx.currentTime + 0.15);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.0);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 1.0);
      }
    } catch (e) {
      console.log('Audio error:', e);
    }
  };

  const triggerVibration = () => {
    if ('vibrate' in navigator) {
      navigator.vibrate([300, 100, 300, 100, 500]);
    }
  };

  const handleRequestNoti = async () => {
    if (userOS === 'iOS') {
      setShowIOSGuide(true);
      return;
    }
    const result = await requestNotificationPermission();
    if (result && result !== 'denied') {
      setNotiStatus('granted');
    } else {
      setNotiStatus('denied');
    }
  };

  const handleSendAlert = async () => {
    if (!adminTitle.trim()) return;
    setSendStatus('sending');
    const alertData: AlertData = {
      title: adminTitle,
      message: adminMessage,
      zone: adminZone,
      type: alertType,
      sender: 'Admin',
    };
    await sendRealtimeAlert(alertData);
    // ✅ ยิง FCM push ผ่าน API Route (backend) — ทำให้ noti เด้งตอนจอดำ
    await sendFcmPushViaApi(alertData);
    setSendStatus('sent');
    setTimeout(() => setSendStatus(null), 3000);
  };

  const handleClearAlert = async () => {
    await clearRealtimeAlert();
    setSendStatus(null);
  };

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-white/90 font-sans">

      {/* ===== HEADER ===== */}
      <header className="fixed top-0 left-0 right-0 h-14 bg-gradient-to-b from-[#273272] to-[#0d1333] border-b border-white/8 flex items-center justify-between px-4 z-50">
        <div className="flex items-center gap-2.5">
          <img src="/icon/gastech bangkok.jpg" alt="Gastech Bangkok 2026" className="w-9 h-9 rounded-md object-cover" />
          <div className="flex flex-col">
            <span className="text-[0.85rem] font-bold tracking-wide text-white leading-tight">Gastech Bangkok 2026</span>
            <span className="text-[0.65rem] text-white/50 tracking-widest uppercase">Exhibition &amp; Conference</span>
          </div>
        </div>
        <button
          className="bg-white/8 border border-white/12 text-white rounded-lg w-9 h-9 flex items-center justify-center cursor-pointer transition-colors hover:bg-white/15 active:bg-white/15"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Menu"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>

        {menuOpen && (
          <nav className="absolute top-[52px] right-4 bg-[#1a2040] border border-white/10 rounded-xl p-1.5 min-w-[180px] shadow-2xl z-[101]">
            <button
              className={`flex items-center gap-2.5 w-full py-2.5 px-3 bg-transparent border-none text-[0.85rem] font-sans rounded-md cursor-pointer transition-colors ${view === 'attendee' ? 'bg-white/8 text-white' : 'text-white/55'}`}
              onClick={() => { setView('attendee'); setMenuOpen(false); }}
            >
              <Radio size={16} /> Attendee View
            </button>
            <button
              className={`flex items-center gap-2.5 w-full py-2.5 px-3 bg-transparent border-none text-[0.85rem] font-sans rounded-md cursor-pointer transition-colors ${view === 'admin' ? 'bg-white/8 text-white' : 'text-white/55'}`}
              onClick={() => { setView('admin'); setMenuOpen(false); }}
            >
              <Shield size={16} /> Admin Control
            </button>
          </nav>
        )}
      </header>

      {/* ===== STATUS BAR ===== */}
      <div className="fixed top-14 left-0 right-0 h-8 bg-[#0a0e1a]/90 border-b border-white/5 flex items-center justify-between px-4 z-40 backdrop-blur-xl">
        <div className="flex items-center gap-1.5 text-[0.7rem] text-green-500 font-medium">
          {connected ? <><Wifi size={13} /><span>Connected</span></> : <><WifiOff size={13} /><span>Connecting...</span></>}
        </div>
        <span className="text-[0.65rem] text-white/30 uppercase tracking-widest">{userOS}</span>
      </div>

      {/* ===== ATTENDEE VIEW ===== */}
      {view === 'attendee' && (
        <main className="pt-[104px] px-4 pb-8 max-w-[520px] mx-auto flex flex-col gap-3.5">

          {/* Notification Setup Card */}
          <section className="bg-white/[0.04] border border-white/8 rounded-[14px] p-5">
            <div className="flex items-center gap-2.5 mb-2.5 text-white/90">
              <Bell size={18} />
              <h3 className="text-[0.9rem] font-semibold">Notification Setup</h3>
            </div>
            <p className="text-[0.82rem] text-white/55 leading-relaxed mb-4">
              Enable notifications to receive real-time alerts for keynotes, sessions, and emergency announcements.
            </p>

            {notiStatus === 'granted' ? (
              <div className="flex flex-col gap-2 mb-2.5">
                <div className="flex items-center gap-2 px-3.5 py-2.5 bg-green-500/10 border border-green-500/20 rounded-lg text-[0.82rem] text-green-500 font-medium">
                  <Bell size={16} />
                  <span>Lock Screen Push Alerts Enabled</span>
                </div>
              </div>
            ) : notiStatus === 'denied' ? (
              <div className="p-3.5 bg-green-500/5 border border-green-500/20 rounded-xl mb-3">
                <div className="flex items-center gap-2 text-[0.85rem] font-semibold text-green-500 mb-1.5">
                  <Radio size={16} className="text-green-500" />
                  <span>In-Event Live Alert Active</span>
                </div>
                <p className="text-[0.8rem] text-white/55 leading-normal mb-2.5">
                  Keep this tab open during the event. You can switch to LINE or Facebook — sound &amp; full-screen alerts will trigger when an announcement is made.
                </p>
                <button className="bg-transparent border-none text-sky-400 text-[0.78rem] font-medium p-0 underline cursor-pointer text-left" onClick={() => setShowIOSGuide(true)}>
                  Want alerts when locked? View quick setup guide
                </button>
              </div>
            ) : (
              <button className="w-full mb-2.5 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-[0.82rem] font-semibold rounded-xl bg-[#273272] text-white border border-white/10 cursor-pointer transition-colors hover:bg-[#1e2860] active:bg-[#1e2860]" onClick={handleRequestNoti}>
                <Bell size={16} />
                Enable Lock Screen Alerts
              </button>
            )}

            <button className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-[0.82rem] font-semibold rounded-xl bg-transparent text-white/55 border border-white/10 cursor-pointer transition-colors hover:bg-white/5 active:bg-white/5" onClick={() => playAlertSound('keynote')}>
              <Volume2 size={16} />
              Test Alert Sound
            </button>
          </section>

          {/* iOS Guide Modal */}
          {showIOSGuide && (
            <div className="fixed inset-0 bg-black/70 flex items-end justify-center z-[200] p-4 backdrop-blur-sm animate-in fade-in" onClick={() => setShowIOSGuide(false)}>
              <div className="bg-[#1a2040] border border-white/10 rounded-2xl p-6 max-w-[400px] w-full animate-in slide-in-from-bottom" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-base font-bold">Setup for iPhone</h3>
                  <button className="bg-white/8 border-none text-white/55 rounded-lg w-8 h-8 flex items-center justify-center cursor-pointer" onClick={() => setShowIOSGuide(false)}>
                    <X size={18} />
                  </button>
                </div>
                <div className="flex flex-col gap-4">
                  <div className="flex gap-3.5">
                    <div className="w-7 h-7 min-w-[28px] bg-[#273272] rounded-full flex items-center justify-center text-[0.75rem] font-bold text-white">1</div>
                    <div>
                      <strong className="text-[0.85rem] block mb-1">Stay connected</strong>
                      <p className="text-[0.8rem] text-white/55 leading-normal m-0">Keep this page open in Safari. You can switch to other apps — alerts will appear when you return.</p>
                    </div>
                  </div>
                  <div className="h-px bg-white/6"></div>
                  <div className="flex gap-3.5">
                    <div className="w-7 h-7 min-w-[28px] bg-[#273272] rounded-full flex items-center justify-center text-[0.75rem] font-bold text-white">2</div>
                    <div>
                      <strong className="text-[0.85rem] block mb-1">Optional: Add to Home Screen</strong>
                      <p className="text-[0.8rem] text-white/55 leading-normal m-0">Tap the <strong>Share</strong> button in Safari, then select <strong>&quot;Add to Home Screen&quot;</strong> to receive push notifications even when locked.</p>
                    </div>
                  </div>
                </div>
                <button className="w-full mt-4 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-[0.82rem] font-semibold rounded-xl bg-[#273272] text-white border border-white/10 cursor-pointer" onClick={() => setShowIOSGuide(false)}>
                  Got it
                </button>
              </div>
            </div>
          )}

          {/* Event Info Card */}
          <section className="bg-white/[0.04] border border-white/8 rounded-[14px] p-5">
            <div className="flex items-center gap-2.5 mb-2.5 text-white/90">
              <Clock size={18} />
              <h3 className="text-[0.9rem] font-semibold">Event Information</h3>
            </div>
            <div className="flex items-center gap-2.5 py-2 text-[0.82rem] text-white/55 border-b border-white/[0.04]">
              <Clock size={14} /><span>14 – 17 September 2026</span>
            </div>
            <div className="flex items-center gap-2.5 py-2 text-[0.82rem] text-white/55 border-b border-white/[0.04]">
              <MapPin size={14} /><span>Bangkok, Thailand</span>
            </div>
            <div className="flex items-center gap-2.5 py-2 text-[0.82rem] text-white/55">
              <Users size={14} /><span>50,000+ attendees expected</span>
            </div>
          </section>

          {/* Live Alert Status Card */}
          <section className="bg-white/[0.04] border border-white/8 rounded-[14px] p-5">
            <div className="flex items-center gap-2.5 mb-2.5 text-white/90">
              <Radio size={18} />
              <h3 className="text-[0.9rem] font-semibold">Live Alert Status</h3>
            </div>
            {activeAlert ? (
              <div className={`flex items-start gap-3 p-3.5 rounded-xl text-[0.82rem] leading-normal border ${
                activeAlert.type === 'emergency' ? 'bg-red-600/10 border-red-600/25 text-red-300' :
                activeAlert.type === 'keynote' ? 'bg-blue-600/10 border-blue-600/25 text-blue-300' :
                activeAlert.type === 'session' ? 'bg-cyan-600/10 border-cyan-600/25 text-cyan-300' :
                'bg-purple-600/10 border-purple-600/25 text-purple-300'
              }`}>
                <AlertTriangle size={16} />
                <div>
                  <strong className="block mb-0.5 text-[0.85rem]">{activeAlert.title}</strong>
                  <p className="text-white/55 m-0">{activeAlert.message}</p>
                </div>
              </div>
            ) : (
              <p className="text-[0.82rem] text-white/40 leading-relaxed">No active alerts. You will be notified instantly when an announcement is broadcast.</p>
            )}
          </section>
        </main>
      )}

      {/* ===== ADMIN VIEW ===== */}
      {view === 'admin' && (
        <main className="pt-[104px] px-4 pb-8 max-w-[520px] mx-auto flex flex-col gap-3.5">
          <section className="bg-white/[0.04] border border-white/8 rounded-[14px] p-5">
            <div className="flex items-center gap-2.5 mb-2.5 text-white/90">
              <Shield size={18} />
              <h3 className="text-[0.9rem] font-semibold">Broadcast Control</h3>
            </div>
            <p className="text-[0.82rem] text-white/55 leading-relaxed mb-4">Send real-time alerts to all connected attendee devices.</p>

            {/* Preset Quick Actions */}
            <div className="mt-4">
              <span className="text-[0.72rem] font-semibold text-white/30 uppercase tracking-widest">Quick Presets</span>
              <div className="grid grid-cols-2 gap-2 mt-2.5">
                {presetAlerts.map((preset, i) => (
                  <button
                    key={i}
                    className="flex flex-col gap-1 p-3 border rounded-xl bg-transparent text-left cursor-pointer transition-transform active:scale-[0.97]"
                    style={{ borderColor: alertTypeConfig[preset.type]?.color, background: alertTypeConfig[preset.type]?.bg }}
                    onClick={() => {
                      setAdminTitle(preset.title);
                      setAdminMessage(preset.message);
                      setAdminZone(preset.zone);
                      setAlertType(preset.type);
                    }}
                  >
                    <span style={{ color: alertTypeConfig[preset.type]?.color }} className="font-semibold text-[0.8rem]">
                      {alertTypeConfig[preset.type]?.label}
                    </span>
                    <span className="text-[0.78rem] text-white/90 font-medium leading-snug">{preset.title}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="h-px bg-white/6 my-4.5"></div>

            {/* Custom Alert Form */}
            <div className="mt-3.5">
              <label className="block text-[0.75rem] font-semibold text-white/55 uppercase tracking-wide mb-2">Alert Type</label>
              <div className="flex gap-1.5 flex-wrap">
                {Object.entries(alertTypeConfig).map(([key, cfg]) => (
                  <button
                    key={key}
                    className={`py-1.5 px-3.5 text-[0.78rem] font-semibold bg-transparent border rounded-lg cursor-pointer transition-colors ${alertType === key ? 'text-white' : 'text-white/55 border-white/15'}`}
                    style={alertType === key ? { background: cfg.color, borderColor: cfg.color } : {}}
                    onClick={() => setAlertType(key)}
                  >
                    {cfg.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3.5">
              <label className="block text-[0.75rem] font-semibold text-white/55 uppercase tracking-wide mb-2">Title</label>
              <input
                type="text" value={adminTitle} onChange={(e) => setAdminTitle(e.target.value)} placeholder="Alert title..."
                className="w-full py-2.5 px-3.5 text-[0.85rem] bg-white/[0.04] border border-white/10 rounded-xl text-white/90 outline-none focus:border-[#273272] focus:bg-white/[0.06] transition-colors"
              />
            </div>

            <div className="mt-3.5">
              <label className="block text-[0.75rem] font-semibold text-white/55 uppercase tracking-wide mb-2">Message</label>
              <textarea
                rows={3} value={adminMessage} onChange={(e) => setAdminMessage(e.target.value)} placeholder="Alert details..."
                className="w-full py-2.5 px-3.5 text-[0.85rem] bg-white/[0.04] border border-white/10 rounded-xl text-white/90 outline-none focus:border-[#273272] focus:bg-white/[0.06] transition-colors resize-none"
              />
            </div>

            <div className="mt-3.5">
              <label className="block text-[0.75rem] font-semibold text-white/55 uppercase tracking-wide mb-2">Target Zone</label>
              <select
                value={adminZone} onChange={(e) => setAdminZone(e.target.value)}
                className="w-full py-2.5 px-3.5 text-[0.85rem] bg-white/[0.04] border border-white/10 rounded-xl text-white/90 outline-none appearance-none cursor-pointer focus:border-[#273272] focus:bg-white/[0.06]"
              >
                <option value="all">All Zones</option>
                <option value="main-stage">Main Stage</option>
                <option value="conference">Conference Rooms</option>
                <option value="exhibition">Exhibition Hall</option>
                <option value="vip">VIP Area</option>
              </select>
            </div>

            <div className="flex gap-2.5 mt-5">
              <button
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-[0.82rem] font-semibold rounded-xl bg-red-600 text-white border-none cursor-pointer transition-colors hover:bg-red-700 active:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                onClick={handleSendAlert}
                disabled={sendStatus === 'sending' || !adminTitle.trim()}
              >
                <Send size={16} />
                {sendStatus === 'sending' ? 'Broadcasting...' : 'Broadcast Alert'}
              </button>
              <button
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-[0.82rem] font-semibold rounded-xl bg-transparent text-white/55 border border-white/10 cursor-pointer transition-colors hover:bg-white/5 active:bg-white/5"
                onClick={handleClearAlert}
              >
                <Trash2 size={16} /> Clear Active
              </button>
            </div>

            {sendStatus === 'sent' && (
              <div className="mt-3 py-2.5 px-3.5 bg-green-500/10 border border-green-500/20 rounded-lg text-[0.8rem] text-green-500 font-medium">
                Alert broadcast successfully.
              </div>
            )}
          </section>

          {/* Active Alert Monitor */}
          {activeAlert && (
            <section className="bg-white/[0.04] border rounded-[14px] p-5" style={{ borderColor: alertTypeConfig[activeAlert.type]?.color || '#dc2626' }}>
              <div className="flex items-center gap-2.5 mb-2.5">
                <AlertTriangle size={18} style={{ color: alertTypeConfig[activeAlert.type]?.color }} />
                <h3 className="text-[0.9rem] font-semibold">Currently Broadcasting</h3>
              </div>
              <div className={`flex items-start gap-3 p-3.5 rounded-xl text-[0.82rem] leading-normal border ${
                activeAlert.type === 'emergency' ? 'bg-red-600/10 border-red-600/25 text-red-300' :
                activeAlert.type === 'keynote' ? 'bg-blue-600/10 border-blue-600/25 text-blue-300' :
                activeAlert.type === 'session' ? 'bg-cyan-600/10 border-cyan-600/25 text-cyan-300' :
                'bg-purple-600/10 border-purple-600/25 text-purple-300'
              }`}>
                <div>
                  <strong>{activeAlert.title}</strong>
                  <p className="text-white/55 m-0">{activeAlert.message}</p>
                  <span className="text-[0.72rem] text-white/30 mt-1.5 block">{new Date(activeAlert.timestamp || 0).toLocaleTimeString('th-TH')}</span>
                </div>
              </div>
            </section>
          )}
        </main>
      )}

      {/* ===== FULLSCREEN EMERGENCY ALERT OVERLAY ===== */}
      {activeAlert && view === 'attendee' && (
        <div className={`fixed inset-0 flex items-center justify-center z-[500] p-6 bg-gradient-to-b animate-in fade-in ${
          activeAlert.type === 'emergency' ? 'from-red-950/97 to-[#0a0e1a]/98' :
          activeAlert.type === 'keynote' ? 'from-blue-950/97 to-[#0a0e1a]/98' :
          activeAlert.type === 'session' ? 'from-cyan-950/97 to-[#0a0e1a]/98' :
          'from-purple-950/97 to-[#0a0e1a]/98'
        }`}>
          <div className="max-w-[380px] w-full text-center">
            <div className={`inline-flex items-center gap-2 py-1.5 px-4 rounded-full text-[0.7rem] font-bold tracking-widest mb-6 border ${
              activeAlert.type === 'emergency' ? 'bg-red-600/25 border-red-600/40 text-red-300' :
              activeAlert.type === 'keynote' ? 'bg-blue-600/25 border-blue-600/40 text-blue-300' :
              activeAlert.type === 'session' ? 'bg-cyan-600/25 border-cyan-600/40 text-cyan-300' :
              'bg-purple-600/25 border-purple-600/40 text-purple-300'
            }`}>
              <AlertTriangle size={16} />
              <span>{(alertTypeConfig[activeAlert.type]?.label || 'ALERT').toUpperCase()}</span>
            </div>
            <h2 className="text-2xl font-bold leading-snug mb-3.5 text-white">{activeAlert.title}</h2>
            <p className="text-[0.95rem] leading-relaxed text-white/75 mb-5">{activeAlert.message}</p>
            {activeAlert.zone && activeAlert.zone !== 'all' && (
              <div className="inline-flex items-center gap-1.5 text-[0.78rem] text-white/50 mb-2">
                <MapPin size={14} /><span>Zone: {activeAlert.zone}</span>
              </div>
            )}
            <div className="inline-flex items-center gap-1.5 text-[0.75rem] text-white/35">
              <Clock size={13} />
              {new Date(activeAlert.timestamp || 0).toLocaleTimeString('th-TH')}
            </div>
            <button
              className="w-full mt-6 py-3.5 text-[0.9rem] font-semibold rounded-xl bg-white/12 text-white border border-white/15 backdrop-blur-sm cursor-pointer transition-colors hover:bg-white/20 active:bg-white/20 inline-flex items-center justify-center gap-2"
              onClick={() => {
                if (activeAlert) {
                  localStorage.setItem('gastech_dismissed_alert', String(activeAlert.timestamp));
                }
                setActiveAlert(null);
              }}
            >
              Dismiss <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
