// ============================================================================
// ARTGUITAR 2.4 — Gold-Standard Deep Conservatory Content for Unit 1 (b1_1..b1_6)
// Pattern to be replicated across Units 2..N:
//   - Deep multi-section treatise (renders **bold** and `code` cleanly — zero raw **)
//   - Real application across Rock & Metal, Blues, Jazz, and Country
//   - Common Beginner & Intermediate Mistakes + Exact Fixes
//   - Interactive 3–4 Question Mini-Quiz per lesson
// ============================================================================

export interface LessonQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface EnrichedLessonContent {
  sections: { heading: string; body: string }[];
  styleApplications: { style: 'Rock & Metal' | 'Blues' | 'Jazz' | 'Country'; text: string }[];
  commonMistakes: { mistake: string; fix: string }[];
  quiz: LessonQuizQuestion[];
}

export const UNIT1_ENRICHED: Record<string, EnrichedLessonContent> = {
  b1_1: {
    sections: [
      {
        heading: '1. Física dos Captadores: Por que a Posição Muda Tudo',
        body: 'Uma corda presa entre o `Nut` e a `Ponte` vibra com maior amplitude física no centro (sobre o **captador do braço**) e com deslocamento menor, porém mais rico em harmônicos agudos, perto da extremidade (sobre o **captador da ponte**). Por isso o captador do braço soa quente, vocal e encorpado, enquanto o da ponte entrega ataque imediato e clareza em distorções pesadas.',
      },
      {
        heading: '2. Single-Coil vs. Humbucker (Ruído, Saída & Médios)',
        body: '**Single-Coils** (Stratocaster/Telecaster) têm uma única bobina: resposta rápida, agudos cristalinos e o clássico estalo percussivo, mas captam ruído de rede elétrica (`60 Hz`). **Humbuckers** (Les Paul/Superstrat) ligam duas bobinas em polaridade oposta para cancelar o ruído (*hum-bucking*), dobrando o sinal de saída e comprimindo os médios — o padrão do **Rock e Metal moderno**.',
      },
      {
        heading: '3. O Segredo Profissional dos Knobs Volume & Tone',
        body: 'Guitarristas amadores deixam `Volume` e `Tone` travados no `10` o tempo inteiro. Em amplificadores valvulados ou modeladores como a **Ampero II Stage**, recuar o **Volume** para `6–7` limpa a saturação mantendo dinâmica orgânica; já recuar o **Tone** para `5–7` remove a aspereza dos agudos e transforma um timbre estridente em um som aveludado de estúdio.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Humbucker na **Ponte** (Volume 10, Tone 9–10) para riffs cirúrgicos com Palm Mute; troque para o **Braço** em solos melódicos cantados (Slash, Petrucci, Synyster Gates).' },
      { style: 'Blues', text: 'Single-Coil no **Braço** ou **Posição 4** com Volume em `7–8` para bases limpas e `10` na hora do solo — controle de ganho direto no dedo mínimo.' },
      { style: 'Jazz', text: 'Humbucker do **Braço** com **Tone em 4–6** para cortar o estalo da palheta e destacar o corpo quente dos acordes Drop 2.' },
      { style: 'Country', text: 'Single-Coil na **Ponte** (Telecaster *twang*) ou **Posição 2** com Volume 10 e ataque firme perto da ponte para *chicken pickin\'* cristalino.' },
    ],
    commonMistakes: [
      { mistake: 'Tocar riffs pesados com distorção no captador do braço', fix: 'Use o captador da **ponte** para graves firmes e definição de palhetada; deixe o braço para solos e arpejos fluidos.' },
      { mistake: 'Pressionar a corda no meio da casa em vez de perto do traste', fix: 'Encoste o dedo logo atrás do traste metálico: exige metade da força e elimina trastejamento.' },
      { mistake: 'Ignorar a regulagem de oitavas na ponte', fix: 'Compare a nota da casa 12 com o harmônico natural da casa 12; se divergirem, ajuste o saddle.' },
    ],
    quiz: [
      {
        question: 'Qual captador entrega mais definição, ataque percussivo e controle de graves para riffs de Rock/Metal com Palm Mute?',
        options: ['Captador do Braço (Neck)', 'Captador do Meio (Middle)', 'Captador da Ponte (Bridge)', 'Qualquer um com Tone em 2'],
        correctIndex: 2,
        explanation: 'Perto da ponte a corda vibra de forma mais tensa e rica em médios-agudos, mantendo riffs pesados definidos e sem embolar.',
      },
      {
        question: 'Qual é a principal diferença física entre um Humbucker e um Single-Coil?',
        options: [
          'Humbucker usa duas bobinas opostas que cancelam ruído (60Hz) e entregam mais médios/saída',
          'Single-Coil só funciona em guitarras de 7 cordas',
          'Humbucker não tem controle de Volume',
          'Single-Coil sempre tem mais ganho que Humbucker',
        ],
        correctIndex: 0,
        explanation: 'As duas bobinas em polaridade invertida cancelam o zumbido elétrico (hum) e produzem timbre mais encorpado.',
      },
      {
        question: 'Como limpar instantaneamente um timbre saturado sem pisar em nenhum pedal?',
        options: ['Abaixar o knob de Volume da guitarra para 6–7', 'Trocar para cordas mais finas', 'Aumentar o Tone para 10', 'Tocar perto do nut'],
        correctIndex: 0,
        explanation: 'Reduzir o sinal enviado ao pré-amp diminui a saturação naturalmente, mantendo dinâmica expressiva.',
      },
    ],
  },

  b1_2: {
    sections: [
      {
        heading: '1. Alinhamento do Punho: A Lei Zero da Velocidade',
        body: 'Todos os tendões que movem seus dedos passam pelo **túnel do carpo**. Quando o punho esquerdo dobra em ângulo agudo (`> 35°`), os tendões sofrem atrito e você perde velocidade e resistência em minutos. Inclinar o braço da guitarra para cima (~`45°` na **Postura Clássica**) mantém o antebraço e a mão quase em linha reta.',
      },
      {
        heading: '2. Polegar Móvel vs. Polegar Travado',
        body: 'Não existe uma única posição fixa de polegar para tudo: em **escalas 3-NPS, arpejos e pestanas**, o polegar deve descansar no **centro das costas do braço** (oposto ao dedo médio) criando espaço de arco na palma. Já em **bends de 1 tom e vibratos largos**, subir o polegar para a borda superior funciona como alavanca biomecânica segura.',
      },
      {
        heading: '3. Postura em Pé = Postura Sentado',
        body: 'Um erro clássico é estudar sentado com a guitarra alta e, ao ficar em pé, soltar a correia até a cintura — isso destrói sua memória muscular. Ajuste a correia de forma que a guitarra quase não mude de posição quando você levanta.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Postura **Clássica (45°)** (Kiko Loureiro, John Petrucci, Guthrie Govan) libera aberturas de 5–6 casas em 3-NPS e sweeps limpos sem dor no punho.' },
      { style: 'Blues', text: 'Postura **Casual** com polegar apoiado na borda superior para gerar torque de punho nos bends de `1` e `1½` tom (SRV, Hendrix, Mayer).' },
      { style: 'Jazz', text: 'Braço elevado (~`40°`) com polegar centralizado atrás do braço para montar voicings Drop 2/3 e aberturas quartais sem esmagar cordas vizinhas.' },
      { style: 'Country', text: 'Braço estável e punho direito solto sobre a ponte para alternar rapidamente entre palheta e dedos médio/anelar (*hybrid picking*).' },
    ],
    commonMistakes: [
      { mistake: 'Curvar as costas e o pescoço para enxergar o braço de frente', fix: 'Use as **marcações laterais (side dots)** na borda superior da escala e mantenha a coluna reta.' },
      { mistake: 'Deixar a palma esquerda colada na parte de baixo do braço durante escalas', fix: 'Crie uma "janela de ar" entre a palma e a madeira para os dedos atacarem de ponta.' },
      { mistake: 'Elevar o ombro direito ao acelerar a palhetada', fix: 'Respire fundo e solte o ombro antes de cada take no Maestro — tensão no trapézio gera atraso (`+ms`).' },
    ],
    quiz: [
      {
        question: 'Por que a Postura Clássica (guitarra na perna esquerda a ~45°) é preferida para técnica avançada, Metal e Jazz?',
        options: [
          'Porque deixa o punho esquerdo quase reto, liberando máxima abertura dos dedos sem comprimir tendões',
          'Porque aumenta o volume dos captadores',
          'Porque dispensa o uso de palheta',
          'Porque impede fazer bends',
        ],
        correctIndex: 0,
        explanation: 'O braço elevado alinha punho e antebraço, permitindo aberturas amplas com esforço mínimo.',
      },
      {
        question: 'Quando faz sentido subir o polegar esquerdo até a borda superior do braço?',
        options: ['Ao fazer bends largos e vibrato rotacional de Blues/Rock', 'Ao tocar escalas 3-NPS rápidas', 'Ao montar acordes quartais abertos', 'Nunca em hipótese alguma'],
        correctIndex: 0,
        explanation: 'O polegar acima do braço serve como ponto de apoio (alavanca) para girar o punho em bends e vibratos.',
      },
      {
        question: 'Como evitar dor nas costas ao conferir em qual casa você está tocando?',
        options: ['Olhar pelas marcações laterais (side dots) na borda superior do braço', 'Deitar a guitarra na horizontal no colo', 'Abaixar a cabeça até encostar no corpo da guitarra', 'Tocar sempre de olhos fechados desde o dia 1'],
        correctIndex: 0,
        explanation: 'Os side dots foram projetados exatamente para você se localizar mantendo postura ereta.',
      },
    ],
  },

  b1_3: {
    sections: [
      {
        heading: '1. A Afinação Padrão E–A–D–G–B–e e a Lógica das Quartas',
        body: 'Da 6ª corda (mais grossa) para a 1ª (mais fina), a guitarra padrão é afinada em `E2 – A2 – D3 – G3 – B3 – E4`. Quase todos os pares vizinhos estão separados por uma **4ª Justa (5 semitons)** — o que torna a geometria de escalas e arpejos simétrica. A única exceção é entre a **3ª corda (`G`) e a 2ª corda (`B`)**, separadas por uma **3ª Maior (4 semitons)**.',
      },
      {
        heading: '2. Por que Existe a Exceção da 4ª Casa na Corda G?',
        body: 'Se a guitarra fosse afinada inteira em 4ªs (`E–A–D–G–C–F`), montar acordes abertos e pestanas de 6 cordas seria quase impossível. Abaixar as duas cordas agudas em 1 semitom faz a 1ª e a 6ª cordas serem ambas `E` (2 oitavas de distância), criando o famoso deslocamento de **+1 casa** toda vez que você cruza da corda `G` para a corda `B`.',
      },
      {
        heading: '3. Afinação de Estúdio: Ouvindo Batimentos + Subindo a Tensão',
        body: 'Ao comparar duas notas em uníssono (ex.: 6ª corda casa 5 vs. 5ª corda solta), pequenas diferenças de frequência criam uma pulsação audível chamada **batimento acústico** (*uau-uau-uau*). Conforme você aproxima a afinação, o batimento desacelera até sumir completamente. Regra de ouro: se passar do ponto, **solte abaixo da nota e suba novamente** para travar a engrenagem da tarraxa.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Além de `E Standard`, domine `Drop D` (6ª corda em `D`, igual à 4ª solta) e `Eb Standard` — afinar sempre atacando com a mesma força do riff.' },
      { style: 'Blues', text: 'Muitos clássicos (SRV, Hendrix, BB King) usam `Eb Standard` (½ tom abaixo) para aliviar a tensão das cordas grossas nos bends.' },
      { style: 'Jazz', text: 'Afinação impecável em acordes complexos (`Maj7#11`, `m9`) é crítica: 6 cents fora em uma 3ª já faz o voicing soar turvo.' },
      { style: 'Country', text: 'Double-stops e cordas soltas ressoando juntas expõem qualquer micro-desafinação — sempre confira a afinação tocando um acorde de `E` e `G` aberto.' },
    ],
    commonMistakes: [
      { mistake: 'Afinar descendo a tarraxa e parar direto na nota', fix: 'A folga da engrenagem faz a corda desafinar no primeiro bend — sempre desça abaixo e chegue na nota **subindo**.' },
      { mistake: 'Usar a 5ª casa na corda G para afinar a corda B', fix: 'Na 3ª corda (`G`), a nota `B` fica na **4ª casa** (a 5ª casa é `C`!).' },
      { mistake: 'Afinar usando o captador da ponte com distorção ligada', fix: 'Use o **captador do braço limpo** (fundamental mais pura) para o afinador YIN travar instantaneamente.' },
    ],
    quiz: [
      {
        question: 'Em qual casa da 3ª corda (G) você encontra a nota B para afinar a 2ª corda solta?',
        options: ['5ª casa', '4ª casa (exceção da 3ª Maior)', '3ª casa', '7ª casa'],
        correctIndex: 1,
        explanation: 'Entre G e B existe uma 3ª Maior (4 semitons), por isso a referência na corda G é a 4ª casa.',
      },
      {
        question: 'Se você apertou demais a tarraxa e passou acima da nota desejada, o que deve fazer?',
        options: [
          'Apenas soltar um pouquinho até cair na nota',
          'Soltar a corda ABAIXO da nota alvo e subir novamente até cravar a afinação',
          'Puxar a corda com força na casa 12',
          'Abaixar o knob de Tone',
        ],
        correctIndex: 1,
        explanation: 'Chegar na nota sempre aumentando a tensão elimina folga mecânica nas tarraxas e mantém a guitarra afinada.',
      },
      {
        question: 'O que indica o desaparecimento do "batimento" (ondulação uau-uau) ao tocar duas cordas em uníssono?',
        options: ['Que as duas cordas atingiram exatamente a mesma frequência', 'Que a corda está velha', 'Que o captador está desligado', 'Que a guitarra está 1 oitava abaixo'],
        correctIndex: 0,
        explanation: 'Batimentos ocorrem pela interferência entre duas frequências ligeiramente diferentes; quando somem, o uníssono está cravado.',
      },
    ],
  },

  b1_4: {
    sections: [
      {
        heading: '1. Pegada Ergonômica: Ponto de Contato & Estabilidade',
        body: 'Curvar naturalmente o dedo indicador e apoiar a palheta na **lateral da última falange**, fechando o **polegar** por cima em cruz, cria uma pinça firme sem esmagar a palheta. Deixe apenas `3–4 mm` da ponta expostos: ponta comprida demais dobra, enrosca entre as cordas e gera atraso rítmico.',
      },
      {
        heading: '2. Edge Picking (Ângulo de Ataque) & Escape de Palheta (Troy Grady)',
        body: 'Atacar a corda perfeitamente paralelo (`0°`) gera máximo atrito. Inclinar a palheta entre **`15°` e `30°`** (*edge picking*) faz a borda chanfrada deslizar pela corda com fluidez. Além disso, perceba o conceito de **escape (USX / DSX)**: ao trocar de corda, a palheta precisa sair *acima* do plano das cordas para não bater na corda vizinha.',
      },
      {
        heading: '3. Espessura & Geometria da Palheta',
        body: 'Palhetas finas (`0.50–0.73 mm`) funcionam como compressores naturais para levadas de violão/base leve, mas têm atraso mecânico (*lag*) em palhetada alternada rápida. Palhetas rígidas (`1.14–2.0 mm`, ex.: *Jazz III*) transferem 100% do movimento do punho para a corda com precisão de milissegundos.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Palheta rígida (`1.14–1.5 mm`, ponta afiada) + `20–30°` de edge picking para gallops, downpicking pesado e 3-NPS limpo acima de `140 BPM`.' },
      { style: 'Blues', text: 'Variação dinâmica constante: pegada frouxa para sussurros limpos e ataque mais plano (`0–10°`) para estalar a corda nas frases de clímax.' },
      { style: 'Jazz', text: 'Palheta grossa (`1.5–2.5 mm`) com borda arredondada (ou tocando levemente com o ombro da palheta) para som encorpado sem estalo agudo.' },
      { style: 'Country', text: 'Palheta média-firme (`0.88–1.14 mm`) combinada com dedos médio (`m`) e anelar (`a`) livres para *hybrid picking* e *chicken pickin\'*.' },
    ],
    commonMistakes: [
      { mistake: 'Segurar a palheta com as pontas de 3 dedos (como segurar uma caneta)', fix: 'Use a lateral do indicador + polpa do polegar para liberar o punho e os dedos `m`/`a` para hybrid picking.' },
      { mistake: 'Tocar com movimento inteiro do cotovelo em vez do punho/antebraço', fix: 'Apoie levemente o antebraço no corpo da guitarra e gere o ataque com rotação curta e relaxada do punho.' },
      { mistake: 'Expor metade da palheta para fora dos dedos', fix: 'Encolha a pegada até aparecerem apenas `3–4 mm` da ponta — ganho imediato de controle e precisão.' },
    ],
    quiz: [
      {
        question: 'Qual inclinação de ataque (edge picking) oferece o melhor equilíbrio entre clareza e velocidade sem enroscar na corda?',
        options: ['Exatamente 0° completamente travado', 'Entre 15° e 30° deslizando pela borda da palheta', '90° perpendicular à corda', 'Segurar a palheta ao contrário'],
        correctIndex: 1,
        explanation: 'Inclinar 15°–30° reduz drasticamente o atrito mecânico, permitindo palhetada rápida e limpa.',
      },
      {
        question: 'Por que guitarristas de Metal, Shred e Jazz preferem palhetas rígidas (1.14mm a 2.0mm)?',
        options: [
          'Porque não dobram ao tocar a corda, dando resposta imediata e controle total de dinâmica/tempo',
          'Porque produzem menos volume',
          'Porque são obrigatórias para fazer acordes abertos',
          'Porque afinam a guitarra sozinhas',
        ],
        correctIndex: 0,
        explanation: 'Sem flexão excessiva, o momento em que o punho se move é exatamente o momento em que a nota soa.',
      },
      {
        question: 'Quanto da ponta da palheta deve ficar visível além dos dedos para máxima precisão?',
        options: ['Cerca de 3 a 4 mm', 'Mais de 15 mm', 'A palheta inteira', 'Nenhum milímetro'],
        correctIndex: 0,
        explanation: 'Ponta curta reduz alavanca indesejada e evita que a palheta fique presa entre cordas adjacentes.',
      },
    ],
  },

  b1_5: {
    sections: [
      {
        heading: '1. Anatomia da Tablatura (TAB): Por que a 1ª Corda Fica em Cima',
        body: 'A tablatura mostra o braço como se você estivesse olhando para baixo enquanto toca: a linha de **cima** é a `1ª corda (e)` (mais fina/aguda) e a linha de **baixo** é a `6ª corda (E)` (mais grossa/grave). Os números representam a **casa** (`0` = corda solta). Números empilhados verticalmente são tocados juntos (**acordes**); em sequência horizontal, uma nota por vez (**melodia/riff**).',
      },
      {
        heading: '2. Articulações: Onde Mora a Alma da Guitarra',
        body: 'Sem articulação, duas guitarras tocando as mesmas notas parecem um teclado robótico. Os símbolos `h` (**hammer-on**), `p` (**pull-off**), `/` e `\\` (**slides**), `b` (**bends**), `~` (**vibrato**), `PM` (**palm mute**) e `x` (**ghost notes**) dizem *como* sua mão dá vida à nota.',
      },
      {
        heading: '3. O Ponto Cego da TAB Tradicional: Ritmo & Subdivisão',
        body: 'Uma TAB pura em texto não mostra duração das notas com precisão — por isso no **ArtGuitar** sempre combinamos TAB com **figuras rítmicas (AlphaTab)** e **subdivisão falada**: Semínima (`1 2 3 4`), Colcheia (`1 e 2 e`), Tercina (`1-ti-ta`) e Semicolcheia (`1-e-i-a`).',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Domínio absoluto de `PM` (Palm Mute alternado com notas soltas), `h/p` em alta velocidade e `x` para peso percussivo em riffs sincopados.' },
      { style: 'Blues', text: '`b` (bends afinados de ½ e 1 tom), `r` (release controlado) e `~` (vibrato vocal) definem 80% da identidade do fraseado.' },
      { style: 'Jazz', text: 'Slides curtos (`/`) de aproximação cromática, ligados suaves (`h/p`) e leitura de tercinas de swing (`1 - ta | 2 - ta`).' },
      { style: 'Country', text: 'Bends duplos estilo *pedal steel* (`b` segurando outra nota parada), *ghost notes* (`x`) e slides rápidos de double-stops.' },
    ],
    commonMistakes: [
      { mistake: 'Confundir a linha superior da TAB com a 6ª corda grossa', fix: 'Lembre sempre: **agudo em cima (`e`), grave embaixo (`E`)** — igual à partitura musical.' },
      { mistake: 'Fazer bend empurrando a corda apenas com 1 dedo isolado', fix: 'Use os dedos atrás do dedo do bend como reforço (ex.: dedo 3 faz o bend, dedos 1 e 2 empurram juntos na mesma corda!).' },
      { mistake: 'Apoiar a palma longe demais da ponte no Palm Mute (matando a nota)', fix: 'Recue a lateral da palma bem para cima dos **saddles da ponte** até ouvir grave encorpado com pitch claro.' },
    ],
    quiz: [
      {
        question: 'Na Tablatura padrão, qual corda é representada pela linha de CIMA (`e|---`)?',
        options: ['6ª corda (Mi grave)', '1ª corda (Mi aguda — mais fina)', '3ª corda (Sol)', 'Depende se o guitarrista é canhoto'],
        correctIndex: 1,
        explanation: 'A linha superior é sempre a 1ª corda (e aguda), espelhando o registro agudo no topo da partitura.',
      },
      {
        question: 'O que significa a notação `7p5` na Tablatura?',
        options: [
          'Tocar a casa 7 e puxar (pull-off) para soar a casa 5 sem palhetar novamente',
          'Fazer um bend da casa 5 até a casa 7',
          'Tocar Palm Mute na casa 7 cinco vezes',
          'Slide da casa 7 até a 5 com pausa',
        ],
        correctIndex: 0,
        explanation: '`p` indica Pull-off: uma transição ligada descendente sem novo ataque de palheta.',
      },
      {
        question: 'Quantas notas cabem dentro de 1 tempo (semínima) quando tocamos em Semicolcheias (`1/16`)?',
        options: ['2 notas', '3 notas', '4 notas (1-e-i-a)', '8 notas'],
        correctIndex: 2,
        explanation: 'Cada semínima se divide em 2 colcheias, 3 tercinas ou 4 semicolcheias.',
      },
    ],
  },

  b1_6: {
    sections: [
      {
        heading: '1. O Alfabeto Musical Completo (12 Notas) & os 2 Semitons Naturais',
        body: 'Toda a música ocidental usa apenas **12 notas** que se repetem em oitavas (a casa `12` repete exatamente as cordas soltas uma oitava acima). Regra de ouro para memorizar o braço inteiro em dias: entre quase todas as notas naturais há 1 tom (`2 casas`), **EXCETO entre `E–F` e `B–C`**, que ficam coladas a apenas **1 semitom (`1 casa`)**!',
      },
      {
        heading: '2. Geometria de Oitavas: Multiplique seu Mapa por 6×',
        body: 'Em vez de decorar 144 casas isoladamente, domine as **6ª e 5ª cordas** primeiro e projete qualquer nota para o resto do braço usando **formas de oitava**: da `6ª → 4ª` e `5ª → 3ª` corda, avance **`+2 casas`**; ao cruzar a corda `B` (`4ª → 2ª` e `3ª → 1ª`), avance **`+3 casas`** pela compensação da 3ª Maior!',
      },
      {
        heading: '3. Visão Horizontal (Mick Goodrick) vs. Visão Vertical (Shapes)',
        body: 'Shapes verticais são ótimos para velocidade, mas prendem você em caixas se você não souber *quais notas* está tocando. Praticar o **mapa de 1 nota nas 6 cordas** (nosso modo *Achar Nota* em Prática!) destrava instantaneamente Tríades, CAGED e improvisação consciente sobre mudanças de acorde.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Power chords e riffs em oitavas dependem de localizar instantaneamente tônicas nas cordas `6`, `5` e `4` em qualquer tom.' },
      { style: 'Blues', text: 'Saber onde está a tônica em cada corda permite saltar entre a região grave (casas 5–8) e o registro agudo de clímax (casas 12–17) sem se perder.' },
      { style: 'Jazz', text: 'Leitura de cifras e voicings Drop 2 exige localizar a fundamental na 6ª, 5ª e 4ª cordas em menos de 1 segundo.' },
      { style: 'Country', text: 'Localizar tônicas e terças nas cordas `3`, `2` e `1` é a chave para conectar double-stops de 6ªs sobre progressões `I–IV–V`.' },
    ],
    commonMistakes: [
      { mistake: 'Colocar um sustenido imaginário entre E–F (`E#`) ou B–C (`B#`) ao contar casas', fix: 'Lembre da regra mnemônica **"Mi-Fá / Si-Dó colados"** — sempre 1 casa de distância!' },
      { mistake: 'Esquecer de somar +1 casa extra ao cruzar da corda G para a corda B', fix: 'Use o laboratório acima alternando `6ª→4ª (+2)` e `4ª→2ª (+3)` até a mão automatizar a compensação.' },
      { mistake: 'Decorar apenas as casas 0–5 e ignorar da casa 7 à 12', fix: 'Treine no modo *Achar Nota nos 12 Tons* em Prática, forçando o cérebro a mapear da 6ª até a 1ª corda sem colar.' },
    ],
    quiz: [
      {
        question: 'Quais são os únicos dois pares de notas naturais separados por apenas 1 casa (1 semitom)?',
        options: ['C–D e G–A', 'E–F e B–C', 'D–E e A–B', 'F–G e C–D'],
        correctIndex: 1,
        explanation: 'E–F e B–C são os dois semitons naturais da escala cromática — não existe tecla preta/casa intermediária entre eles.',
      },
      {
        question: 'Se a nota Ré (D) está na 4ª corda casa 12, onde está a sua oitava na 2ª corda (B)?',
        options: ['Casa 14 (+2 casas)', 'Casa 15 (+3 casas, compensação da corda B)', 'Casa 12', 'Casa 10'],
        correctIndex: 1,
        explanation: 'Ao cruzar da 4ª para a 2ª corda (passando pela afinação de 3ª Maior G→B), a forma de oitava avança +3 casas.',
      },
      {
        question: 'Qual nota está localizada na 6ª corda, casa 8?',
        options: ['Si (B)', 'Dó (C)', 'Ré (D)', 'Sol (G)'],
        correctIndex: 1,
        explanation: '6ª corda: 0=E, 1=F, 3=G, 5=A, 7=B, e como B–C é semitom natural, casa 8 = Dó (C)!',
      },
    ],
  },
};
