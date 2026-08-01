import { NextRequest, NextResponse } from 'next/server';
import { adminMessaging, adminDatabase } from '@/lib/firebase-admin';

export async function POST(request: NextRequest) {
  try {
    const alertData = await request.json();

    // ดึง FCM tokens ทั้งหมดจาก Realtime Database
    const snapshot = await adminDatabase.ref('fcm_tokens').get();
    if (!snapshot.exists()) {
      return NextResponse.json({ success: false, message: 'No FCM tokens registered' }, { status: 200 });
    }

    const tokensObj = snapshot.val();
    const tokens: string[] = Object.values(tokensObj)
      .map((item: unknown) => (item as { token: string }).token)
      .filter(Boolean);

    if (tokens.length === 0) {
      return NextResponse.json({ success: false, message: 'No valid tokens' }, { status: 200 });
    }

    console.log(`Sending FCM Push to ${tokens.length} devices...`);

    // ใช้ FCM v1 API ผ่าน Firebase Admin SDK
    const message = {
      notification: {
        title: alertData.title || '🚨 GASTECH ALERT',
        body: alertData.message || '',
      },
      data: {
        title: alertData.title || '',
        message: alertData.message || '',
        type: alertData.type || 'emergency',
        zone: alertData.zone || 'all',
        timestamp: String(Date.now()),
      },
      android: {
        priority: 'high' as const,
        notification: {
          sound: 'default',
          channelId: 'gastech-alerts',
          priority: 'max' as const,
          icon: 'ic_notification',
        },
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '86400',
        },
        notification: {
          icon: '/icon/gastech bangkok.jpg',
          badge: '/icon/gastech bangkok.jpg',
          vibrate: [500, 200, 500, 200, 500],
          requireInteraction: true,
          tag: 'gastech-alert',
          renotify: true,
        },
      },
      tokens: tokens,
    };

    const response = await adminMessaging.sendEachForMulticast(message);

    console.log(`FCM: ${response.successCount} sent, ${response.failureCount} failed`);

    // ลบ token ที่ใช้ไม่ได้ออก
    if (response.failureCount > 0) {
      const failedTokens: string[] = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const errorCode = resp.error?.code;
          if (
            errorCode === 'messaging/invalid-registration-token' ||
            errorCode === 'messaging/registration-token-not-registered'
          ) {
            failedTokens.push(tokens[idx]);
          }
        }
      });

      // ลบ token ที่หมดอายุ
      for (const token of failedTokens) {
        const tokenClean = token.replace(/[.#$[\]\/%:]/g, '_');
        await adminDatabase.ref(`fcm_tokens/${tokenClean}`).remove();
        console.log(`Removed expired token: ${tokenClean.substring(0, 20)}...`);
      }
    }

    return NextResponse.json({
      success: true,
      sent: response.successCount,
      failed: response.failureCount,
      total: tokens.length,
    });
  } catch (error) {
    console.error('Error sending FCM push:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}
