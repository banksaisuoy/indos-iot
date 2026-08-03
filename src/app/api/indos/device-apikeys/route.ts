import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withErrorHandler } from '@/lib/api'
import { apiHandler, RATE_LIMITS } from '@/lib/api-handler'
import { orgScope, getOrgId } from '@/lib/org-scope'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

// GET: List API keys for a device (or all if admin)
export const GET = withErrorHandler(apiHandler('viewer', RATE_LIMITS.read, async (req: NextRequest, session) => {
  const { searchParams } = new URL(req.url)
  const deviceId = searchParams.get('deviceId')
  const where = {
    ...orgScope(session),
    ...(deviceId ? { deviceId } : {}),
    revokedAt: null, // only show active keys by default
  }
  const keys = await db.deviceApiKey.findMany({
    where,
    select: {
      id: true,
      deviceId: true,
      keyPrefix: true,
      name: true,
      scopes: true,
      lastUsedAt: true,
      expiresAt: true,
      createdAt: true,
      createdBy: true,
    },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json(keys)
}))

// POST: Create a new API key for a device
export const POST = withErrorHandler(apiHandler('engineer', RATE_LIMITS.write, async (req: NextRequest, session) => {
  const body = await req.json()
  const { deviceId, name, scopes, expiresInDays } = body
  if (!deviceId) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'deviceId required' }, { status: 422 })

  // Verify device exists
  const device = await db.device.findUnique({ where: { id: deviceId }, select: { id: true, project: { select: { orgId: true } } } })
  if (!device) return NextResponse.json({ error: 'NOT_FOUND', message: 'Device not found' }, { status: 404 })

  // Generate a secure API key: indos_<32 random hex chars>
  const randomPart = crypto.randomBytes(24).toString('hex')
  const apiKey = `indos_${randomPart}`
  const keyHash = bcrypt.hashSync(apiKey, 10)
  const keyPrefix = apiKey.slice(0, 12) // "indos_xxxxxxxx"

  // Calculate expiry
  const expiresAt = expiresInDays ? new Date(Date.now() + expiresInDays * 86400000) : null

  const record = await db.deviceApiKey.create({
    data: {
      deviceId,
      keyHash,
      keyPrefix,
      name: name || 'default',
      scopes: scopes || 'telemetry:publish',
      expiresAt,
      createdBy: session.user?.email || 'unknown',
      orgId: getOrgId(session) ?? device.project?.orgId ?? null,
    },
  })

  // Return the full API key ONCE — it's never shown again
  return NextResponse.json({
    id: record.id,
    deviceId,
    keyPrefix,
    name: record.name,
    scopes: record.scopes,
    apiKey, // ⚠️ Only returned once — store securely
    expiresAt,
    message: 'Save this API key now — it cannot be retrieved later.',
  }, { status: 201 })
}))

// DELETE: Revoke an API key
export const DELETE = withErrorHandler(apiHandler('engineer', RATE_LIMITS.write, async (req: NextRequest) => {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'id required' }, { status: 422 })

  await db.deviceApiKey.update({
    where: { id },
    data: { revokedAt: new Date() },
  })
  return NextResponse.json({ ok: true, message: 'API key revoked' })
}))
