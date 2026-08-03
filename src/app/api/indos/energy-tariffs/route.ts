import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withErrorHandler } from '@/lib/api'
import { apiHandler, RATE_LIMITS } from '@/lib/api-handler'
import { orgScope } from '@/lib/org-scope'

// GET: List energy tariffs
export const GET = withErrorHandler(apiHandler('viewer', RATE_LIMITS.read, async (_req, session) => {
  const where = orgScope(session)
  const tariffs = await db.energyTariff.findMany({ where, orderBy: { createdAt: 'desc' } })
  return NextResponse.json(tariffs)
}))

// POST: Create or update tariff
export const POST = withErrorHandler(apiHandler('admin', RATE_LIMITS.write, async (req, session) => {
  const body = await req.json()
  const { name, peakRate, offPeakRate, peakHours, serviceCharge, active } = body

  // If active=true, deactivate all other tariffs for this org
  if (active) {
    const orgId = (session.user as any)?.orgId
    if (orgId) {
      await db.energyTariff.updateMany({ where: { orgId, active: true }, data: { active: false } })
    } else {
      await db.energyTariff.updateMany({ where: { orgId: null, active: true }, data: { active: false } })
    }
  }

  const tariff = await db.energyTariff.create({
    data: {
      name: name || 'Default Tariff',
      peakRate: peakRate || 5.8,
      offPeakRate: offPeakRate || 3.2,
      peakHours: peakHours || '09:00-22:00',
      serviceCharge: serviceCharge || 312.24,
      active: active !== false,
      orgId: (session.user as any)?.orgId || null,
    },
  })
  return NextResponse.json(tariff, { status: 201 })
}))
