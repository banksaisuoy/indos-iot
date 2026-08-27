import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withErrorHandler } from '@/lib/api'
import { queryTelemetry, isInfluxAvailable } from '@/lib/influx'
import { authedHandler, RATE_LIMITS } from '@/lib/api-handler'
import { getOrgId } from '@/lib/org-scope'

/**
 * GET /api/indos/telemetry/[deviceId]?metric=xxx&range=24h
 * Tries InfluxDB first, falls back to SQLite.
 */
export const GET = withErrorHandler(authedHandler(RATE_LIMITS.read, async (req: NextRequest, session) => {
  const url = new URL(req.url)
  const parts = url.pathname.split('/')
  const deviceId = parts[parts.length - 1]
  const { searchParams } = url
  const metric = searchParams.get('metric') || undefined
  const range = searchParams.get('range') || '24h'
  const orgId = getOrgId(session)

  // Device IDs are not sufficient authorization. Resolve the device through
  // its project before touching either telemetry backend, otherwise a user
  // could read another tenant's time-series by guessing an ID.
  const device = await db.device.findUnique({
    where: { id: deviceId },
    select: { id: true, project: { select: { orgId: true } } },
  })
  if (!device || (orgId && device.project?.orgId !== orgId)) {
    return NextResponse.json({ error: 'NOT_FOUND', message: 'Device not found' }, { status: 404 })
  }

  if (isInfluxAvailable()) {
    const points = await queryTelemetry({ deviceId, orgId, metric, range, limit: 240 })
    if (points.length > 0) return NextResponse.json(points)
  }

  const points = await db.telemetry.findMany({
    where: { deviceId, ...(orgId ? { orgId } : {}), ...(metric ? { metric } : {}) },
    orderBy: { ts: 'desc' },
    take: 240,
  })
  return NextResponse.json(points.reverse())
}) as any)
