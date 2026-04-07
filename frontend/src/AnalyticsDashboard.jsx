import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, Legend
} from 'recharts';
import { ArrowLeft, TrendingUp, ShieldAlert, Clock, MapPin, RefreshCw } from 'lucide-react';
import axios from 'axios';

const DARK_BLUE = '#0d1b4b';
const MID_BLUE  = '#162060';
const LIGHT_BLUE = '#1e2d7a';
const PIE_COLORS = ['#3b82f6', '#ef4444', '#f59e0b', '#22c55e', '#8b5cf6', '#ec4899'];
const RISK_COLORS = { HIGH: '#ef4444', MEDIUM: '#f59e0b', LOW: '#22c55e' };

const CARD = {
  background: '#fff',
  borderRadius: '14px',
  padding: '20px 24px',
  boxShadow: '0 2px 12px rgba(13,27,75,0.10)',
  border: '1px solid #d6e0f5',
};

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#fff',
  border: '1px solid #d6e0f5',
  borderRadius: '8px',
  color: DARK_BLUE,
  fontSize: '13px',
};

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div style={{ ...CARD, display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: '160px' }}>
      <div style={{ background: color + '18', borderRadius: '10px', padding: '12px' }}>
        <Icon size={22} color={color} />
      </div>
      <div>
        <div style={{ fontSize: '11px', color: '#4a5a82', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
        <div style={{ fontSize: '28px', fontWeight: 800, color: DARK_BLUE, lineHeight: 1.1 }}>{value}</div>
      </div>
    </div>
  );
}

