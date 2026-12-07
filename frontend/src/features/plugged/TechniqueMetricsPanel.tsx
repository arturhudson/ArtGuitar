// ============================================================================
// ARTGUITAR v4.0 — Technique Mastery Metrics, Tier Matrix & Bottlenecks
// Reads aggregated telemetry from GET /api/metrics/technique & recent takes.
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Award, TrendingUp, AlertTriangle, Target, Play, RefreshCw } from 'lucide-react';
import {
  apiClient,
  type PerformanceTakeRecord,
  type TechniqueFamilyMetric,
  type TechniqueMetricsResponse,
} from '../../api/client';
import type { TechniqueFamily } from '../../theory';

export interface TechniqueMetricsPanelProps {
  refreshKey?: number;
  onTrainFamily: (family: TechniqueFamily, suggestedBpm?: number) => void;
}

const TIER_COLORS: Record<string, string> = {
  Mestre: 'var(--accent)',
  Ouro: '#f59e0b',
  Prata: 'var(--blue)',
  Bronze: '#d97706',
  Iniciante: 'var(--text-muted)',
};

const BpmEvolutionChart: React.FC<{ family: TechniqueFamilyMetric }> = ({ family }) => {
  const pts = family.history;
  if (!pts.length) {
    return (
      <div className="oled-display" style={{ padding: 18, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
        Ainda não há takes registrados em <strong>{family.label}</strong>. Grave o primeiro take na Arena!
      </div>
    );
  }

  const w = 520;
  const h = 136;
  const padX = 36;
  const padY = 18;
  const bpms = pts.map((p) => p.bpm);
  const minBpm = Math.max(40, Math.min(...bpms) - 10);
  const maxBpm = Math.max(minBpm + 20, Math.max(...bpms) + 10);

  const coords = pts.map((p, i) => {
    const x = pts.length === 1 ? w / 2 : padX + (i / (pts.length - 1)) * (w - padX * 2);
    const y = h - padY - ((p.bpm - minBpm) / (maxBpm - minBpm)) * (h - padY * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <div className="oled-display" style={{ padding: '12px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span className="mono" style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent)' }}>
          CURVA DE EVOLUÇÃO BPM × PRECISÃO — {family.label.toUpperCase()}
        </span>
        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          {pts.length} último(s) take(s) • Verde ≥ 85% • Âmbar &lt; 85%
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 136, display: 'block' }}>
        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
        <line x1={padX} y1={h / 2} x2={w - padX} y2={h / 2} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="rgba(255,255,255,0.12)" />
        <text x={4} y={padY + 4} fill="#8b949e" fontSize="10" fontFamily="monospace">{maxBpm}</text>
        <text x={4} y={h - padY + 4} fill="#8b949e" fontSize="10" fontFamily="monospace">{minBpm}</text>
        {coords.length > 1 && (
          <polyline fill="none" stroke="var(--blue)" strokeWidth="2.4" strokeLinejoin="round" points={polyline} />
        )}
        {coords.map((c, idx) => {
          const clean = c.score >= 85;
          return (
            <g key={c.id ?? idx}>
              <circle
                cx={c.x}
                cy={c.y}
                r={5.5}
                fill={clean ? '#2dd4bf' : '#f59e0b'}
                stroke="#0b0d10"
                strokeWidth="1.5"
              />
              <title>{`${c.bpm} BPM • ${c.score}% • Pitch ${c.pitch_score}% • Offset ${c.avg_offset_ms}ms`}</title>
              <text x={c.x} y={c.y - 9} textAnchor="middle" fill="#e6edf3" fontSize="9.5" fontFamily="monospace">
                {c.bpm}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const TechniqueMetricsPanel: React.FC<TechniqueMetricsPanelProps> = ({
  refreshKey = 0,
  onTrainFamily,
}) => {
  const [metrics, setMetrics] = useState<TechniqueMetricsResponse | null>(null);
  const [recentTakes, setRecentTakes] = useState<PerformanceTakeRecord[]>([]);
  const [selectedFamId, setSelectedFamId] = useState<string>('spider');
  const [loading, setLoading] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    const [mRes, tRes] = await Promise.all([apiClient.getTechniqueMetrics(), apiClient.listTakes('', 20)]);
    if (mRes?.ok) {
      setMetrics(mRes);
      const firstActive = mRes.families.find((f) => f.takes_count > 0);
      if (firstActive && !mRes.families.some((f) => f.id === selectedFamId && f.takes_count > 0)) {
        setSelectedFamId(firstActive.id);
      }
    }
    if (tRes?.ok && tRes.takes) {
      setRecentTakes(tRes.takes);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  const summary = metrics?.summary;
  const families = metrics?.families ?? [];
  const bottlenecks = metrics?.bottlenecks ?? [];
  const selectedFam = families.find((f) => f.id === selectedFamId) ?? families[0] ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top 4 OLED KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <div className="oled-display" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700 }}>TAKES AVALIADOS</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)', marginTop: 3 }}>
            {summary?.total_takes ?? 0}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {summary?.mastered_families_count ?? 0}/8 técnicas em Ouro/Mestre
          </div>
        </div>

        <div className="oled-display" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700 }}>MÉDIA GERAL DE PRECISÃO</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 900, color: 'var(--emerald)', marginTop: 3 }}>
            {summary?.avg_overall_score ?? 0}%
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Afinação {summary?.avg_pitch_score ?? 0}% • Groove {summary?.avg_timing_score ?? 0}%
          </div>
        </div>

        <div className="oled-display" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700 }}>RECORDE BPM LIMPO (≥85%)</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 900, color: 'var(--accent)', marginTop: 3 }}>
            {summary?.clean_record_bpm ?? 0} <span style={{ fontSize: 12 }}>BPM</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Sem pressa ou notas sujas</div>
        </div>

        <div className="oled-display" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700 }}>TENDÊNCIA RÍTMICA</div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 900, color: 'var(--blue)', marginTop: 4 }}>
            {summary
              ? `${summary.avg_offset_ms >= 0 ? '+' : ''}${summary.avg_offset_ms} ms`
              : '0.0 ms'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {summary?.global_tendency === 'rush'
              ? 'Adiantando (Rush)'
              : summary?.global_tendency === 'drag'
              ? 'Atrasando (Drag)'
              : 'No Pocket (±12ms)'}
          </div>
        </div>
      </div>

      {/* Bottlenecks Card */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
          <div>
            <span className="pill pill-accent">
              <AlertTriangle size={11} /> GARGALOS REAIS DETECTADOS
            </span>
            <h3 style={{ margin: '6px 0 0', fontSize: 16 }}>Prioridades de Evolução Imediata</h3>
          </div>
          <button type="button" className="btn btn-sm" onClick={loadData} disabled={loading}>
            <RefreshCw size={12} /> {loading ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>

        {bottlenecks.length === 0 ? (
          <div className="card-subtle" style={{ padding: 14, fontSize: 12.5, color: 'var(--text-muted)' }}>
            Grave takes na Arena Técnica para identificar gargalos automáticos de BPM e precisão.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
            {bottlenecks.map((b) => (
              <div
                key={b.id}
                className="card-subtle"
                style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8, padding: '10px 12px' }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 800 }}>{b.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{b.reason}</div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 800 }}>
                    Meta: {b.suggested_bpm} BPM
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => onTrainFamily(b.id as TechniqueFamily, b.suggested_bpm)}
                  >
                    <Play size={12} /> Treinar Agora
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 8-Family Mastery Matrix + Evolution SVG */}
      <div className="card">
        <div style={{ marginBottom: 10 }}>
          <span className="pill pill-emerald">
            <Award size={11} /> MATRIZ DE MAESTRIA — 8 FAMÍLIAS TÉCNICAS
          </span>
          <h3 style={{ margin: '6px 0 2px', fontSize: 16 }}>
            Níveis por Velocidade Limpa (Bronze → Prata → Ouro → Mestre)
          </h3>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
            Clique em qualquer técnica para inspecionar a curva de BPM e evolução no gráfico abaixo.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 12 }}>
          {families.map((fam) => {
            const selected = fam.id === selectedFam?.id;
            const tierColor = TIER_COLORS[fam.tier] ?? 'var(--text-muted)';
            return (
              <div
                key={fam.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedFamId(fam.id)}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedFamId(fam.id)}
                className="card-subtle"
                style={{
                  cursor: 'pointer',
                  padding: '10px 12px',
                  borderColor: selected ? 'var(--accent)' : 'var(--border)',
                  background: selected ? 'color-mix(in srgb, var(--accent) 8%, var(--bg-panel))' : undefined,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>{fam.label}</strong>
                  <span className="pill mono" style={{ color: tierColor, borderColor: tierColor, fontSize: 10 }}>
                    {fam.tier}
                  </span>
                </div>

                <div className="mono" style={{ fontSize: 11.5, marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                  <span>
                    Limpo: <strong style={{ color: 'var(--text)' }}>{fam.clean_max_bpm} BPM</strong>
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>Próx: {fam.next_tier_bpm} BPM</span>
                </div>

                <div
                  style={{
                    height: 6,
                    borderRadius: 4,
                    background: 'rgba(255,255,255,0.08)',
                    overflow: 'hidden',
                    marginTop: 5,
                    marginBottom: 7,
                  }}
                >
                  <div
                    style={{
                      width: `${fam.tier_progress_pct}%`,
                      height: '100%',
                      background: fam.clean_max_bpm > 0 ? 'var(--emerald)' : 'rgba(255,255,255,0.2)',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                  <span>{fam.takes_count} take(s) • Média {fam.avg_score}%</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTrainFamily(fam.id as TechniqueFamily, fam.clean_max_bpm > 0 ? fam.clean_max_bpm + 4 : fam.tier_bpms[0]);
                    }}
                  >
                    <Target size={11} /> Treinar
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {selectedFam && <BpmEvolutionChart family={selectedFam} />}
      </div>

      {/* Recent Takes History */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span className="pill pill-blue">
            <TrendingUp size={11} /> HISTÓRICO DE TAKES ({recentTakes.length})
          </span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>SQLite Persistente</span>
        </div>

        {recentTakes.length === 0 ? (
          <div className="card-subtle" style={{ padding: 14, fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
            Nenhum take salvo ainda. Plugue sua guitarra na Arena Técnica e grave o primeiro exercício!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {recentTakes.slice(0, 12).map((t) => (
              <div
                key={t.id}
                className="card-subtle"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 11px', flexWrap: 'wrap' }}
              >
                <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.title}
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    [{t.technique_family || 'general'}] • {t.bpm} BPM • Pitch {t.pitch_score}% • Timing {t.avg_offset_ms >= 0 ? '+' : ''}{t.avg_offset_ms}ms
                  </div>
                </div>
                <span className={`pill mono ${t.overall_score >= 85 ? 'pill-emerald' : 'pill-accent'}`}>
                  {t.overall_score}% ({t.grade})
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
