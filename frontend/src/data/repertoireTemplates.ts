// ============================================================================
// ARTGUITAR v4.1 — Structured High-Level Repertoire Templates (Contract #3)
// Copyright-safe structural study roadmaps (0 bundled audio or full tabs):
//   1. Angra — Nova Era (162 BPM)
//   2. Avenged Sevenfold — Save Me (138 BPM)
//   3. Eric Johnson — Cliffs of Dover (190 BPM)
// ============================================================================

export interface RepertoireTemplateSection {
  name: string;
  startPct: number;
  endPct: number;
  targetPctSequence: [number, number, number];
  focusTechnique: string;
  loopBarsHint: string;
}

export interface RepertoireTemplate {
  id: string;
  artist: string;
  songTitle: string;
  targetBpm: number;
  style: string;
  keyLabel: string;
  sections: RepertoireTemplateSection[];
  copyrightNotePt: string;
}

export const REPERTOIRE_TEMPLATES: readonly RepertoireTemplate[] = [
  {
    id: 'angra_nova_era',
    artist: 'Angra',
    songTitle: 'Nova Era',
    targetBpm: 162,
    style: 'Power Metal Melódico Neoclássico',
    keyLabel: 'F#m / E Mixolídio-Harmônico',
    sections: [
      {
        name: 'Intro Neoclássica & Riff Principal (Alternate 3-NPS)',
        startPct: 0,
        endPct: 24,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Palhetada alternada 3-NPS limpa em colcheias/semicolcheias + abafamento com mão direita',
        loopBarsHint: 'Compassos 1–16 • Loop A–B rigoroso sem sujeira sob alto ganho',
      },
      {
        name: 'Base Pré-Refrão & Ponte Harmônica',
        startPct: 24,
        endPct: 50,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Sincronismo de palm-mute e acentos em bVI–bVII–V7 sem tensão no pulso',
        loopBarsHint: 'Compassos 17–40 • Controle de ataque uniforme',
      },
      {
        name: 'Duelo de Solos A (Sweep 5 Cordas & Pedal Point)',
        startPct: 50,
        endPct: 78,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Sweep Picking m / Maj / dim7 / add9 + Pedal Point em Menor Harmônica / Frígio Dominante',
        loopBarsHint: 'Compassos 41–64 • Isolar frase a frase de 60% até 100%',
      },
      {
        name: 'Clímax Final em Sextinas & Arpejos Simétricos',
        startPct: 78,
        endPct: 100,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Sextinas descendentes com economia de movimento e vibrato final estável',
        loopBarsHint: 'Compassos 65–84 • Gravar take no Diário (Dia 1 vs. Dia 30)',
      },
    ],
    copyrightNotePt:
      'Guia estrutural educacional sem áudio nem transcrição protegida por direitos autorais — vincule sua backing track própria local ou gere stems Demucs.',
  },
  {
    id: 'a7x_save_me',
    artist: 'Avenged Sevenfold',
    songTitle: 'Save Me',
    targetBpm: 138,
    style: 'Progressive Metal / Gypsy-Metal Fusion',
    keyLabel: 'D Menor (Dm / A7b9 / Gm)',
    sections: [
      {
        name: 'Abertura Atmosférica & Riff Limpo/Distorcido',
        startPct: 0,
        endPct: 22,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Arpejos limpos + ataque preciso nos ataques de palm-mute em Drop D',
        loopBarsHint: 'Compassos 1–20 • Estabilidade rítmica antes de acelerar',
      },
      {
        name: 'Versos Sincopados & Quebras Progressivas',
        startPct: 22,
        endPct: 48,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Deslocamentos rítmicos e palhetada alternada seca sob alto ganho',
        loopBarsHint: 'Compassos 21–48 • Trabalhar pocket dentro de ±22ms',
      },
      {
        name: 'Solo Principal (Enclosures, Dim7 Simétrico & Duetos 3ªs)',
        startPct: 48,
        endPct: 76,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Diminuto simétrico 3 em 3 casas, enclosures Gypsy Jazz e duetos em 3ªs limpos',
        loopBarsHint: 'Compassos 49–76 • Limpeza cirúrgica em cada troca de corda',
      },
      {
        name: 'Ponte Final & Arpejos de Encerramento',
        startPct: 76,
        endPct: 100,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Sustentação dinâmica, bends afinados e sweep controlado',
        loopBarsHint: 'Compassos 77–96 • Comparar takes no Diário de Evolução',
      },
    ],
    copyrightNotePt:
      'Roteiro técnico de estudo sem áudio ou partitura protegida por direitos autorais — utilize seu próprio arquivo local e separe os stems via Demucs.',
  },
  {
    id: 'ej_cliffs_of_dover',
    artist: 'Eric Johnson',
    songTitle: 'Cliffs of Dover',
    targetBpm: 190,
    style: 'Instrumental Virtuoso Rock / Violin-Tone Fusion',
    keyLabel: 'G Maior (G / Em / C / D)',
    sections: [
      {
        name: 'Intro Livre & Spread Triads Limpas',
        startPct: 0,
        endPct: 24,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Spread Triads (1–5–3) com palhetada híbrida e dinâmica suave de volume',
        loopBarsHint: 'Compassos 1–12 • Articulação limpa em cada salto de corda',
      },
      {
        name: 'Tema Principal & Motivo Lírico em G',
        startPct: 24,
        endPct: 52,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Pentatônica Maior + ligados expressivos e fraseado cantável sem excesso de ganho',
        loopBarsHint: 'Compassos 13–36 • Foco em vibrato e clareza de timbre',
      },
      {
        name: 'Cascatas Pentatônicas em Grupos de 5 (Fives) & String Skipping',
        startPct: 52,
        endPct: 78,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Grupos de 5 notas descendentes + palhetada híbrida e saltos de corda precisos',
        loopBarsHint: 'Compassos 37–56 • Speed Trainer 60% → 80% → 100% com loop A–B',
      },
      {
        name: 'Solo Final & Modulação Virtuosa',
        startPct: 78,
        endPct: 100,
        targetPctSequence: [60, 80, 100],
        focusTechnique: 'Economia de palheta, bends vocalizados em ±12¢ e saída em arpejos abertos',
        loopBarsHint: 'Compassos 57–76 • Registrar evolução no Diário de Áudio',
      },
    ],
    copyrightNotePt:
      'Mapa de treino livre de material protegido por direitos autorais (sem áudio ou partitura incluídos) — anexe sua backing track própria local.',
  },
];
