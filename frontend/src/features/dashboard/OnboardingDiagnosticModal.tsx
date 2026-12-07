// ============================================================================
// ARTGUITAR 2.4 — Conservatory Initial Diagnostic Wizard (Refazível)
// Maps student's real level across the 6 Conservatory Pillars:
//   1. Braço & CAGED          2. Tríades & Acordes       3. Ritmo & Groove
//   4. Técnica & Biomecânica  5. Teoria & Harmonia       6. Ouvido & Improvisação
// Plus Musical Styles (Rock & Metal primary + Blues, Jazz, Country) & Daily Time
// (20, 40, or 60 min), persisted permanently in SQLite (/api/academy/profile).
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, Clock, Guitar, Sliders, X } from 'lucide-react';
import {
  apiClient,
  type ConservatoryPillarId,
  type PillarLevel,
  type StudentProfile,
} from '../../api/client';

export interface OnboardingDiagnosticModalProps {
  open: boolean;
  initialProfile?: StudentProfile | null;
  canClose?: boolean;
  onClose: () => void;
  onSaved: (profile: StudentProfile) => void;
}

const PILLAR_ITEMS: readonly {
  id: ConservatoryPillarId;
  label: string;
  desc: string;
}[] = [
  {
    id: 'fretboard',
    label: '1. Braço & CAGED',
    desc: 'Localizar qualquer nota nas 6 cordas, oitavas e conectar as 5 regiões CAGED sem travar.',
  },
  {
    id: 'triads',
    label: '2. Tríades & Acordes',
    desc: 'Inversões de tríades em grupos de 3 cordas, tétrades, Drop 2 e condução de vozes.',
  },
  {
    id: 'rhythm',
    label: '3. Ritmo & Groove',
    desc: 'Colcheias, tercinas, semicolcheias, síncopes e manter o pulso cravado no metrônomo.',
  },
  {
    id: 'technique',
    label: '4. Técnica & Biomecânica',
    desc: 'Palhetada alternada/economy (escape limpo), legatos, bends afinados, vibrato e abafamento.',
  },
  {
    id: 'theory',
    label: '5. Teoria & Harmonia',
    desc: 'Campo harmônico, modos gregos em contexto real, empréstimo modal e cadências ii–V–I.',
  },
  {
    id: 'ear',
    label: '6. Ouvido & Improvisação',
    desc: 'Identificar intervalos/acordes de ouvido, mirar notas-alvo e construir frases com narrativa.',
  },
];

const LEVEL_OPTIONS: readonly { id: PillarLevel; label: string; color: string }[] = [
  { id: 'unknown',  label: 'Não sei',   color: 'var(--rose)' },
  { id: 'basic',    label: 'Sei pouco', color: 'var(--accent)' },
  { id: 'mastered', label: 'Domino',    color: 'var(--emerald)' },
];

const STYLE_OPTIONS: readonly { id: string; label: string; desc: string }[] = [
  { id: 'rock_metal', label: 'Rock & Metal', desc: 'Riffs modernos, palhetada precisa, sweep, menor harmônica & solos melódicos' },
  { id: 'blues',      label: 'Blues',        desc: 'Micro-bends (¼ tom), hibridização Maior/Menor, vibrato vocal & turnaround' },
  { id: 'jazz',       label: 'Jazz & Fusion',desc: 'ii–V–I, Drop 2/3, guias de voz, menor melódica & escala alterada' },
  { id: 'country',    label: 'Country',      desc: 'Hybrid picking, double-stops de 6ªs/3ªs, pedal-steel bends & chicken pickin\'' },
];

const TIME_OPTIONS: readonly { min: 20 | 40 | 60; label: string; split: string }[] = [
  { min: 20, label: '20 min / dia', split: '5m Mecânica • 5m Teoria • 4m Ouvido • 6m Jam' },
  { min: 40, label: '40 min / dia', split: '10m Mecânica • 10m Teoria • 8m Ouvido • 12m Jam' },
  { min: 60, label: '60 min / dia', split: '15m Mecânica • 15m Teoria • 12m Ouvido • 18m Jam' },
];

