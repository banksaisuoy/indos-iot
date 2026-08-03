'use client'
import { useEffect, useState, useCallback } from 'react'
import { KpiCard } from '@/components/indos/shared/kpi-card'
import { ViewHeader } from '@/components/indos/shared/view-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { Bell, Plus, Trash2, MessageCircle, Mail, Webhook, Slack, Send } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Channel {
  id: string
  name: string
  type: string
  config: string
  enabled: boolean
  createdAt: string
}

const TYPE_ICON: Record<string, any> = { line: MessageCircle, email: Mail, webhook: Webhook, slack: Slack, sms: Send }
const TYPE_STYLE: Record<string, string> = {
  line: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/30',
  email: 'bg-sky-500/15 text-sky-400 ring-sky-500/30',
  webhook: 'bg-amber-500/15 text-amber-400 ring-amber-500/30',
  slack: 'bg-violet-500/15 text-violet-400 ring-violet-500/30',
  sms: 'bg-rose-500/15 text-rose-400 ring-rose-500/30',
}

export function AlertRoutingView() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [newChannel, setNewChannel] = useState({ name: '', type: 'line', token: '', url: '' })

  const load = useCallback(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      try {
        const r = await fetch('/api/indos/notification-channels')
        const d = await r.json()
        if (!cancelled) setChannels(d)
      } catch { if (!cancelled) setChannels([]) }
      finally { if (!cancelled) setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [])

  useEffect(() => { load() }, [load])

  const createChannel = async () => {
    const config: any = {}
    if (newChannel.type === 'line') config.token = newChannel.token
    if (newChannel.type === 'webhook') { config.url = newChannel.url; config.secret = '' }
    if (newChannel.type === 'slack') config.webhookUrl = newChannel.url

    const res = await fetch('/api/indos/notification-channels', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newChannel.name, type: newChannel.type, config }),
    })
    if (res.ok) {
      toast.success('Channel created')
      setCreateOpen(false)
      setNewChannel({ name: '', type: 'line', token: '', url: '' })
      load()
    } else { toast.error('Failed to create channel') }
  }

  const toggleChannel = async (id: string, enabled: boolean) => {
    await fetch('/api/indos/notification-channels', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, enabled }),
    })
    load()
  }

  const deleteChannel = async (id: string) => {
    if (!confirm('Delete this notification channel?')) return
    await fetch(`/api/indos/notification-channels?id=${id}`, { method: 'DELETE' })
    toast.success('Channel deleted')
    load()
  }

  const testChannel = async (channel: Channel) => {
    const res = await fetch('/api/indos/notification-channels/test', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channelId: channel.id }),
    })
    if (res.ok) toast.success(`Test notification sent to ${channel.name}`)
    else toast.error('Test failed — check channel config')
  }

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <ViewHeader title="Alert Routing" description="Configure notification channels for alarm alerts — LINE Notify, Email, Webhook, Slack." icon={<Bell className="h-5 w-5" />}
        actions={<Button size="sm" className="h-8 gap-1.5" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> Add Channel</Button>} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard label="Active Channels" value={loading ? '—' : channels.filter(c => c.enabled).length} icon={Bell} accent="emerald" />
        <KpiCard label="LINE Notify" value={loading ? '—' : channels.filter(c => c.type === 'line').length} icon={MessageCircle} accent="emerald" />
        <KpiCard label="Webhooks" value={loading ? '—' : channels.filter(c => c.type === 'webhook').length} icon={Webhook} accent="amber" />
        <KpiCard label="Total" value={loading ? '—' : channels.length} icon={Send} accent="sky" />
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Card key={i} className="h-36 animate-pulse bg-muted/30" />)
        ) : channels.length === 0 ? (
          <Card className="col-span-full p-8 text-center">
            <Bell className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm text-muted-foreground">No notification channels yet. Add one to receive alarm alerts.</p>
          </Card>
        ) : (
          channels.map(ch => {
            const Icon = TYPE_ICON[ch.type] || Send
            let config: any = {}; try { config = JSON.parse(ch.config) } catch {}
            return (
              <Card key={ch.id} className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className={cn('flex h-9 w-9 items-center justify-center rounded-md ring-1', TYPE_STYLE[ch.type] || TYPE_STYLE.webhook)}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{ch.name}</p>
                      <Badge variant="outline" className={cn('mt-0.5 capitalize ring-1', TYPE_STYLE[ch.type])}>{ch.type}</Badge>
                    </div>
                  </div>
                  <Switch checked={ch.enabled} onCheckedChange={(v) => toggleChannel(ch.id, v)} />
                </div>
                <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {ch.type === 'line' && <p>Token: {config.token ? config.token.slice(0, 8) + '...' : 'not set'}</p>}
                  {ch.type === 'webhook' && <p>URL: {config.url ? config.url.slice(0, 40) + '...' : 'not set'}</p>}
                  {ch.type === 'slack' && <p>Webhook: {config.webhookUrl ? 'configured' : 'not set'}</p>}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={() => testChannel(ch)}>Test</Button>
                  <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs text-rose-400" onClick={() => deleteChannel(ch.id)}><Trash2 className="h-3 w-3" /></Button>
                </div>
              </Card>
            )
          })
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Notification Channel</DialogTitle>
            <DialogDescription>Configure where alarm alerts are sent.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div><Label>Channel Name</Label><Input value={newChannel.name} onChange={(e) => setNewChannel({ ...newChannel, name: e.target.value })} placeholder="Factory Floor Alerts" /></div>
            <div><Label>Type</Label>
              <Select value={newChannel.type} onValueChange={(v) => setNewChannel({ ...newChannel, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="line">LINE Notify</SelectItem>
                  <SelectItem value="webhook">Webhook</SelectItem>
                  <SelectItem value="slack">Slack</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(newChannel.type === 'line') && <div><Label>LINE Notify Token</Label><Input value={newChannel.token} onChange={(e) => setNewChannel({ ...newChannel, token: e.target.value })} placeholder="Get from https://notify-bot.line.me/" /></div>}
            {(newChannel.type === 'webhook' || newChannel.type === 'slack') && <div><Label>{newChannel.type === 'slack' ? 'Slack Webhook URL' : 'Webhook URL'}</Label><Input value={newChannel.url} onChange={(e) => setNewChannel({ ...newChannel, url: e.target.value })} placeholder="https://..." /></div>}
          </div>
          <DialogFooter><Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button><Button size="sm" onClick={createChannel}>Create</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
