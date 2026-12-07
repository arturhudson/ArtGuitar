# ArtGuitar v5 — Studio Workstation

Estação desktop local para estudo avançado de guitarra, análise harmônica multi-trilha, leitura em partitura/TAB e treino em tempo real conectado ao instrumento.

## Pilares do Workspace

1. **Estúdio & Solos** — Destrinchador Harmônico com suporte a `.gp` / `.gp3–.gp5` / `.gpx` / MusicXML / MIDI / Áudio / TAB ASCII, leitura de trilhas acompanhantes (Base/Baixo/Teclado), classificação de origem harmônica, decomposição de *double-stops* e condução de vozes, palco **AlphaTab** sincronizado ao Inspetor Harmônico, *Speed Trainer*, Loop A–B e **Song Lab**.
2. **Braço & Escalas** — Braço SVG interativo de 24 casas em 12 tons e 12 afinações, sistemas CAGED / 3-NPS / Arpejos & Ciclos, Campo Harmônico e Empréstimo Modal, **Treinar 12 Tons (Braço Inteiro)**, **Conectar Escalas (A → B)** com pivôs e setas de resolução (`±½ tom`), e **Harmonizar em Qualquer Tom**.
3. **Acervo & Prática** — Navegador para cursos locais/Google Drive em *Split-View* redimensionável (Vídeo + PDF/TAB) com conversão PDF→TAB e envio em 1 clique para o Destrinchador (`mediaId`), além de **Banda & Stems**, **Treino Plugado (Maestro 5ms & Timing Highway)**, **Sessão & Repertório** e **Academia & Lick Lab**.
4. **Teoria Viva** — Currículo de conservatório em **12 módulos** com transposição ao vivo para 12 tons, **Estúdio de Escalas "Sobe & Desce"** (12 padrões × 4 direções × 5 geometrias × 3 articulações), campo harmônico clicável, notas-guia `II–V–I`, comparador A vs. B, laboratório polirrítmico e quiz dinâmico.

## Arquitetura do Projeto

- **`backend/`**: Servidor HTTP multi-thread em Python (`server.py`, porta `8766`), persistência SQLite (`database.py`), parsers multi-trilha (`solo_parsers.py`), analisador harmônico (`solo_analyzer.py`), ponte Guitar Pro (`guitarpro_bridge.py`), conversor PDF→TAB (`pdf_tab_converter.py`, `pdf_vector_parser.py`), compatibilidade de vídeo (`video_compat.py`), separador de stems (`stem_separator.py`) e curadoria do acervo (`scanner.py`, `course_organizer.py`, `curriculum_curator.py`).
- **`frontend/`**: Aplicação **React 19 + TypeScript + Vite 6 + Zustand**:
  - `src/App.tsx` e `src/store/useStudioStore.ts` — Shell principal de 4 pilares e estado global compartilhado.
  - `public/worklets/pcm-capture-processor.js`, `src/audio/pitchYin.ts`, `src/audio/liveSignalEngine.ts`, `src/context/PersistentAudioHost.tsx` — Motor DSP WebAudio de baixa latência (2 canais L/R, passa-banda `65–1450 Hz`, YIN em janela dupla, estabilizador anti-oitava e calibração de latência).
  - `src/theory/` — Motores puros de escalas, acordes, *voicings*, *scale mastery*, conexões `A → B`, harmonização e drills `"Sobe & Desce"`.
  - `src/components/SoloDeconstructor/`, `src/features/fretboard/`, `src/features/library/`, `src/features/academy/` — Workspaces de estúdio e estudo.
- **Launchers Windows**: `Iniciar_ArtGuitar.bat` e `launch_desktop.pyw`.

## Como Executar & Testar

### Frontend
```powershell
cd frontend
npm install
npm run build      # Compila o bundle de produção em frontend/dist/
npm test           # Executa a suíte Vitest
npm run typecheck  # Verificação TypeScript
```

### Backend & App Local
```powershell
python -m backend.server 8766
python -m unittest discover -s backend/tests -v
```

No Windows, também é possível iniciar direto via `Iniciar_ArtGuitar.bat` ou `launch_desktop.pyw`.

## Dados Locais (Não Versionados)

As pastas `data/` (banco SQLite `guitar_atelier.db` e caches), `Exports_GuitarPro/`, `Tabs_Baixadas/`, `tools/`, `node_modules/`, `frontend/dist/` e arquivos de mídia/ambiente (`*.db`, `*.mp3`, `*.wav`, `*.mp4`, `*.env`) são ignoradas pelo `.gitignore` e permanecem exclusivamente na máquina local.
