import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../App';
import { DashboardView } from '../features/dashboard/DashboardView';
import { OnboardingDiagnosticModal } from '../features/dashboard/OnboardingDiagnosticModal';
import { FretboardWorkspace } from '../features/fretboard/FretboardWorkspace';
import { BackingTracksPanel } from '../features/fretboard/BackingTracksPanel';
import { StemMixerPanel } from '../features/fretboard/StemMixerPanel';
import { ExtremeArpTappingPanel } from '../features/fretboard/ExtremeArpTappingPanel';
import { EnclosureLabPanel } from '../features/lickLab/EnclosureLabPanel';
import { ConservatoryTheoryView } from '../features/academy/ConservatoryTheoryView';
import { PolyrhythmLabCard } from '../features/academy/PolyrhythmLabCard';
import { AudioDiBridgeCard } from '../features/practice/AudioDiBridgeCard';
import { PersistentAudioHost } from '../context/PersistentAudioHost';
import { StudioBandWorkspace } from '../features/studioBand/StudioBandWorkspace';
import { PluggedWorkspace } from '../features/plugged/PluggedWorkspace';
import { LiveTechniqueArena } from '../features/plugged/LiveTechniqueArena';
import { TechniqueMetricsPanel } from '../features/plugged/TechniqueMetricsPanel';
import { SchoolWorkspace } from '../features/school/SchoolWorkspace';
import { TabStrip } from '../components/Tab/TabStrip';
import { ChordProgressionTrainer } from '../features/fretboard/ChordProgressionTrainer';
import { ArpeggioCyclesPanel } from '../features/fretboard/ArpeggioCyclesPanel';
import { CircleOfFifthsPanel } from '../features/fretboard/CircleOfFifthsPanel';
import { LickEngineeringView } from '../features/lickLab/LickEngineeringView';
import { AcademyView } from '../features/academy/AcademyView';
import { LessonVisualLab } from '../features/academy/LessonVisualLab';
import { TabStudioView } from '../features/tabStudio/TabStudioView';
import { PdfTabConverterModal } from '../features/tabStudio/PdfTabConverterModal';
import { GuitarTrainerPanel } from '../features/practice/GuitarTrainerPanel';
import { ScaleDashPanel } from '../features/practice/ScaleDashPanel';
import { SoloModePanel } from '../features/practice/SoloModePanel';
import { BendIntonationPanel } from '../features/practice/BendIntonationPanel';
import { DailyChallengeCard } from '../features/dashboard/DailyChallengeCard';
import { StageExamModal } from '../features/dashboard/StageExamModal';
import { EvolutionDiaryPanel } from '../features/dashboard/EvolutionDiaryPanel';
import { RepertoireProjectsPanel } from '../features/dashboard/RepertoireProjectsPanel';
import { PerformanceEvaluatorModal } from '../features/practice/PerformanceEvaluatorModal';
import { LibraryView } from '../features/library/LibraryView';
import { InteractiveFretboard } from '../components/Fretboard/InteractiveFretboard';
import { ChordDiagramSvg } from '../components/Fretboard/ChordDiagramSvg';
import { TUNINGS, generateChordVoicings } from '../theory';
import { mapMidiToFret, quantizeDuration } from '../audio/guitarMapping';
import { MASTERS_LICKS } from '../data/academyData';

// Minimal localStorage polyfill for Node SSR test environment
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
  };
}

