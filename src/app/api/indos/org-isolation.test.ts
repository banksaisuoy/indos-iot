import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  currentSession: {
    user: { id: 'user-acme', email: 'engineer@acme.test', role: 'ENGINEER', orgId: 'org-acme' },
  },
  projectFindMany: vi.fn(),
  deviceFindUnique: vi.fn(),
  telemetryFindMany: vi.fn(),
  queryTelemetry: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  db: {
    project: { findMany: mocks.projectFindMany },
    device: { findUnique: mocks.deviceFindUnique },
    telemetry: { findMany: mocks.telemetryFindMany },
  },
}))

vi.mock('@/lib/api', () => ({
  withErrorHandler: (handler: unknown) => handler,
}))

vi.mock('@/lib/api-handler', () => ({
  RATE_LIMITS: { read: { limit: 100, windowMs: 60_000 } },
  apiHandler: (_role: unknown, _rate: unknown, handler: (req: NextRequest, session: typeof mocks.currentSession) => unknown) =>
    (req: NextRequest) => handler(req, mocks.currentSession),
  authedHandler: (_rate: unknown, handler: (req: NextRequest, session: typeof mocks.currentSession) => unknown) =>
    (req: NextRequest) => handler(req, mocks.currentSession),
}))

vi.mock('@/lib/org-scope', () => ({
  getOrgId: (session: typeof mocks.currentSession) => session.user.orgId,
  orgScope: (session: typeof mocks.currentSession) => session.user.orgId ? { orgId: session.user.orgId } : {},
}))

vi.mock('@/lib/influx', () => ({
  isInfluxAvailable: () => false,
  queryTelemetry: mocks.queryTelemetry,
}))

import { GET as topologyGet } from '@/app/api/indos/topology/route'
import { GET as telemetryGet } from '@/app/api/indos/telemetry/[deviceId]/route'

describe('IndOS tenant isolation at API boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.currentSession.user.orgId = 'org-acme'
  })

  it('scopes topology project queries to the authenticated organization', async () => {
    mocks.projectFindMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      expect(where.orgId).toBe('org-acme')
      return (where.factories as { some?: unknown }).some ? [{ id: 'project-acme', orgId: 'org-acme' }] : []
    })

    const response = await topologyGet(new NextRequest('http://localhost/api/indos/topology'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      hierarchical: [{ id: 'project-acme', orgId: 'org-acme' }],
      flat: [],
    })
    expect(mocks.projectFindMany).toHaveBeenCalledTimes(2)
  })

  it('returns 404 and does not query telemetry for a foreign-org device', async () => {
    mocks.deviceFindUnique.mockResolvedValue({
      id: 'device-other',
      project: { orgId: 'org-other' },
    })

    const response = await telemetryGet(new NextRequest('http://localhost/api/indos/telemetry/device-other?metric=temperature'))
    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: 'NOT_FOUND' })
    expect(mocks.telemetryFindMany).not.toHaveBeenCalled()
    expect(mocks.queryTelemetry).not.toHaveBeenCalled()
  })

  it('returns telemetry for an own-org device with an organization-scoped query', async () => {
    mocks.deviceFindUnique.mockResolvedValue({
      id: 'device-acme',
      project: { orgId: 'org-acme' },
    })
    mocks.telemetryFindMany.mockResolvedValue([
      { deviceId: 'device-acme', orgId: 'org-acme', metric: 'temperature', value: 25, ts: new Date('2026-08-27T00:00:00.000Z') },
    ])

    const response = await telemetryGet(new NextRequest('http://localhost/api/indos/telemetry/device-acme?metric=temperature&range=24h'))
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data).toHaveLength(1)
    expect(data[0]).toMatchObject({ deviceId: 'device-acme', orgId: 'org-acme', metric: 'temperature' })
    expect(mocks.telemetryFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { deviceId: 'device-acme', orgId: 'org-acme', metric: 'temperature' },
      take: 240,
    }))
  })
})
