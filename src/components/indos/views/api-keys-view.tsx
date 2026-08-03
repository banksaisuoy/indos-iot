'use client'
import { useEffect, useState, useCallback } from 'react'
import { KpiCard } from '@/components/indos/shared/kpi-card'
import { ViewHeader } from '@/components/indos/shared/view-header'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { toast } from 'sonner'
import { Key, Plus, Trash2, Copy, Clock, CheckCircle2, AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ApiKey {
  id: string
  deviceId: string
  keyPrefix: string
  name: string
  scopes: string
  lastUsedAt: string | null
  expiresAt: string | null
  createdAt: string
  createdBy: string | null
}

interface Device { id: string; name: string; mac: string; type: string; project?: { name: string } | null }

export function ApiKeysView() {
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [newKey, setNewKey] = useState({ deviceId: '', name: 'default', scopes: 'telemetry:publish', expiresInDays: '' })
  const [createdKey, setCreatedKey] = useState<string | null>(null)

  const load = useCallback(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      try {
        const [kr, dr] = await Promise.all([
          fetch('/api/indos/device-apikeys'),
          fetch('/api/indos/devices'),
        ])
        const [k, d] = await Promise.all([kr.json(), dr.json()])
        if (!cancelled) { setKeys(k); setDevices(d) }
      } catch { if (!cancelled) setKeys([]) }
      finally { if (!cancelled) setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [])

  useEffect(() => { load() }, [load])

  const createKey = async () => {
    const res = await fetch('/api/indos/device-apikeys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: newKey.deviceId, name: newKey.name, scopes: newKey.scopes, expiresInDays: newKey.expiresInDays ? parseInt(newKey.expiresInDays) : undefined }),
    })
    if (res.ok) {
      const data = await res.json()
      setCreatedKey(data.apiKey)
      setCreateOpen(false)
      setNewKey({ deviceId: '', name: 'default', scopes: 'telemetry:publish', expiresInDays: '' })
      toast.success('API key created — save it now!')
      load()
    } else { toast.error('Failed to create API key') }
  }

  const revokeKey = async (id: string) => {
    if (!confirm('Revoke this API key? The device will no longer be able to authenticate.')) return
    await fetch(`/api/indos/device-apikeys?id=${id}`, { method: 'DELETE' })
    toast.success('API key revoked')
    load()
  }

  const copyKey = (key: string) => { navigator.clipboard.writeText(key); toast.success('Copied to clipboard') }

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <ViewHeader title="API Key Management" description="Create, manage, and revoke device API keys for MQTT authentication." icon={<Key className="h-5 w-5" />}
        actions={<Button size="sm" className="h-8 gap-1.5" onClick={() => setCreateOpen(true)}><Plus className="h-3.5 w-3.5" /> Generate Key</Button>} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard label="Active Keys" value={loading ? '—' : keys.length} icon={Key} accent="emerald" />
        <KpiCard label="Devices with Keys" value={loading ? '—' : new Set(keys.map(k => k.deviceId)).size} icon={CheckCircle2} accent="sky" />
        <KpiCard label="Expiring (30d)" value={loading ? '—' : keys.filter(k => k.expiresAt && new Date(k.expiresAt).getTime() < Date.now() + 30 * 86400000).length} icon={Clock} accent="amber" />
        <KpiCard label="Never Used" value={loading ? '—' : keys.filter(k => !k.lastUsedAt).length} icon={AlertTriangle} accent="rose" />
      </div>

      <Card className="gap-0 p-0">
        <CardContent className="p-0">
          {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div> : keys.length === 0 ? (
            <div className="flex flex-col items-center py-12 gap-2">
              <Key className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No API keys yet. Generate one for a device.</p>
            </div>
          ) : (
            <ScrollArea className="max-h-[560px]">
              <Table>
                <TableHeader className="sticky top-0 bg-card"><TableRow>
                  <TableHead className="pl-4 text-xs uppercase">Device</TableHead>
                  <TableHead className="text-xs uppercase">Key Prefix</TableHead>
                  <TableHead className="text-xs uppercase">Name</TableHead>
                  <TableHead className="text-xs uppercase">Scopes</TableHead>
                  <TableHead className="text-xs uppercase">Last Used</TableHead>
                  <TableHead className="text-xs uppercase">Expires</TableHead>
                  <TableHead className="pr-4 text-right text-xs uppercase">Actions</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {keys.map(k => (
                    <TableRow key={k.id}>
                      <TableCell className="pl-4 text-xs font-medium">{k.deviceId}</TableCell>
                      <TableCell><code className="text-xs text-primary">{k.keyPrefix}...</code></TableCell>
                      <TableCell className="text-xs">{k.name}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{k.scopes}</Badge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString('en-GB') : 'never'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{k.expiresAt ? new Date(k.expiresAt).toLocaleDateString('en-GB') : 'never'}</TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button variant="ghost" size="sm" className="h-7 text-xs text-rose-400" onClick={() => revokeKey(k.id)}><Trash2 className="h-3 w-3" /></Button>
                      </TableCell>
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
          <DialogHeader><DialogTitle>Generate Device API Key</DialogTitle><DialogDescription>The key will only be shown once — save it securely.</DialogDescription></DialogHeader>
          <div className="grid gap-3">
            <div><Label>Device</Label>
              <Select value={newKey.deviceId} onValueChange={(v) => setNewKey({ ...newKey, deviceId: v })}>
                <SelectTrigger><SelectValue placeholder="Select device" /></SelectTrigger>
                <SelectContent>{devices.map(d => <SelectItem key={d.id} value={d.id}>{d.name} ({d.mac})</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Key Name</Label><Input value={newKey.name} onChange={(e) => setNewKey({ ...newKey, name: e.target.value })} placeholder="default" /></div>
            <div><Label>Scopes</Label><Input value={newKey.scopes} onChange={(e) => setNewKey({ ...newKey, scopes: e.target.value })} placeholder="telemetry:publish" /></div>
            <div><Label>Expires (days, optional)</Label><Input type="number" value={newKey.expiresInDays} onChange={(e) => setNewKey({ ...newKey, expiresInDays: e.target.value })} placeholder="365" /></div>
          </div>
          <DialogFooter><Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button><Button size="sm" onClick={createKey}>Generate</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {createdKey && (
        <Dialog open={!!createdKey} onOpenChange={(o) => !o && setCreatedKey(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>🔑 API Key Created</DialogTitle><DialogDescription>Copy this key now — it cannot be retrieved later.</DialogDescription></DialogHeader>
            <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
              <code className="break-all text-xs text-amber-400">{createdKey}</code>
            </div>
            <DialogFooter><Button size="sm" className="gap-1.5" onClick={() => copyKey(createdKey)}><Copy className="h-3.5 w-3.5" /> Copy Key</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
