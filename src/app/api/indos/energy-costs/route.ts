import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withErrorHandler } from '@/lib/api'
import { apiHandler, RATE_LIMITS } from '@/lib/api-handler'
import { orgScope } from '@/lib/org-scope'

// GET: List energy cost records (optionally filtered by period/device)
export const GET = withErrorHandler(apiHandler('viewer', RATE_LIMITS.read, async (req: NextRequest, session) => {
  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') // "2026-07"
  const deviceId = searchParams.get('deviceId')
  const where = {
    ...orgScope(session),
    ...(period ? { period } : {}),
    ...(deviceId ? { deviceId } : {}),
  }
  const costs = await db.energyCost.findMany({ where, orderBy: { period: 'desc' }, take: 200 })
  return NextResponse.json(costs)
}))

// POST: Calculate + store energy cost for a period
export const POST = withErrorHandler(apiHandler('engineer', RATE_LIMITS.write, async (req: NextRequest, session) => {
  const body = await req.json()
  const { deviceId, period, kwh, peakKwh, offPeakKwh, peakKw, tariffRate, projectName } = body
  if (!deviceId || !period || kwh === undefined) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'deviceId, period, kwh required' }, { status: 422 })
  }

  // Get tariff (use provided rate or default)
  const rate = tariffRate || 4.5
  const peakRate = 5.8
  const offPeakRate = 3.2
  const serviceCharge = 312.24

  // Calculate cost
  const peakCost = (peakKwh || 0) * peakRate
  const offPeakCost = (offPeakKwh || 0) * offPeakRate
  const energyCost = peakCost + offPeakCost + serviceCharge

  // Upsert (one record per device per period)
  const existing = await db.energyCost.findFirst({ where: { deviceId, period } })
  let record
  if (existing) {
    record = await db.energyCost.update({
      where: { id: existing.id },
      data: { kwh, costBaht: energyCost, tariffRate: rate, peakKw: peakKw || 0, offPeakKwh: offPeakKwh || 0, peakKwh: peakKwh || 0, projectName },
    })
  } else {
    record = await db.energyCost.create({
      data: {
        deviceId,
        orgId: (session.user as any)?.orgId || null,
        projectName,
        kwh,
        costBaht: energyCost,
        tariffRate: rate,
        period,
        peakKw: peakKw || 0,
        offPeakKwh: offPeakKwh || 0,
        peakKwh: peakKwh || 0,
      },
    })
  }

  return NextResponse.json({ ...record, costBreakdown: { peakCost, offPeakCost, serviceCharge, total: energyCost } })
}))