describe('ArtGuitar v4.0 — Neural Obsidian X Full UI Render Smoke Tests (5 Workspaces, Lazy Host & SVGs)', () => {
  it('renders App root with Single-Line Workstation Header, 3 Calm Pillars, OLED Key Display & Drone', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('ART<span>GUITAR</span>');
    expect(html).toContain('ws-topbar');
    expect(html).toContain('Estúdio &amp; Solos');
    expect(html).toContain('Braço &amp; Escalas');
    expect(html).toContain('Acervo &amp; Prática');
    expect(html).toContain('Teoria Viva');
    expect(html).toContain('Plugar Guitarra');
    expect(html).toContain('Drone');
    expect(html).toContain('Ctrl+K');
    const lower = html.toLowerCase();
    expect(lower).not.toContain('mtproto');
    expect(lower).not.toContain('ampero');
    expect(lower).not.toContain('songsterr');
    expect(html).not.toContain('NaN');
  });

  it('renders DashboardView with 6-Axis SVG Mastery Radar and Offline Maestro Coach cleanly', () => {
    const html = renderToStaticMarkup(
      <DashboardView
        onNavigate={() => {}}
        onLaunchEvaluator={() => {}}
        onOpenFretboard={() => {}}
      />
    );
    expect(html).toContain('TREINO GUIADO DE HOJE');
    expect(html).toContain('RADAR DOS 6 PILARES');
    expect(html).toContain('MAESTRO ARTGUITAR');
    expect(html).toContain('<polygon');
    expect(html).not.toContain('NaN');
  });

  it('renders LickEngineeringView (Raio-X, Speed Builder, 52 Licks) and PerformanceEvaluatorModal cleanly', () => {
    const llHtml = renderToStaticMarkup(
      <LickEngineeringView
        onSendToStudio={() => {}}
        onExportGP8={() => {}}
        onLaunchEvaluator={() => {}}
        onNotify={() => {}}
      />
    );
    expect(llHtml).toContain('RAIO-X DE ENGENHARIA DO LICK');
    expect(llHtml).toContain('Speed Builder');
    expect(llHtml).toContain('52 Licks');
    expect(llHtml).toContain('Avaliar Meu Take (ms)');
    expect(llHtml).not.toContain('NaN');

    const lick = MASTERS_LICKS[0];
    const evalHtml = renderToStaticMarkup(
      <PerformanceEvaluatorModal
        target={{
          itemKey: `lick:${lick.id}`,
          title: `${lick.artist} — ${lick.title}`,
          category: 'lick',
          bpm: lick.bpm,
          beats: lick.beats,
        }}
        onClose={() => {}}
        onTakeSaved={() => {}}
        onNotify={() => {}}
      />
    );
    expect(evalHtml).toContain('AVALIADOR DE DESEMPENHO');
    expect(evalHtml).toContain('TABLATURA SINCRONIZADA');
    expect(evalHtml).toContain('Calibração &amp; Teste Rápido');
    expect(evalHtml).toContain('Calibrar Latência');
    expect(evalHtml).toContain('Motor PCM 5ms');
    expect(evalHtml).toContain('Metrônomo 1/4');
    expect(evalHtml).toContain('Testar Entrada');
    expect(evalHtml).toContain('Latência');
    expect(evalHtml).toContain('Gravar &amp; Avaliar Take');
    expect(evalHtml).not.toContain('NaN');
  });

  it('renders FretboardWorkspace cleanly in multiple keys and modes with valid SVG', () => {
    const html = renderToStaticMarkup(
      <FretboardWorkspace
        initialRootPc={9}
        initialScaleId="dorian"
        onSendToStudio={() => {}}
        onNotify={() => {}}
      />
    );
    expect(html).toContain('Modo Dórico');
    expect(html).toContain('Explorar &amp; Campo Harmônico');
    expect(html).toContain('Treinar 12 Tons (Braço Inteiro)');
    expect(html).toContain('Conectar Escalas (A → B)');
    expect(html).toContain('Harmonizar em Qualquer Tom');
    expect(html).toContain('<svg');
    expect(html).not.toContain('NaN');

    const btHtml = renderToStaticMarkup(
      <BackingTracksPanel
        currentRootPc={9}
        currentScaleId="dorian"
        bt={{
          track: null,
          analyzing: false,
          playing: false,
          currentTime: 0,
          duration: 0,
          speed: 1,
          volume: 0.85,
          loopA: null,
          loopB: null,
          loopEnabled: false,
          eqPreset: 'flat',
          eqLow: 0,
          eqMid: 0,
          eqHigh: 0,
          selectTrack: () => {},
          analyzeCurrentTrack: async () => {},
          togglePlay: () => {},
          seek: () => {},
          setSpeed: () => {},
          setVolume: () => {},
          setLoopA: () => {},
          setLoopB: () => {},
          setLoopEnabled: () => {},
          clearLoop: () => {},
          setEqPreset: () => {},
          setEqBands: () => {},
        }}
        looper={null}
        looperSnap={{
          phase: 'idle',
          layers: [],
          loopDurationSec: 0,
          progress: 0,
          currentBeat: 0,
          currentBar: 1,
          countBeat: 0,
          liveRms: 0,
        }}
        onApplyKeyToFretboard={() => {}}
        onNotify={() => {}}
      />
    );
    expect(btHtml).toContain('Biblioteca de Backing Tracks');
    expect(btHtml).toContain('Pedal Looper de Guitarra');
    expect(btHtml).toContain('Importar Backing Track');
    expect(btHtml).not.toContain('NaN');

    const ctHtml = renderToStaticMarkup(
      <ChordProgressionTrainer rootPc={0} onActiveChange={() => {}} />
    );
    expect(ctHtml).toContain('NASHVILLE, VOICE LEADING');
    expect(ctHtml).toContain('Blues 12 Compassos');
    expect(ctHtml).not.toContain('NaN');

    const cofHtml = renderToStaticMarkup(
      <CircleOfFifthsPanel
        rootPc={9}
        onSelectRoot={() => {}}
        onGoToScales={() => {}}
        trackTitle="Toto - Hold The Line"
        activeChordIdx={1}
        prevChord={{ start: 0, end: 3.5, chord: 'F#m', root_pc: 6, quality: 'm', notes: ['F#', 'A', 'C#'], roman: 'i', conf: 88 }}
        currentChord={{ start: 3.5, end: 5.5, chord: 'D', root_pc: 2, quality: 'Maj', notes: ['D', 'F#', 'A'], roman: 'bVI', conf: 86 }}
        nextChord={{ start: 5.5, end: 7.5, chord: 'E', root_pc: 4, quality: 'Maj', notes: ['E', 'G#', 'B'], roman: 'bVII', conf: 91 }}
        chords={[
          { start: 0, end: 3.5, chord: 'F#m', root_pc: 6, quality: 'm', notes: ['F#', 'A', 'C#'], roman: 'i', conf: 88 },
          { start: 3.5, end: 5.5, chord: 'D', root_pc: 2, quality: 'Maj', notes: ['D', 'F#', 'A'], roman: 'bVI', conf: 86 },
          { start: 5.5, end: 7.5, chord: 'E', root_pc: 4, quality: 'Maj', notes: ['E', 'G#', 'B'], roman: 'bVII', conf: 91 },
        ]}
        progressions={[
          { sequence: ['F#m', 'D', 'E'], romans: ['i', 'bVI', 'bVII'], count: 6, first_start: 0, first_end: 7.5 },
        ]}
        chordStats={[
          { chord: 'F#m', root_pc: 6, quality: 'm', roman: 'i', notes: ['F#', 'A', 'C#'], pct: 45, total_sec: 80, count: 12 },
        ]}
      />
    );
    expect(cofHtml).toContain('CÍRCULO DE QUINTAS VIVO');
    expect(cofHtml).toContain('PROGRESSÕES DETECTADAS NA MÚSICA');
    expect(cofHtml).toContain('F#m → D → E');
    expect(cofHtml).toContain('MAPA COMPLETO DE ACORDES');
    expect(cofHtml).not.toContain('NaN');
  });

  it('renders InteractiveFretboard (including avoid role & wood finishes) and ChordDiagramSvg with zero NaN', () => {
    const fbHtml = renderToStaticMarkup(
      <InteractiveFretboard
        tuning={TUNINGS.standard}
        wood="rosewood"
        dots={[
          { s: 5, f: 5, label: 'A', role: 'root' },
          { s: 3, f: 4, label: 'F#', role: 'characteristic' },
          { s: 3, f: 8, label: 'b5', role: 'avoid' },
        ]}
        arrows={[{ s: 2, fromFret: 5, toFret: 4 }]}
        highlightWindow={[4, 8]}
      />
    );
    expect(fbHtml).toContain('gap-fretboard-svg');
    expect(fbHtml).toContain('F#');
    expect(fbHtml).toContain('b5');
    expect(fbHtml).not.toContain('NaN');

    const voicings = generateChordVoicings(0, 'Maj7', TUNINGS.standard);
    expect(voicings.length).toBeGreaterThan(3);
    const diagHtml = renderToStaticMarkup(<ChordDiagramSvg voicing={voicings[0]} />);
    expect(diagHtml).toContain('<svg');
    expect(diagHtml).not.toContain('NaN');
  });

  it('renders AcademyView (154 Lessons, 12 Theory Chapters), TabStudioView, PluggedWorkspace, StudioBandWorkspace, SchoolWorkspace & LibraryView cleanly', () => {
    const acHtml = renderToStaticMarkup(
      <AcademyView
        progressMap={new Map()}
        onToggleComplete={() => {}}
        onOpenInFretboard={() => {}}
        onSendToStudio={() => {}}
        onExportGP8={() => {}}
        onLaunchEvaluator={() => {}}
      />
    );
    expect(acHtml).toContain('Academia ArtGuitar');
    expect(acHtml).toContain('154 Aulas');
    expect(acHtml).toContain('12 Capítulos');
    expect(acHtml).toContain('Avaliar Take (ms)');
    expect(acHtml).toContain('LABORATÓRIO INTERATIVO');
    expect(acHtml).toContain('MINI-QUIZ DE FIXAÇÃO');
    expect(acHtml).not.toContain('**');
    expect(acHtml).not.toContain('NaN');

    for (const lid of ['b1_1', 'b1_2', 'b1_3', 'b1_4', 'b1_5', 'b1_6']) {
      const labHtml = renderToStaticMarkup(<LessonVisualLab lessonId={lid} />);
      expect(labHtml).toContain('LABORATÓRIO INTERATIVO');
      expect(labHtml).not.toContain('NaN');
    }

    const pluggedHtml = renderToStaticMarkup(
      <PluggedWorkspace onLaunchEvaluator={() => {}} onSendToStudio={() => {}} onNotify={() => {}} />
    );
    expect(pluggedHtml).toContain('Arena &amp; Técnica');
    expect(pluggedHtml).toContain('Métricas &amp; Evolução');
    expect(pluggedHtml).toContain('Modo Solo (Alvos)');
    expect(pluggedHtml).toContain('Reflexo &amp; Ouvido');
    expect(pluggedHtml).toContain('Bends &amp; Afinador');
    expect(pluggedHtml.toLowerCase()).not.toContain('ampero');
    expect(pluggedHtml).not.toContain('NaN');

    const arenaHtml = renderToStaticMarkup(
      <LiveTechniqueArena
        onLaunchEvaluator={() => {}}
        onSendToStudio={() => {}}
        onTakeSaved={() => {}}
        onNotify={() => {}}
      />
    );
    expect(arenaHtml).toContain('Ligar Guitarra (Ao Vivo)');
    expect(arenaHtml).toContain('Modo Espera (Wait Mode Ao Vivo)');
    expect(arenaHtml).toContain('Groove Ao Vivo');
    expect(arenaHtml).toContain('Spider');
    expect(arenaHtml).not.toContain('NaN');

    const metricsHtml = renderToStaticMarkup(
      <TechniqueMetricsPanel onTrainFamily={() => {}} />
    );
    expect(metricsHtml).toContain('TAKES AVALIADOS');
    expect(metricsHtml).toContain('MATRIZ DE MAESTRIA');
    expect(metricsHtml).not.toContain('NaN');

    const studioBandHtml = renderToStaticMarkup(
      <PersistentAudioHost onNotify={() => {}}>
        <StudioBandWorkspace onExportGP8={() => {}} onOpenLocalGP8={() => {}} onNotify={() => {}} />
      </PersistentAudioHost>
    );
    expect(studioBandHtml).toContain('Backing Tracks &amp; Stems');
    expect(studioBandHtml).toContain('Speed-Ramp Automático');
    expect(studioBandHtml).toContain('BRAÇO VIVO SINCRONIZADO');
    expect(studioBandHtml).toContain('Bateria &amp; Progressões');
    expect(studioBandHtml).toContain('Looper 4 Camadas');
    expect(studioBandHtml).toContain('Projetos de Repertório');
    expect(studioBandHtml).toContain('Estúdio TAB &amp; GP8');
    expect(studioBandHtml).not.toContain('NaN');

    const schoolHtml = renderToStaticMarkup(
      <SchoolWorkspace
        progressMap={new Map()}
        onToggleComplete={() => {}}
        onExportGP8={() => {}}
        onOpenLocalGP8={() => {}}
        onRefreshStatus={() => {}}
        onNotify={() => {}}
      />
    );
    expect(schoolHtml).toContain('Academia &amp; Teoria Aplicada');
    expect(schoolHtml).toContain('Lick Lab &amp; Enclosures');
    expect(schoolHtml).toContain('Meu Acervo');
    expect(schoolHtml).not.toContain('NaN');

    const tabStripHtml = renderToStaticMarkup(<TabStrip beats={MASTERS_LICKS[0].beats} />);
    expect(tabStripHtml).toContain('dark-console');
    expect(tabStripHtml).not.toContain('NaN');

    const tabHtml = renderToStaticMarkup(
      <TabStudioView
        incomingScore={null}
        onExportGP8={() => {}}
        onOpenLocalGP8={() => {}}
        onNotify={() => {}}
      />
    );
    expect(tabHtml).toContain('Abrir no Guitar Pro 8');
    expect(tabHtml).toContain('Minhas Tabs');
    expect(tabHtml).toContain('Converter PDF');
    expect(tabHtml).toContain('Editor Interativo de TAB');
    expect(tabHtml.toLowerCase()).not.toContain('songsterr');
    expect(tabHtml).not.toContain('NaN');

    const modalHtml = renderToStaticMarkup(
      <PdfTabConverterModal
        open={true}
        onClose={() => {}}
        onConverted={() => {}}
        onOpenInStudio={() => {}}
        onOpenGP8={() => {}}
        onNotify={() => {}}
      />
    );
    expect(modalHtml).toContain('CONVERSOR PDF');
    expect(modalHtml).toContain('100% Offline');
    expect(modalHtml).toContain('Assistente Sem API');
    expect(modalHtml).not.toContain('NaN');

    const trHtml = renderToStaticMarkup(<GuitarTrainerPanel onNotify={() => {}} />);
    expect(trHtml).toContain('Achar Nota em Todo o Braço');
    expect(trHtml).toContain('Sem Tempo');
    expect(trHtml).toContain('Com Tempo');
    expect(trHtml).toContain('Rotação 12 Tons');
    expect(trHtml).not.toContain('NaN');

    const libHtml = renderToStaticMarkup(
      <LibraryView
        onOpenTabInStudio={() => {}}
        onOpenLocalGP8={() => {}}
        onNotify={() => {}}
        onRefreshStatus={() => {}}
      />
    );
    expect(libHtml).toContain('Sincronizar Pastas');
    expect(libHtml).not.toContain('NaN');

    const diagHtml = renderToStaticMarkup(
      <OnboardingDiagnosticModal
        open={true}
        canClose={true}
        onClose={() => {}}
        onSaved={() => {}}
      />
    );
    expect(diagHtml).toContain('DIAGNÓSTICO DO CONSERVATÓRIO');
    expect(diagHtml).toContain('Braço &amp; CAGED');
    expect(diagHtml).toContain('20 min / dia');
    expect(diagHtml).not.toContain('NaN');

    // Lot 1 (Units 1, 2 & 3 — 16 gold-standard interactive labs)
    const lot1Ids = [
      'b1_1', 'b1_2', 'b1_3', 'b1_4', 'b1_5', 'b1_6',
      'b2_1', 'b2_2', 'b2_3', 'b2_4', 'b2_5',
      'b3_1', 'b3_2', 'b3_3', 'b3_4', 'b3_5',
    ];
    for (const lid of lot1Ids) {
      const labHtml = renderToStaticMarkup(<LessonVisualLab lessonId={lid} />);
      expect(labHtml.length).toBeGreaterThan(200);
      expect(labHtml).not.toContain('NaN');
      expect(labHtml).not.toContain('**');
    }

    // Phase A: Symmetric Arpeggio Cycles & Triad Pairs Panel
    const cycHtml = renderToStaticMarkup(
      <ArpeggioCyclesPanel
        rootPc={9}
        onSendToStudio={() => {}}
        onLaunchEvaluator={() => {}}
      />
    );
    expect(cycHtml).toContain('CICLOS SIMÉTRICOS');
    expect(cycHtml).toContain('Am7');
    expect(cycHtml).toContain('Cm7');
    expect(cycHtml).toContain('Alternado (Sobe/Desce)');
    expect(cycHtml).toContain('Avaliar no Maestro (ms)');
    expect(cycHtml).toContain('Enviar para o Estúdio TAB / GP8');
    expect(cycHtml).not.toContain('NaN');

    // Phase B: Scale Dash, Bend Intonation (±12¢), Daily Challenge & Upgraded Progression Trainer
    const dashHtml = renderToStaticMarkup(<ScaleDashPanel />);
    expect(dashHtml).toContain('SCALE DASH');
    expect(dashHtml).toContain('Log de Erros');
    expect(dashHtml).not.toContain('NaN');

    const bendHtml = renderToStaticMarkup(<BendIntonationPanel />);
    expect(bendHtml).toContain('AFINAÇÃO DE BENDS EM CENTS');
    expect(bendHtml).toContain('±12¢');
    expect(bendHtml).not.toContain('NaN');

    const dailyHtml = renderToStaticMarkup(<DailyChallengeCard />);
    expect(dailyHtml).toContain('DESAFIO DIÁRIO');
    expect(dailyHtml).toContain('Streak:');
    expect(dailyHtml).not.toContain('NaN');

    const progHtml = renderToStaticMarkup(<ChordProgressionTrainer rootPc={0} onActiveChange={() => {}} />);
    expect(progHtml).toContain('Nashville');
    expect(progHtml).toContain('VL:');
    expect(progHtml).toContain('Rock / Metal (PM Chug)');
    expect(progHtml).not.toContain('NaN');

    // Sprint 1: Solo Mode, 3-Gate Stage Exam, Evolution Diary & Repertoire Projects
    const soloHtml = renderToStaticMarkup(<SoloModePanel />);
    expect(soloHtml).toContain('TOM QUAYLE');
    expect(soloHtml).toContain('Modo Cego');
    expect(soloHtml).not.toContain('NaN');

    const examHtml = renderToStaticMarkup(
      <StageExamModal
        open={true}
        stageId={1}
        stageCode="S01"
        stageTitle="Mapeamento do Braço"
        scaleId="major"
        onClose={() => {}}
        onLaunchMaestro={() => {}}
        onPromoted={() => {}}
        onNotify={() => {}}
      />
    );
    expect(examHtml).toContain('3 PORTÕES REAIS');
    expect(examHtml).toContain('Portão 1');
    expect(examHtml).not.toContain('NaN');

    const diaryHtml = renderToStaticMarkup(<EvolutionDiaryPanel />);
    expect(diaryHtml).toContain('DIÁRIO DE EVOLUÇÃO');
    expect(diaryHtml).not.toContain('NaN');

    const repHtml = renderToStaticMarkup(<RepertoireProjectsPanel />);
    expect(repHtml).toContain('PROJETOS DE REPERTÓRIO');
    expect(repHtml).not.toContain('NaN');

    // Sprint 2: Stem Mixer Panel & Low-Latency DI Bridge Card
    const stemHtml = renderToStaticMarkup(
      <StemMixerPanel
        trackKey="user:1"
        trackTitle="Hold The Line"
        playing={false}
        currentTime={0}
        speed={1}
        masterVolume={0.85}
        loopA={null}
        loopB={null}
        loopEnabled={false}
      />
    );
    expect(stemHtml).toContain('SEPARADOR DE STEMS OFFLINE');
    expect(stemHtml).toContain('6 Stems');
    expect(stemHtml).not.toContain('NaN');

    const diHtml = renderToStaticMarkup(<AudioDiBridgeCard />);
    expect(diHtml).toContain('PONTE DE CAPTURA DI');
    expect(diHtml).not.toContain('NaN');

    // Sprint 3: Extreme Arpeggios/Tapping, Enclosures, 12-Key Live Theory & Studio Rack Modal
    const extHtml = renderToStaticMarkup(
      <ExtremeArpTappingPanel rootPc={9} onSendToStudio={() => {}} onLaunchEvaluator={() => {}} />
    );
    expect(extHtml).toContain('TAPPING PIANÍSTICO');
    expect(extHtml).toContain('String Skipping');
    expect(extHtml).not.toContain('NaN');

    const encHtml = renderToStaticMarkup(
      <EnclosureLabPanel onSendToStudio={() => {}} onLaunchEvaluator={() => {}} onNotify={() => {}} />
    );
    expect(encHtml).toContain('ENCLOSURES CROMÁTICOS');
    expect(encHtml).toContain('4 ATOS');
    expect(encHtml).not.toContain('NaN');

    const thHtml = renderToStaticMarkup(
      <ConservatoryTheoryView
        onOpenInFretboard={() => {}}
        onLaunchEvaluator={() => {}}
        onSendToStudio={() => {}}
      />
    );
    expect(thHtml).toContain('TRANSPOR AULA AO VIVO');
    expect(thHtml).toContain('MÓDULOS DOMINADOS');
    expect(thHtml).toContain('Modos Gregos');
    expect(thHtml).toContain('Menor Harmônica');
    expect(thHtml).toContain('Polirritmia &amp; Compassos 7/8');
    expect(thHtml).toContain('ESTUDO APLICADO');
    expect(thHtml).not.toContain('NaN');

    const polyHtml = renderToStaticMarkup(<PolyrhythmLabCard />);
    expect(polyHtml).toContain('LABORATÓRIO POLIRRÍTMICO');
    expect(polyHtml).toContain('3:2');
    expect(polyHtml).toContain('7/8 (2+2+3)');
    expect(polyHtml).not.toContain('NaN');
  });
});

