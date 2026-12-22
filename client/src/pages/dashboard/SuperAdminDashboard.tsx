import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardDescription } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Shield, Building2, Users, Activity, CheckCircle2, CreditCard, ArrowRight } from 'lucide-react';

export const SuperAdminDashboard: React.FC = () => {
  const [telemetry, setTelemetry] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get('/subscriptions/admin/telemetry')
      .then((res) => {
        if (res.data?.success) setTelemetry(res.data.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const subs: any[] = telemetry?.subscriptions || [];

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-rose-950/30 via-slate-900 to-slate-900 border border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Shield className="w-5 h-5 text-rose-400" />
            <h1 className="text-2xl font-bold text-white tracking-tight">SaaS Super Admin Telemetry</h1>
          </div>
          <p className="text-xs text-slate-400">
            Live Multi-Tenant Licensing, Seat Utilization &amp; Platform Revenue
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="danger">Super Admin Root</Badge>
          <Link to="/super/subscriptions">
            <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
              Manage Licenses
            </Button>
          </Link>
        </div>
      </div>

      {/* Global Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 text-brand-400">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Subscribed Colleges</p>
            <h3 className="text-2xl font-bold text-white mt-0.5 tabular-nums">
              {loading ? '—' : telemetry?.totalSubscribedColleges ?? 0}
            </h3>
            <p className="text-xs text-slate-400">Live tenant records</p>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Seats Utilized</p>
            <h3 className="text-2xl font-bold text-white mt-0.5 tabular-nums">
              {loading ? '—' : telemetry?.totalSeatsUtilized ?? 0}
            </h3>
            <p className="text-xs text-slate-400 tabular-nums">
              of {telemetry?.totalSeatCapacity ?? 0} capacity
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
            <CreditCard className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Annual Revenue (ARR)</p>
            <h3 className="text-2xl font-bold text-white mt-0.5 tabular-nums">
              {loading ? '—' : `₹${(telemetry?.annualRecurringRevenue ?? 0).toLocaleString('en-IN')}`}
            </h3>
            <p className="text-xs text-slate-400 tabular-nums">
              MRR: ₹{(telemetry?.monthlyRecurringRevenue ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
        </Card>

        <Card className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Platform Status</p>
            <h3 className="text-2xl font-bold text-white mt-0.5">Online</h3>
            <p className="text-xs text-emerald-400 font-medium">API connected</p>
          </div>
        </Card>
      </div>

      {/* Live Tenant Health */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Institutional Licenses</CardTitle>
            <CardDescription>Live active subscriptions pulled directly from MongoDB</CardDescription>
          </div>
        </CardHeader>
        <div className="divide-y divide-slate-800 text-xs">
          {loading ? (
            <div className="py-6 text-center text-slate-400">Loading tenant telemetry...</div>
          ) : subs.length === 0 ? (
            <div className="py-6 text-center text-slate-400">No institutional subscriptions registered yet.</div>
          ) : (
            subs.map((sub, idx) => (
              <div key={sub._id || idx} className="py-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <p className="font-semibold text-slate-200">
                    {sub.institutionName || sub.institutionId}
                    {sub.institutionCode ? <span className="ml-2 text-[11px] font-mono font-normal text-slate-400">({sub.institutionCode})</span> : null}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {sub.activeSeatsUsed ?? 0} / {sub.seatLimit === 0 ? 'Unlimited' : sub.seatLimit} Seats · ₹{(sub.pricing?.amount || 0).toLocaleString('en-IN')} / {sub.billingCycle?.toLowerCase()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="brand" size="sm">{sub.tier}</Badge>
                  <Badge variant={sub.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    {sub.status}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