export default function AnalyticsDashboard({ onBack, defaultDistrict = 'All', districtsList = [] }) {
  const [district, setDistrict] = useState(defaultDistrict);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalytics(district);
  }, [district]);

  const loadAnalytics = async (dist) => {
    setLoading(true);
    try {
      const res = await axios.get(`http://127.0.0.1:5000/api/district-analytics?district=${dist}`);
      setData(res.data);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const highRisk  = data?.risk_data?.find(r => r.name === 'HIGH')?.value  || 0;
  const medRisk   = data?.risk_data?.find(r => r.name === 'MEDIUM')?.value || 0;
  const topCrime  = data?.crime_type_data?.[0]?.name || '—';

  return (
    <div style={{ minHeight: '100vh', background: '#f0f4fb', fontFamily: 'Inter, sans-serif', paddingBottom: '40px' }}>
      
      {/* Page Header */}
      <div style={{ background: `linear-gradient(90deg, ${DARK_BLUE} 0%, ${LIGHT_BLUE} 100%)`, padding: '18px 32px', display: 'flex', alignItems: 'center', gap: '20px', boxShadow: '0 2px 12px rgba(0,0,0,0.3)' }}>
        <button onClick={onBack} style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: '8px', padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 500 }}>
          <ArrowLeft size={15} /> Back to Map
        </button>
        <div style={{ flex: 1 }}>
          <h2 style={{ color: '#fff', fontWeight: 700, fontSize: '18px', margin: 0 }}>
            📊 District Analytics Dashboard
          </h2>
          <p style={{ color: '#a5b4fc', fontSize: '12px', margin: '2px 0 0' }}>
            Crime intelligence overview — Tamil Nadu Police Department
          </p>
        </div>
        {/* District Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label style={{ color: '#a5b4fc', fontSize: '12px', fontWeight: 600 }}>DISTRICT</label>
          <select
            value={district}
            onChange={e => setDistrict(e.target.value)}
            style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.25)', color: '#fff', padding: '8px 14px', borderRadius: '8px', fontSize: '13px', fontFamily: 'inherit', outline: 'none', cursor: 'pointer' }}
          >
            <option value="All" style={{ background: DARK_BLUE }}>All Districts</option>
            {districtsList.map(d => <option key={d} value={d} style={{ background: DARK_BLUE }}>{d}</option>)}
          </select>
          <button onClick={() => loadAnalytics(district)} style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: '8px', padding: '8px 12px', cursor: 'pointer' }}>
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', color: DARK_BLUE, fontSize: '16px', gap: '12px' }}>
          <RefreshCw size={24} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
          Loading analytics…
        </div>
      ) : !data ? (
        <div style={{ textAlign: 'center', padding: '80px', color: '#4a5a82' }}>No data available for this district.</div>
      ) : (
        <div style={{ padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

          {/* KPI Row */}
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <StatCard icon={MapPin}      label="Total FIRs"      value={data.total}  color={DARK_BLUE} />
            <StatCard icon={ShieldAlert} label="High Risk"       value={highRisk}    color="#ef4444" />
            <StatCard icon={TrendingUp}  label="Medium Risk"     value={medRisk}     color="#f59e0b" />
            <StatCard icon={Clock}       label="Dominant Crime"  value={topCrime}    color="#3b82f6" />
          </div>

          {/* Row 2: Crime Type Pie + Risk Donut */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>

            <div style={CARD}>
              <h3 style={{ fontWeight: 700, color: DARK_BLUE, marginBottom: '16px', fontSize: '15px' }}>Crime Type Distribution</h3>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={data.crime_type_data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={95} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                    {data.crime_type_data.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', color: DARK_BLUE }} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div style={CARD}>
              <h3 style={{ fontWeight: 700, color: DARK_BLUE, marginBottom: '16px', fontSize: '15px' }}>ML Risk Level Distribution</h3>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={data.risk_data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={95}
                    label={({ name, value }) => `${name}: ${value}`} labelLine={true} fontSize={12}>
                    {data.risk_data.map((r, i) => <Cell key={i} fill={RISK_COLORS[r.name] || PIE_COLORS[i]} />)}
                  </Pie>
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', color: DARK_BLUE }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Row 3: Daily Trend */}
          <div style={CARD}>
            <h3 style={{ fontWeight: 700, color: DARK_BLUE, marginBottom: '16px', fontSize: '15px' }}>Daily Crime Trend (Last 30 Days)</h3>
            <ResponsiveContainer width="100%" height={230}>
              <LineChart data={data.daily_data} margin={{ left: 0, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8eef8" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#4a5a82' }} tickFormatter={d => d.slice(5)} interval={2} />
                <YAxis tick={{ fontSize: 11, fill: '#4a5a82' }} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelFormatter={l => `Date: ${l}`} />
                <Line type="monotone" dataKey="count" stroke={DARK_BLUE} strokeWidth={2.5} dot={{ r: 3, fill: DARK_BLUE }} activeDot={{ r: 5 }} name="Crimes" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Row 4: Hourly Bar + Crime Type Bar */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>

            <div style={CARD}>
              <h3 style={{ fontWeight: 700, color: DARK_BLUE, marginBottom: '16px', fontSize: '15px' }}>Crimes by Hour of Day</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.hourly_data} margin={{ left: 0, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8eef8" />
                  <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#4a5a82' }} tickFormatter={h => `${h}h`} interval={2} />
                  <YAxis tick={{ fontSize: 11, fill: '#4a5a82' }} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelFormatter={h => `Hour: ${h}:00`} />
                  <Bar dataKey="count" fill={MID_BLUE} radius={[4, 4, 0, 0]} name="Crimes" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div style={CARD}>
              <h3 style={{ fontWeight: 700, color: DARK_BLUE, marginBottom: '16px', fontSize: '15px' }}>Crime Count by Type</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.crime_type_data} layout="vertical" margin={{ left: 8, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8eef8" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#4a5a82' }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#4a5a82' }} width={90} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} name="Count">
                    {data.crime_type_data.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Row 5: District Comparison Bar (visible in All Districts mode) */}
          {district === 'All' && data.district_data && data.district_data.length > 0 && (
            <div style={CARD}>
              <h3 style={{ fontWeight: 700, color: DARK_BLUE, marginBottom: '16px', fontSize: '15px' }}>Top 15 Districts by Crime Count</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.district_data} margin={{ left: 0, right: 16, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8eef8" />
                  <XAxis dataKey="district" tick={{ fontSize: 10, fill: '#4a5a82', angle: -35, textAnchor: 'end' }} interval={0} />
                  <YAxis tick={{ fontSize: 11, fill: '#4a5a82' }} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Crimes" radius={[4, 4, 0, 0]}>
                    {data.district_data.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

        </div>
      )}
    </div>
  );
}
