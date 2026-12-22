import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  Users,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  Target,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from 'recharts';
import { api } from '../api/client';
import ChartTooltip from '../components/ChartTooltip';

export default function InsightsPage({ appState, notify }) {
  const [algo, setAlgo] = useState('kmeans');
  const [insights, setInsights] = useState(appState?.insights);
  const [inputs, setInputs] = useState({});
  const [prediction, setPrediction] = useState(null);
  const [predicting, setPredicting] = useState(false);

  useEffect(() => {
    api.getInsights(algo).then((data) => {
      setInsights(data);
      const defaults = {};
      (data.predictor_schema || []).forEach((f) => {
        defaults[f.name] = f.default;
      });
      setInputs(defaults);
    }).catch(() => {});
  }, [algo, appState?.active_dataset_id, appState?.kmeans?.k, appState?.hierarchical?.k]);

  const handlePredict = async (e) => {
    e.preventDefault();
    setPredicting(true);
    try {
      const res = await api.predict({ features: inputs, algorithm: algo });
      setPrediction(res);
      notify(`Predicted: ${res.persona?.name || `Cluster ${res.predicted_cluster}`} (${res.confidence_pct}% match)`);
    } catch (err) {
      notify(`Prediction failed: ${err.message}`);
    } finally {
      setPredicting(false);
    }
  };

  if (!insights) return null;
  const ex = insights.executive_strip || {};
  const personas = insights.personas || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Customer Insights &amp; Segment Predictor</h1>
          <p className="mt-1 text-sm text-slate-400">
            Executive revenue intelligence, business personas with marketing playbooks, and real-time single-customer classification.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-800 bg-surface-900 p-1 text-xs">
          <button onClick={() => setAlgo('kmeans')} className={`rounded-lg px-3 py-1.5 font-medium ${algo === 'kmeans' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'}`}>K-Means Personas</button>
          <button onClick={() => setAlgo('hierarchical')} className={`rounded-lg px-3 py-1.5 font-medium ${algo === 'hierarchical' ? 'bg-violet-500 text-slate-950' : 'text-slate-400'}`}>Hierarchical Personas</button>
        </div>
      </div>

      {/* Executive Revenue Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-card p-4 border-l-4 border-l-emerald-400">
          <div className="flex items-center justify-between text-[11px] uppercase text-slate-400">
            <span>Est. Annual Revenue</span><DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-white">${Number(ex.total_est_revenue || 0).toLocaleString()}</div>
        </div>
        <div className="glass-card p-4 border-l-4 border-l-sky-400">
          <div className="flex items-center justify-between text-[11px] uppercase text-slate-400">
            <span>Avg Annual Value</span><Users className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-white">${Number(ex.avg_annual_value || 0).toLocaleString()}</div>
        </div>
        <div className="glass-card p-4 border-l-4 border-l-violet-400">
          <div className="flex items-center justify-between text-[11px] uppercase text-slate-400">
            <span>Top Revenue Cohort</span><TrendingUp className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-white truncate">{ex.top_segment_name}</div>
          <div className="text-[11px] text-violet-300 font-mono">{ex.top_segment_share}% of total revenue</div>
        </div>
        <div className="glass-card p-4 border-l-4 border-l-rose-400">
          <div className="flex items-center justify-between text-[11px] uppercase text-slate-400">
            <span>High-Risk Revenue</span><AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-rose-300">${Number(ex.high_risk_revenue || 0).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500">{ex.high_risk_share}% at churn risk</div>
        </div>
      </div>

      {/* Revenue Bar Chart + Behavioral Radar Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white">Estimated Revenue by Persona</h2>
          <p className="text-xs text-slate-400 mb-3">Calculated from Avg Order Value × Annual Purchase Frequency</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={insights.revenue_chart} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} stroke="#334155" tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="short_name" tick={{ fill: '#e2e8f0', fontSize: 11 }} width={120} stroke="#334155" />
                <Tooltip content={<ChartTooltip formatter={(v) => `$${Number(v).toLocaleString()}`} />} />
                <Bar dataKey="revenue" name="Est. Revenue" radius={[0, 8, 8, 0]}>
                  {insights.revenue_chart.map((r, i) => <Cell key={i} fill={r.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5">
          <h2 className="text-base font-semibold text-white">Behavioral Persona Radar</h2>
          <p className="text-xs text-slate-400 mb-2">Comparative strength across 6 normalized behavioral axes</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={insights.radar_data}>
                <PolarGrid stroke="#334155" />
                <PolarAngleAxis dataKey="metric" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                {personas.slice(0, 6).map((p) => (
                  <Radar key={p.cluster} name={p.name} dataKey={p.name} stroke={p.color} fill={p.color} fillOpacity={0.14} />
                ))}
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Tooltip content={<ChartTooltip />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live Single-Customer Segment Predictor */}
      <div className="glass-card p-5 border-sky-500/25">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Target className="h-4 w-4 text-sky-400" /> Live Single-Customer Segment Predictor
          </h2>
          <p className="text-xs text-slate-400">
            Enter a prospective or existing customer&apos;s profile to classify them into the nearest {algo === 'kmeans' ? 'K-Means' : 'Hierarchical'} persona in real time.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={handlePredict} className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(insights.predictor_schema || []).map((field) => (
              <div key={field.name}>
                <label className="label-text truncate" title={field.name}>{field.name}</label>
                {field.kind === 'categorical' ? (
                  <select
                    className="input-field text-xs"
                    value={inputs[field.name] ?? field.default}
                    onChange={(e) => setInputs({ ...inputs, [field.name]: e.target.value })}
                  >
                    {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    type="number"
                    step={field.step}
                    className="input-field font-mono text-xs"
                    value={inputs[field.name] ?? field.default}
                    onChange={(e) => setInputs({ ...inputs, [field.name]: Number(e.target.value) })}
                  />
                )}
              </div>
            ))}
            <div className="col-span-full pt-2">
              <button type="submit" disabled={predicting} className="btn-primary">
                <Sparkles className="h-4 w-4" /> {predicting ? 'Scoring Customer...' : 'Predict Customer Segment'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-800 bg-surface-900/80 p-4 flex flex-col justify-between">
            {prediction ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400">Predicted Persona</span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                    {prediction.confidence_pct}% match
                  </span>
                </div>
                <div>
                  <div className="text-xl font-bold text-white" style={{ color: prediction.persona?.color }}>
                    {prediction.persona?.name || `Cluster ${prediction.predicted_cluster}`}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{prediction.persona?.tagline}</p>
                </div>
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Distance Ranking</div>
                  {prediction.rankings.slice(0, 4).map((r) => (
                    <div key={r.cluster} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-slate-300">
                        <span className="h-2 w-2 rounded-full" style={{ background: r.color }} /> {r.name}
                      </span>
                      <span className="font-mono text-slate-400">{r.probability_pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[160px] flex-col items-center justify-center text-center text-xs text-slate-500">
                <Target className="h-8 w-8 mb-2 opacity-40" />
                Adjust attributes and click <strong className="text-slate-300 mt-1">Predict Customer Segment</strong>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Persona Cards with Affinity & Playbooks */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {personas.map((p) => (
          <div key={p.cluster} className="glass-card p-5 space-y-4" style={{ borderTop: `3px solid ${p.color}` }}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-white">{p.name} <span className="text-xs font-normal text-slate-500">({p.label})</span></h3>
                <p className="text-xs text-slate-400">{p.tagline}</p>
              </div>
              <div className="text-right shrink-0 space-y-1">
                <div className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">{p.priority}</div>
                <div className={`text-[10px] font-semibold ${p.churn_risk === 'High' ? 'text-rose-400' : p.churn_risk === 'Medium' ? 'text-amber-400' : 'text-emerald-400'}`}>
                  Churn Risk: {p.churn_risk}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 rounded-xl bg-surface-900/70 p-3 text-center text-xs">
              <div><div className="text-[10px] text-slate-500">Size</div><div className="font-mono font-bold text-white">{p.count}</div></div>
              <div><div className="text-[10px] text-slate-500">Income</div><div className="font-mono font-bold text-sky-300">${p.metrics.avg_income}k</div></div>
              <div><div className="text-[10px] text-slate-500">Spend</div><div className="font-mono font-bold text-pink-300">{p.metrics.avg_spending}</div></div>
              <div><div className="text-[10px] text-slate-500">Avg CLV</div><div className="font-mono font-bold text-emerald-300">${Number(p.avg_clv).toLocaleString()}</div></div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1.5">Top Categories</div>
                <div className="space-y-1">
                  {(p.category_affinity || []).map((c) => (
                    <div key={c.name} className="flex justify-between text-slate-300">
                      <span>{c.name}</span><span className="font-mono text-slate-400">{c.pct}%</span>
                    </div>
                  ))}
                  {!p.category_affinity?.length && <span className="text-slate-600">—</span>}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1.5">Preferred Channels</div>
                <div className="space-y-1">
                  {(p.channel_affinity || []).map((c) => (
                    <div key={c.name} className="flex justify-between text-slate-300">
                      <span>{c.name}</span><span className="font-mono text-slate-400">{c.pct}%</span>
                    </div>
                  ))}
                  {!p.channel_affinity?.length && <span className="text-slate-600">—</span>}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-3">
              <div className="text-[10px] uppercase text-slate-500 font-semibold mb-2">Recommended Marketing Playbook</div>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {p.playbook.map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
