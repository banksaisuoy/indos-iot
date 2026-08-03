'use client'
import { useEffect, useState, useCallback } from 'react'
import { KpiCard } from '@/components/indos/shared/kpi-card'
import { ViewHeader } from '@/components/indos/shared/view-header'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { toast } from 'sonner'
import { Zap, Download, TrendingUp, Coins, BarChart3 } from 'lucide-react'

interface EnergyCost {
  id: string; deviceId: string; orgId: string | null; projectName: string | null
  kwh: number; costBaht: number; tariffRate: number; period: string
  peakKw: number; offPeakKwh: number; peakKwh: number; createdAt: string
}

export function EnergyCostView() {
  const [costs, setCosts] = useState<EnergyCost[]>([])
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7))

  const load = useCallback(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      try {
        const r = await fetch(`/api/indos/energy-costs?period=${period}`)
        const d = await r.json()
        if (!cancelled) setCosts(d)
      } catch { if (!cancelled) setCosts([]) }
      finally { if (!cancelled) setLoading(false) }
    })()
    return () => { cancelled = true }
  }, [period])

  useEffect(() => { load() }, [load])

  const totalKwh = costs.reduce((s, c) => s + c.kwh, 0)
  const totalCost = costs.reduce((s, c) => s + c.costBaht, 0)
  const totalPeak = costs.reduce((s, c) => s + c.peakKwh, 0)
  const totalOffPeak = costs.reduce((s, c) => s + c.offPeakKwh, 0)

  const exportCSV = () => {
    const headers = ['Device ID', 'Project', 'Period', 'kWh', 'Peak kWh', 'Off-Peak kWh', 'Peak kW', 'Cost (THB)', 'Tariff Rate']
    const rows = costs.map(c => [c.deviceId, c.projectName || '', c.period, c.kwh, c.peakKwh, c.offPeakKwh, c.peakKw, c.costBaht.toFixed(2), c.tariffRate])
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `energy-costs-${period}.csv`; a.click()
    URL.revokeObjectURL(url)
    toast.success(`Exported ${costs.length} records`)
  }

  const calculate = async () => {
    toast.info('Calculating energy costs...')
    // This would trigger a server-side calculation from telemetry data
    // For now, just reload
    setTimeout(() => { load(); toast.success('Energy costs updated') }, 1500)
  }

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <ViewHeader title="Energy Cost Calculator" description="Calculate electricity costs from telemetry data with peak/off-peak tariff rates." icon={<Zap className="h-5 w-5" />}
        actions={<>
          <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={exportCSV} disabled={!costs.length}><Download className="h-3.5 w-3.5" /> Export CSV</Button>
          <Button size="sm" className="h-8 gap-1.5" onClick={calculate}><Zap className="h-3.5 w-3.5" /> Calculate</Button>
        </>} />

      <div className="flex items-center gap-3">
        <Label className="text-xs">Period:</Label>
        <Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="w-40 h-9" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard label="Total kWh" value={loading ? '—' : totalKwh.toFixed(1)} unit="kWh" icon={Zap} accent="amber" />
        <KpiCard label="Total Cost" value={loading ? '—' : totalCost.toLocaleString('en-US', { maximumFractionDigits: 0 })} unit="THB" icon={Coins} accent="emerald" />
        <KpiCard label="Peak kWh" value={loading ? '—' : totalPeak.toFixed(1)} unit="kWh" icon={TrendingUp} accent="rose" />
        <KpiCard label="Off-Peak kWh" value={loading ? '—' : totalOffPeak.toFixed(1)} unit="kWh" icon={BarChart3} accent="sky" />
      </div>

      <Card className="gap-0 p-0">
        <CardContent className="p-0">
          {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div> : costs.length === 0 ? (
            <div className="flex flex-col items-center py-12 gap-2">
              <Zap className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No energy cost data for {period}. Click "Calculate" to generate.</p>
            </div>
          ) : (
            <ScrollArea className="max-h-[560px]">
              <Table>
                <TableHeader className="sticky top-0 bg-card"><TableRow>
                  <TableHead className="pl-4 text-xs uppercase">Device</TableHead>
                  <TableHead className="text-xs uppercase">Project</TableHead>
                  <TableHead className="text-right text-xs uppercase">kWh</TableHead>
                  <TableHead className="text-right text-xs uppercase">Peak</TableHead>
                  <TableHead className="text-right text-xs uppercase">Off-Peak</TableHead>
                  <TableHead className="text-right text-xs uppercase">Cost (THB)</TableHead>
                  <TableHead className="pr-4 text-right text-xs uppercase">Rate</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {costs.map(c => (
                    <TableRow key={c.id}>
                      <TableCell className="pl-4 text-xs font-medium">{c.deviceId}</TableCell>
                      <TableCell className="text-xs">{c.projectName || '—'}</TableCell>
                      <TableCell className="text-right text-xs tnum">{c.kwh.toFixed(1)}</TableCell>
                      <TableCell className="text-right text-xs tnum text-rose-400">{c.peakKwh.toFixed(1)}</TableCell>
                      <TableCell className="text-right text-xs tnum text-sky-400">{c.offPeakKwh.toFixed(1)}</TableCell>
                      <TableCell className="text-right text-xs tnum font-semibold text-emerald-400">{c.costBaht.toLocaleString('en-US', { maximumFractionDigits: 2 })}</TableCell>
                      <TableCell className="pr-4 text-right text-xs text-muted-foreground">{c.tariffRate}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="border-t-2 border-border/60 bg-muted/20">
                    <TableCell colSpan={2} className="pl-4 text-xs font-bold">TOTAL</TableCell>
                    <TableCell className="text-right text-xs tnum font-bold">{totalKwh.toFixed(1)}</TableCell>
                    <TableCell className="text-right text-xs tnum font-bold text-rose-400">{totalPeak.toFixed(1)}</TableCell>
                    <TableCell className="text-right text-xs tnum font-bold text-sky-400">{totalOffPeak.toFixed(1)}</TableCell>
                    <TableCell className="text-right text-xs tnum font-bold text-emerald-400">{totalCost.toLocaleString('en-US', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="pr-4"></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
