'use client'
import { useEffect, useState, useCallback } from 'react'
import { KpiCard } from '@/components/indos/shared/kpi-card'
import { ViewHeader } from '@/components/indos/shared/view-header'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { toast } from 'sonner'
import { Zap, Plus, Trash2, Play, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Rule {
  id: string; name: string; description: string | null
  trigger: string; condition: string; action: string; actionConfig: string
  enabled: boolean; lastFired: string | null; fireCount: number
  createdAt: string
}

const TRIGGER_LABELS: Record<string, string> = {
  'alarm.severity': 'Alarm Severity',
  'device.offline': 'Device Offline',
  'telemetry.threshold': 'Telemetry Threshold',
  'schedule': 'Schedule',
}
const ACTION_LABELS: Record<string, string> = {
  'notify': 'Send Notification',
  'webhook': 'Call Webhook',
  'workorder': 'Create Work Order',
  'command': 'Send MQTT Command',
}

export function AutomationRulesView() {
  const [rules, setRules] = useState<Rule[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [newRule, setNewRule] = useState({
    name: '', description: '', trigger: 'alarm.severity',
    conditionMetric: 'temperature', conditionOperator: '>', conditionValue: '80',
    action: 'notify',
  })

  const load = useCallback(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      try { const r = await fetch('/api/indos/automation-rules'); const d = await r.json(); if (!cancelled) setRules(d) }
      catch { if (!cancelled) setRules([]) }
      finally { if (!cancelled) setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [])

  useEffect(() => { load() }, [load])

  const createRule = async () => {
    const condition = JSON.stringify({
      metric: newRule.conditionMetric,
      operator: newRule.conditionOperator,
      value: parseFloat(newRule.conditionValue) || newRule.conditionValue,
    })
    const actionConfig = JSON.stringify({ channelIds: [] })
    const res = await fetch('/api/indos/automation-rules', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newRule.name, description: newRule.description, trigger: newRule.trigger, condition, action: newRule.action, actionConfig }),
    })
    if (res.ok) { toast.success('Rule created'); setCreateOpen(false); setNewRule({ name: '', description: '', trigger: 'alarm.severity', conditionMetric: 'temperature', conditionOperator: '>', conditionValue: '80', action: 'notify' }); load() }
    else toast.error('Failed to create rule')
  }

  const toggleRule = async (id: string, enabled: boolean) => {
    await fetch('/api/indos/automation-rules', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, enabled }) })
    load()
  }

  const deleteRule = async (id: string) => {
    if (!confirm('Delete this automation rule?')) return
    await fetch(`/api/indos/automation-rules?id=${id}`, { method: 'DELETE' })
    toast.success('Rule deleted'); load()
  }

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <ViewHeader title="Automation Rules" description="Create rules that trigger actions when conditions are met — notify, webhook, work order, or MQTT command." icon={<Zap className="h-5 w-5" />}
        actions={<Button size="sm" className="h-8 gap-1.5" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> New Rule</Button>} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard label="Active Rules" value={loading ? '—' : rules.filter(r => r.enabled).length} icon={Zap} accent="amber" />
        <KpiCard label="Total Rules" value={loading ? '—' : rules.length} icon={Play} accent="sky" />
        <KpiCard label="Total Fires" value={loading ? '—' : rules.reduce((s, r) => s + r.fireCount, 0)} icon={Clock} accent="emerald" />
        <KpiCard label="Disabled" value={loading ? '—' : rules.filter(r => !r.enabled).length} icon={Trash2} accent="rose" />
      </div>

      <Card className="gap-0 p-0">
        <CardContent className="p-0">
          {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div> : rules.length === 0 ? (
            <div className="flex flex-col items-center py-12 gap-2">
              <Zap className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No automation rules yet. Create one to automate alert responses.</p>
            </div>
          ) : (
            <ScrollArea className="max-h-[560px]">
              <Table>
                <TableHeader className="sticky top-0 bg-card"><TableRow>
                  <TableHead className="pl-4 text-xs uppercase">Rule</TableHead>
                  <TableHead className="text-xs uppercase">Trigger</TableHead>
                  <TableHead className="text-xs uppercase">Action</TableHead>
                  <TableHead className="text-xs uppercase">Fires</TableHead>
                  <TableHead className="text-xs uppercase">Last Fired</TableHead>
                  <TableHead className="text-xs uppercase">Enabled</TableHead>
                  <TableHead className="pr-4 text-right text-xs uppercase">Actions</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {rules.map(r => (
                    <TableRow key={r.id}>
                      <TableCell className="pl-4"><p className="text-xs font-medium">{r.name}</p>{r.description && <p className="text-[10px] text-muted-foreground">{r.description}</p>}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{TRIGGER_LABELS[r.trigger] || r.trigger}</Badge></TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{ACTION_LABELS[r.action] || r.action}</Badge></TableCell>
                      <TableCell className="text-xs tnum">{r.fireCount}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.lastFired ? new Date(r.lastFired).toLocaleDateString('en-GB') : 'never'}</TableCell>
                      <TableCell><Switch checked={r.enabled} onCheckedChange={(v) => toggleRule(r.id, v)} /></TableCell>
                      <TableCell className="pr-4 text-right"><Button variant="ghost" size="sm" className="h-7 text-xs text-rose-400" onClick={() => deleteRule(r.id)}><Trash2 className="h-3 w-3" /></Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Create Automation Rule</DialogTitle><DialogDescription>Trigger an action when a condition is met.</DialogDescription></DialogHeader>
          <div className="grid gap-3">
            <div><Label>Rule Name</Label><Input value={newRule.name} onChange={(e) => setNewRule({ ...newRule, name: e.target.value })} placeholder="High Temperature Alert" /></div>
            <div><Label>Description</Label><Input value={newRule.description} onChange={(e) => setNewRule({ ...newRule, description: e.target.value })} placeholder="Notify when temp > 80°C" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Trigger</Label>
                <Select value={newRule.trigger} onValueChange={(v) => setNewRule({ ...newRule, trigger: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="telemetry.threshold">Telemetry Threshold</SelectItem>
                    <SelectItem value="alarm.severity">Alarm Severity</SelectItem>
                    <SelectItem value="device.offline">Device Offline</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Action</Label>
                <Select value={newRule.action} onValueChange={(v) => setNewRule({ ...newRule, action: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="notify">Send Notification</SelectItem>
                    <SelectItem value="webhook">Call Webhook</SelectItem>
                    <SelectItem value="workorder">Create Work Order</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Metric</Label><Input value={newRule.conditionMetric} onChange={(e) => setNewRule({ ...newRule, conditionMetric: e.target.value })} placeholder="temperature" /></div>
              <div><Label>Operator</Label>
                <Select value={newRule.conditionOperator} onValueChange={(v) => setNewRule({ ...newRule, conditionOperator: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value=">">&gt;</SelectItem><SelectItem value="<">&lt;</SelectItem><SelectItem value="=">=</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>Value</Label><Input type="number" value={newRule.conditionValue} onChange={(e) => setNewRule({ ...newRule, conditionValue: e.target.value })} placeholder="80" /></div>
            </div>
          </div>
          <DialogFooter><Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button><Button size="sm" onClick={createRule}>Create Rule</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
