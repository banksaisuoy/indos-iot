import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withErrorHandler } from '@/lib/api'
import { apiHandler, RATE_LIMITS } from '@/lib/api-handler'
import { orgScope, getOrgId } from '@/lib/org-scope'
import { sendNotification } from '@/lib/notifications'

// GET: List automation rules
export const GET = withErrorHandler(apiHandler('viewer', RATE_LIMITS.read, async (_req, session) => {
  const where = orgScope(session)
  const rules = await db.automationRule.findMany({ where, orderBy: { createdAt: 'desc' } })
  return NextResponse.json(rules)
}))

// POST: Create an automation rule
export const POST = withErrorHandler(apiHandler('engineer', RATE_LIMITS.write, async (req: NextRequest, session) => {
  const body = await req.json()
  const { name, description, trigger, condition, action, actionConfig, enabled } = body
  if (!name || !trigger || !action) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'name, trigger, action required' }, { status: 422 })

  const rule = await db.automationRule.create({
    data: {
      name,
      description: description || null,
      trigger,
      condition: typeof condition === 'string' ? condition : JSON.stringify(condition || {}),
      action,
      actionConfig: typeof actionConfig === 'string' ? actionConfig : JSON.stringify(actionConfig || {}),
      enabled: enabled !== false,
      orgId: getOrgId(session),
    },
  })
  return NextResponse.json(rule, { status: 201 })
}))

// PATCH: Update rule
export const PATCH = withErrorHandler(apiHandler('engineer', RATE_LIMITS.write, async (req: NextRequest) => {
  const body = await req.json()
  const { id, name, description, trigger, condition, action, actionConfig, enabled } = body
  if (!id) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'id required' }, { status: 422 })

  const rule = await db.automationRule.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(trigger !== undefined ? { trigger } : {}),
      ...(condition !== undefined ? { condition: typeof condition === 'string' ? condition : JSON.stringify(condition) } : {}),
      ...(action !== undefined ? { action } : {}),
      ...(actionConfig !== undefined ? { actionConfig: typeof actionConfig === 'string' ? actionConfig : JSON.stringify(actionConfig) } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
    },
  })
  return NextResponse.json(rule)
}))

// DELETE: Remove rule
export const DELETE = withErrorHandler(apiHandler('admin', RATE_LIMITS.write, async (req: NextRequest) => {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'id required' }, { status: 422 })

  await db.automationRule.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}))