export const OnboardingDiagnosticModal: React.FC<OnboardingDiagnosticModalProps> = ({
  open,
  initialProfile,
  canClose = false,
  onClose,
  onSaved,
}) => {
  const [pillars, setPillars] = useState<Record<ConservatoryPillarId, PillarLevel>>({
    fretboard: 'basic',
    triads: 'basic',
    rhythm: 'basic',
    technique: 'basic',
    theory: 'basic',
    ear: 'basic',
  });
  const [primaryStyle, setPrimaryStyle] = useState<string>('rock_metal');
  const [secondaryStyles, setSecondaryStyles] = useState<string[]>(['blues', 'jazz', 'country']);
  const [dailyMinutes, setDailyMinutes] = useState<20 | 40 | 60>(40);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!open || !initialProfile) return;
    setPillars({
      fretboard: initialProfile.pillars?.fretboard ?? 'basic',
      triads: initialProfile.pillars?.triads ?? 'basic',
      rhythm: initialProfile.pillars?.rhythm ?? 'basic',
      technique: initialProfile.pillars?.technique ?? 'basic',
      theory: initialProfile.pillars?.theory ?? 'basic',
      ear: initialProfile.pillars?.ear ?? 'basic',
    });
    setPrimaryStyle(initialProfile.primary_style || 'rock_metal');
    setSecondaryStyles(
      initialProfile.secondary_styles?.length
        ? initialProfile.secondary_styles
        : ['blues', 'jazz', 'country']
    );
    const dm = initialProfile.daily_minutes;
    setDailyMinutes(dm === 20 || dm === 60 ? dm : 40);
  }, [open, initialProfile]);

  if (!open) return null;

  const toggleSecondary = (id: string) => {
    if (id === primaryStyle) return;
    setSecondaryStyles((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    const res = await apiClient.saveAcademyProfile({
      pillars,
      primary_style: primaryStyle,
      secondary_styles: secondaryStyles.filter((s) => s !== primaryStyle),
      daily_minutes: dailyMinutes,
    });
    setSaving(false);
    if (res?.ok && res.profile) {
      onSaved(res.profile);
    } else {
      setErrorMsg('Não foi possível salvar o diagnóstico no SQLite. Confira se o servidor local está ativo.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => canClose && onClose()}>
      <div
        className="modal-card"
        style={{ width: 'min(780px, 96vw)', maxHeight: '90vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
          <div>
            <span className="pill pill-accent">
              <Sparkles size={11} /> DIAGNÓSTICO DO CONSERVATÓRIO ARTGUITAR
            </span>
            <h2 style={{ margin: '6px 0 3px', fontSize: 21 }}>
              Mapeie seu Nível Real &amp; Monte sua Trilha Evolutiva
            </h2>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
              Suas respostas calibram o <strong>Radar dos 6 Pilares</strong>, posicionam você na etapa certa das 10 Etapas e geram seu <strong>Treino Guiado de Hoje</strong> (com rotação pelos 12 tons + Revisão Espaçada SRS). Você pode refazer este diagnóstico quando quiser.
            </p>
          </div>
          {canClose && (
            <button className="btn btn-sm" onClick={onClose} aria-label="Fechar diagnóstico">
              <X size={15} />
            </button>
          )}
        </div>

        {/* SECTION 1: 6 CONSERVATORY PILLARS */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: 'var(--accent)', marginBottom: 8 }}>
            <Sliders size={14} /> 1. SEU NÍVEL REAL NOS 6 PILARES FUNDAMENTAIS
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PILLAR_ITEMS.map((p) => {
              const cur = pillars[p.id];
              return (
                <div
                  key={p.id}
                  className="card-subtle"
                  style={{
                    padding: '10px 12px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div style={{ flex: '1 1 260px', minWidth: 220 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 800 }}>{p.label}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{p.desc}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {LEVEL_OPTIONS.map((opt) => {
                      const active = cur === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className="btn btn-sm"
                          style={{
                            borderColor: active ? opt.color : 'var(--border)',
                            background: active ? `color-mix(in srgb, ${opt.color} 22%, var(--bg-subtle))` : undefined,
                            color: active ? opt.color : 'var(--text-muted)',
                            fontWeight: active ? 800 : 600,
                          }}
                          onClick={() => setPillars((prev) => ({ ...prev, [p.id]: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SECTION 2: MUSICAL STYLES */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: 'var(--emerald)', marginBottom: 8 }}>
            <Guitar size={14} /> 2. ESTILO PRINCIPAL &amp; ESTILOS COMPLEMENTARES
          </div>
          <div className="grid-2" style={{ gap: 8 }}>
            {STYLE_OPTIONS.map((st) => {
              const isPrimary = primaryStyle === st.id;
              const isSecondary = !isPrimary && secondaryStyles.includes(st.id);
              return (
                <div
                  key={st.id}
                  className="card-subtle"
                  style={{
                    padding: '10px 12px',
                    borderColor: isPrimary ? 'var(--accent)' : isSecondary ? 'var(--emerald)' : 'var(--border)',
                    background: isPrimary
                      ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-subtle))'
                      : isSecondary
                      ? 'color-mix(in srgb, var(--emerald) 8%, var(--bg-subtle))'
                      : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 13 }}>{st.label}</strong>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${isPrimary ? 'btn-primary' : ''}`}
                        style={{ padding: '2px 7px', fontSize: 10.5 }}
                        onClick={() => {
                          setPrimaryStyle(st.id);
                          setSecondaryStyles((prev) => prev.filter((x) => x !== st.id));
                        }}
                      >
                        Principal
                      </button>
                      {!isPrimary && (
                        <button
                          type="button"
                          className={`btn btn-sm ${isSecondary ? 'btn-emerald' : ''}`}
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          onClick={() => toggleSecondary(st.id)}
                        >
                          {isSecondary ? 'Incluído ✓' : '+ Incluir'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{st.desc}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SECTION 3: DAILY PRACTICE TIME */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: 'var(--blue)', marginBottom: 8 }}>
            <Clock size={14} /> 3. SEU TEMPO DIÁRIO DE ESTUDO (DISTRIBUI OS 4 BLOCOS AUTOMATICAMENTE)
          </div>
          <div className="grid-3" style={{ gap: 8 }}>
            {TIME_OPTIONS.map((t) => {
              const active = dailyMinutes === t.min;
              return (
                <button
                  key={t.min}
                  type="button"
                  className="card-subtle"
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    cursor: 'pointer',
                    borderColor: active ? 'var(--blue)' : 'var(--border)',
                    background: active ? 'color-mix(in srgb, var(--blue) 14%, var(--bg-subtle))' : undefined,
                  }}
                  onClick={() => setDailyMinutes(t.min)}
                >
                  <div className="mono" style={{ fontSize: 15, fontWeight: 900, color: active ? 'var(--blue)' : 'var(--text-main)' }}>
                    {t.label}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>{t.split}</div>
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div style={{ fontSize: 12, color: 'var(--rose)', marginBottom: 10, fontWeight: 700 }}>
            {errorMsg}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          {canClose && (
            <button type="button" className="btn" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            <CheckCircle2 size={15} /> {saving ? 'Calibrando sua Trilha...' : 'Salvar Diagnóstico & Gerar Meu Treino de Hoje'}
          </button>
        </div>
      </div>
    </div>
  );
};
