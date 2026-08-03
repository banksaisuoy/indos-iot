import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withErrorHandler } from '@/lib/api'
import { apiHandler, RATE_LIMITS } from '@/lib/api-handler'
import { orgScope } from '@/lib/org-scope'
import { getOrgId } from '@/lib/org-scope'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

// GET: List notification channels
export const GET = withErrorHandler(apiHandler('viewer', RATE_LIMITS.read, async (_req, session) => {
  const where = orgScope(session)
  const channels = await db.notificationChannel.findMany({ where, orderBy: { createdAt: 'desc' } })
  return NextResponse.json(channels)
}))

// POST: Create a notification channel (admin/engineer)
export const POST = withErrorHandler(apiHandler('engineer', RATE_LIMITS.write, async (req: NextRequest, session) => {
  const body = await req.json()
  const { name, type, config, enabled } = body
  if (!name || !type) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'name and type required' }, { status: 422 })

  const channel = await db.notificationChannel.create({
    data: {
      name,
      type, // line | email | sms | webhook | slack
      config: typeof config === 'string' ? config : JSON.stringify(config || {}),
      enabled: enabled !== false,
      orgId: getOrgId(session),
    },
  })
  return NextResponse.json(channel, { status: 201 })
}))

// PATCH: Update channel
export const PATCH = withErrorHandler(apiHandler('engineer', RATE_LIMITS.write, async (req: NextRequest) => {
  const body = await req.json()
  const { id, name, type, config, enabled } = body
  if (!id) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'id required' }, { status: 422 })

  const channel = await db.notificationChannel.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(type !== undefined ? { type } : {}),
      ...(config !== undefined ? { config: typeof config === 'string' ? config : JSON.stringify(config) } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
    },
  })
  return NextResponse.json(channel)
}))

// DELETE: Remove channel
export const DELETE = withErrorHandler(apiHandler('admin', RATE_LIMITS.write, async (req: NextRequest) => {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'id required' }, { status: 422 })

  await db.notificationChannel.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}))