describe('Guitar-to-TAB Smart Fret Mapping & Duration Quantizer', () => {
  it('maps MIDI notes to ergonomic string/fret according to chosen neck region', () => {
    const low = mapMidiToFret(64, 'low');
    expect(low).not.toBeNull();
    expect(low!.f).toBeGreaterThanOrEqual(0);
    expect(low!.f).toBeLessThanOrEqual(5);

    const mid = mapMidiToFret(64, 'mid');
    expect(mid).not.toBeNull();
    expect(mid!.f).toBeGreaterThanOrEqual(5);
    expect(mid!.f).toBeLessThanOrEqual(10);

    const high = mapMidiToFret(64, 'high');
    expect(high).not.toBeNull();
    expect(high!.f).toBeGreaterThanOrEqual(9);
    expect(high!.f).toBeLessThanOrEqual(15);

    const upper = mapMidiToFret(64, 'upper');
    expect(upper).not.toBeNull();
    expect(upper!.f).toBeGreaterThanOrEqual(14);
    expect(upper!.f).toBeLessThanOrEqual(22);
  });

  it('minimizes hand jump in auto mode based on previous position', () => {
    const next = mapMidiToFret(67, 'auto', { s: 3, f: 9 });
    expect(next).toEqual({ s: 2, f: 8 });
  });

  it('returns null for out-of-range MIDI notes', () => {
    expect(mapMidiToFret(20, 'auto')).toBeNull();
    expect(mapMidiToFret(110, 'auto')).toBeNull();
  });

  it('quantizes elapsed note durations accurately at 120 BPM (quarter = 500ms)', () => {
    expect(quantizeDuration(1600, 120)).toBe('1');
    expect(quantizeDuration(950, 120)).toBe('2');
    expect(quantizeDuration(500, 120)).toBe('4');
    expect(quantizeDuration(250, 120)).toBe('8');
    expect(quantizeDuration(120, 120)).toBe('16');
  });
});
