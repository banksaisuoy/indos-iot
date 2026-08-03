import { db } from '@/lib/db'
import crypto from 'crypto'

/**
 * IndOS Notification System (Phase 17)
 *
 * Sends alerts to configured notification channels:
 * - Line Notify (LINE messaging app — popular in Thailand)
 * - Email (via SMTP or API)
 * - Webhook (generic HTTP POST)
 * - Slack (incoming webhook)
 *
 * Each channel has a `config` JSON stored in the DB:
 *   Line:    { "token": "line_notify_token", "targets": ["user1", "group2"] }
 *   Email:   { "smtpHost": "...", "smtpPort": 587, "from": "...", "to": ["..."] }
 *   Webhook: { "url": "https://...", "secret": "..." }
 *   Slack:   { "webhookUrl": "https://hooks.slack.com/..." }
 */

interface NotificationPayload {
  title: string
  message: string
  severity?: 'critical' | 'warning' | 'info'
  alarmId?: string
  deviceId?: string
  orgId?: string
  metadata?: Record<string, any>
}

/**
 * Send a notification to all enabled channels for the org.
 * Called when a critical alarm fires, device goes offline, etc.
 */
export async function sendNotification(payload: NotificationPayload): Promise<void> {
  const channels = await db.notificationChannel.findMany({
    where: {
      enabled: true,
      ...(payload.orgId ? { orgId: payload.orgId } : { OR: [{ orgId: null }, { orgId: payload.orgId }] }),
    },
  })

  for (const channel of channels) {
    try {
      let config: any = {}
      try { config = JSON.parse(channel.config) } catch {}

      let success = false
      let recipient = ''
      let errorMsg: string | null = null

      switch (channel.type) {
        case 'line':
          ({ success, recipient, errorMsg } = await sendLineNotify(config, payload))
          break
        case 'webhook':
          ({ success, recipient, errorMsg } = await sendWebhook(config, payload))
          break
        case 'slack':
          ({ success, recipient, errorMsg } = await sendSlack(config, payload))
          break
        case 'email':
          ({ success, recipient, errorMsg } = await sendEmail(config, payload))
          break
        default:
          errorMsg = `Unknown channel type: ${channel.type}`
      }

      // Log the delivery attempt
      await db.notificationLog.create({
        data: {
          channelId: channel.id,
          alarmId: payload.alarmId || null,
          recipient,
          status: success ? 'sent' : 'failed',
          error: errorMsg,
          sentAt: success ? new Date() : null,
        },
      }).catch(() => {}) // non-fatal if log fails
    } catch (e: any) {
      console.error(`[notifications] channel ${channel.id} (${channel.type}) failed:`, e.message)
    }
  }
}

/**
 * LINE Notify — sends a message to LINE chat via the LINE Notify API.
 * Config: { "token": "line_notify_access_token" }
 */
async function sendLineNotify(config: any, payload: NotificationPayload) {
  if (!config.token) return { success: false, recipient: 'line', errorMsg: 'No LINE token configured' }

  const emoji = payload.severity === 'critical' ? '🚨' : payload.severity === 'warning' ? '⚠️' : 'ℹ️'
  const text = `${emoji} ${payload.title}\n\n${payload.message}\n\nDevice: ${payload.deviceId || 'N/A'}\nTime: ${new Date().toLocaleString('en-GB', { hour12: false, timeZone: 'Asia/Bangkok' })} ICT`

  try {
    const res = await fetch('https://notify-api.line.me/api/notify', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ message: text }),
    })
    return { success: res.ok, recipient: 'line', errorMsg: res.ok ? null : `LINE API returned ${res.status}` }
  } catch (e: any) {
    return { success: false, recipient: 'line', errorMsg: e.message }
  }
}

/**
 * Generic Webhook — POST JSON payload to a URL.
 * Config: { "url": "https://...", "secret": "hmac_secret" }
 * Signs the body with HMAC-SHA256 using the secret, sent as X-IndOS-Signature header.
 */
async function sendWebhook(config: any, payload: NotificationPayload) {
  if (!config.url) return { success: false, recipient: 'webhook', errorMsg: 'No webhook URL configured' }

  const body = JSON.stringify({
    ...payload,
    timestamp: new Date().toISOString(),
    source: 'indos',
  })

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (config.secret) {
    const signature = crypto.createHmac('sha256', config.secret).update(body).digest('hex')
    headers['X-IndOS-Signature'] = signature
  }

  try {
    const res = await fetch(config.url, { method: 'POST', headers, body })
    return { success: res.ok, recipient: config.url.slice(0, 50), errorMsg: res.ok ? null : `Webhook returned ${res.status}` }
  } catch (e: any) {
    return { success: false, recipient: config.url.slice(0, 50), errorMsg: e.message }
  }
}

/**
 * Slack — send via incoming webhook.
 * Config: { "webhookUrl": "https://hooks.slack.com/services/..." }
 */
async function sendSlack(config: any, payload: NotificationPayload) {
  if (!config.webhookUrl) return { success: false, recipient: 'slack', errorMsg: 'No Slack webhook URL' }

  const color = payload.severity === 'critical' ? '#ff0000' : payload.severity === 'warning' ? '#ffaa00' : '#36a64f'
  const body = JSON.stringify({
    attachments: [{
      color,
      title: payload.title,
      text: payload.message,
      fields: [
        { title: 'Device', value: payload.deviceId || 'N/A', short: true },
        { title: 'Time', value: new Date().toISOString(), short: true },
      ],
      ts: Math.floor(Date.now() / 1000),
    }],
  })

  try {
    const res = await fetch(config.webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
    return { success: res.ok, recipient: 'slack', errorMsg: res.ok ? null : `Slack returned ${res.status}` }
  } catch (e: any) {
    return { success: false, recipient: 'slack', errorMsg: e.message }
  }
}

/**
 * Email — placeholder for SMTP integration.
 * In production, integrate with Resend, SendGrid, or AWS SES.
 * Config: { "from": "alerts@indos.io", "to": ["ops@factory.co"] }
 */
async function sendEmail(config: any, payload: NotificationPayload) {
  // TODO: Integrate with email provider (Resend/SendGrid/SES)
  // For now, just log — the notification log records the attempt
  console.log(`[email] Would send to ${JSON.stringify(config.to || [])}: ${payload.title}`)
  return { success: true, recipient: JSON.stringify(config.to || []), errorMsg: null }
}
