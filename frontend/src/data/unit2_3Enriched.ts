// ============================================================================
// ARTGUITAR 2.4 — Gold-Standard Deep Conservatory Content for:
//   - Unit 2 (b2_1 .. b2_5): Fundamentos do Toque na Guitarra
//   - Unit 3 (b3_1 .. b3_5): Aprendendo os Acordes Essenciais
// Same gold-standard structure as Unit 1:
//   - Deep multi-section treatise (renders **bold** and `code` cleanly — zero raw **)
//   - Real application across Rock & Metal, Blues, Jazz, and Country
//   - Common Beginner & Intermediate Mistakes + Exact Biomechanical Fixes
//   - Interactive 3–4 Question Mini-Quiz per lesson
// ============================================================================

import type { EnrichedLessonContent } from './unit1Enriched';

export const UNIT2_3_ENRICHED: Record<string, EnrichedLessonContent> = {
  // ==========================================================================
  // UNIT 2 — FUNDAMENTOS DO TOQUE NA GUITARRA (b2_1 .. b2_5)
  // ==========================================================================
  b2_1: {
    sections: [
      {
        heading: '1. Arquitetura da Mão Esquerda: 1 Dedo por Casa (Posição 4 Casas)',
        body: 'A fundação da técnica moderna de conservatório (William Leavitt / Berklee) é o **sistema de posição fixa**: o dedo `1` (indicador) governa a casa-âncora da posição, o dedo `2` (médio) a casa seguinte, o dedo `3` (anelar) a terceira e o dedo `4` (mindinho) a quarta. Na **Posição V** (`casas 5–8`), sua mão cobre 4 semitons consecutivos em cada corda sem deslocar o braço.',
      },
      {
        heading: '2. Pressão Mínima & Ponto Doce do Traste',
        body: 'Você **não** precisa esmagar a corda contra a madeira da escala. Faça o teste do "som morto → som limpo": encoste o dedo `1` bem atrás do traste metálico (a ~1–2 mm dele), palhete com som abafado e aumente a pressão milímetro a milímetro até a nota soar cristalina. Essa é a **força exata** — qualquer força acima disso só gera fadiga, desafinação (*sharp*) e trava sua velocidade.',
      },
      {
        heading: '3. Economia de Movimento & Dedos "Flutuando" a 5 mm',
        body: 'O maior inimigo da fluência não é falta de força, mas o **"dedo voador"** (especialmente o mindinho `4` disparando 4 cm para longe da escala quando não está tocando). Mantenha todos os dedos curvados em arco natural, pairando a menos de **1 cm** das cordas, prontos para cair na vertical com a ponta do dedo (*fingertip*).',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'A base para padrões cromáticos, escalas **3-NPS** e riffs rápidos em `casas 5–8` sem desperdiçar energia no mindinho (John Petrucci, Paul Gilbert).' },
      { style: 'Blues', text: 'Mesmo usando a pegada com polegar por cima nos bends, o alinhamento 1 dedo/casa na Pentatônica garante *hammer-ons* e *pull-offs* limpos com o dedo `4`.' },
      { style: 'Jazz', text: 'Essencial no método **Leavitt/Berklee**: ler partitura e tocar linhas de *bebop* em posição fixa sem ficar olhando para o braço.' },
      { style: 'Country', text: 'Permite encaixar cromatismos rápidos de passagem (ex.: `b3 → 3`) e *double-stops* limpos sem perder o pulso de *train beat*.' },
    ],
    commonMistakes: [
      { mistake: 'Mindinho (dedo 4) fugindo para trás do braço ou colando na palma', fix: 'Treine a 60 BPM olhando no espelho/braço com a regra: **nenhum dedo sobe mais que 1 cm** após soltar a nota.' },
      { mistake: 'Apertar o polegar com força contra o dorso do braço (efeito pinça)', fix: 'Use o peso natural do braço esquerdo puxando levemente para trás; o polegar apenas estabiliza, nunca esmaga.' },
      { mistake: 'Colapsar a última falange dos dedos (dedo "chapado" na escala)', fix: 'Mantenha a ponta do dedo perpendicular às cordas para não abafar acidentalmente a corda vizinha.' },
    ],
    quiz: [
      {
        question: 'Na Posição V (sistema 1 dedo por casa), qual dedo é responsável pela casa 8?',
        options: ['Dedo 1 (indicador)', 'Dedo 2 (médio)', 'Dedo 3 (anelar)', 'Dedo 4 (mindinho)'],
        correctIndex: 3,
        explanation: 'Na Posição V: dedo 1 = casa 5, dedo 2 = casa 6, dedo 3 = casa 7 e dedo 4 (mindinho) = casa 8.',
      },
      {
        question: 'Onde exatamente a ponta do dedo deve pressionar a corda para obter som limpo com metade da força?',
        options: ['Bem no centro exato da casa', 'Logo atrás do traste metálico (1–2 mm antes)', 'Exatamente em cima do fio do traste', 'O mais perto possível do traste anterior'],
        correctIndex: 1,
        explanation: 'Logo atrás do traste metálico maximiza a alavanca mecânica, elimina trastejamento e exige força mínima.',
      },
      {
        question: 'O que acontece quando você aplica força excessiva na mão esquerda ao digitar?',
        options: ['O timbre ganha mais sustain infinito', 'A nota desafina para cima (sharp), gera fadiga e trava a velocidade', 'As cordas ficam automaticamente mais macias', 'Elimina a necessidade de palhetada alternada'],
        correctIndex: 1,
        explanation: 'Pressão excessiva estica a corda (deixando a nota aguda/desafinada) e tensiona os tendões do antebraço.',
      },
    ],
  },

  b2_2: {
    sections: [
      {
        heading: '1. Por que o Exercício Aranha (Spider) Funciona de Verdade',
        body: 'O **Aranha** não existe para virar música — ele é a **academia neurológica de independência dos tendões**. Os dedos `3` (anelar) e `4` (mindinho) compartilham conexões tendinosas na mão humana; quando você força o cérebro a executar permutações controladas em baixa velocidade, cria novas vias motoras que destravam qualquer solo ou acorde complexo.',
      },
      {
        heading: '2. As 24 Permutações & a Regra dos Dedos Ancorados',
        body: 'Existem `4! = 24` ordens possíveis com os 4 dedos (`1-2-3-4`, `1-3-2-4`, `1-4-2-3`, `4-3-2-1`, `4-2-3-1`, etc.). O nível conservatório aplica a **Regra da Âncora**: ao subir `1-2-3-4` na mesma corda, **mantenha os dedos anteriores apoiados** até precisar movê-los para a próxima corda — movendo **apenas um dedo por vez** no cruzamento de cordas!',
      },
      {
        heading: '3. Como Estudar sem Virar Robô (5 Minutos por Dia)',
        body: 'Nunca passe 40 minutos fazendo Aranha sem musicalidade. Escolha **apenas 2 permutações por dia** (uma ascendente como `1-3-2-4` e uma descendente como `4-2-3-1`), faça 3–5 minutos com metrônomo focado em **zero ruído, zero tensão e sincronismo perfeito entre palheta e dedo**, e siga direto para escalas e repertório.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Prepara a abertura e independência do anelar/mindinho para *shred* em 3-NPS, padrões simétricos e riffs técnicos (Dream Theater, Megadeth, Avenged Sevenfold).' },
      { style: 'Blues', text: 'Fortalece o dedo `4` para executar frases cromáticas rápidas e *trills* limpos sem depender só dos dedos `1` e `3`.' },
      { style: 'Jazz', text: 'Essencial para *voice-leading* de acordes onde um dedo se move 1 casa enquanto outros 3 ficam presos segurando o resto do acorde.' },
      { style: 'Country', text: 'Desenvolve a agilidade de transição entre cordas exigida em *banjo rolls* e frases rápidas de Telecaster.' },
    ],
    commonMistakes: [
      { mistake: 'Subir o BPM antes de controlar o ruído e o salto dos dedos', fix: 'Trave em **60–75 BPM** em semicolcheias ou colcheias até cada nota soar com volume idêntico e zero corda solta vazando.' },
      { mistake: 'Levantar todos os 4 dedos de uma vez ao mudar de corda', fix: 'Na versão Aranha verdadeira, mova o dedo `1` para a próxima corda enquanto `2-3-4` ainda permanecem leves na corda anterior.' },
      { mistake: 'Treinar apenas o padrão fácil 1-2-3-4 todos os dias', fix: 'Alterne diariamente para permutações que desafiam `3` e `4` (como `1-4-3-2`, `2-4-1-3` e `3-4-2-1`).' },
    ],
    quiz: [
      {
        question: 'Qual par de dedos naturalmente compartilha maior acoplamento tendinoso e mais se beneficia das permutações do Aranha?',
        options: ['Dedo 1 e Dedo 2', 'Dedo 3 (anelar) e Dedo 4 (mindinho)', 'Polegar e Dedo 1', 'Dedo 2 e Polegar'],
        correctIndex: 1,
        explanation: 'Anelar (3) e mindinho (4) compartilham conexões tendinosas (juncturae tendinum), exigindo treino consciente de independência.',
      },
      {
        question: 'Qual é o segredo da versão avançada (Conservatório) do Exercício Aranha ao trocar de corda?',
        options: ['Levantar a mão inteira 10 cm entre cada corda', 'Tocar sempre acima de 160 BPM', 'Mover apenas 1 dedo por vez mantendo os outros ancorados sem tensão', 'Usar apenas palhetada para baixo'],
        correctIndex: 2,
        explanation: 'Manter os dedos ancorados e deslocar um dedo por vez desenvolve controle motor fino e independência real para acordes e legato.',
      },
      {
        question: 'Qual é o tempo diário recomendado para o Exercício Aranha dentro de uma rotina inteligente?',
        options: ['3 a 5 minutos focados em 1–2 permutações com limpeza total', '60 minutos exclusivos sem tocar músicas', 'Apenas uma vez por mês', 'Só quando sentir dor na mão'],
        correctIndex: 0,
        explanation: 'O Aranha é aquecimento neurológico curto e preciso; o grosso do treino deve ir para escalas musicais, acordes e repertório.',
      },
    ],
  },

  b2_3: {
    sections: [
      {
        heading: '1. Downpicking (↓ ↓ ↓ ↓) vs. Palhetada Alternada (↓ ↑ ↓ ↑)',
        body: 'Todo guitarrista completo domina ambos os motores. O **Downpicking puro (`↓ ↓ ↓ ↓`)** entrega ataque agressivo, idêntico e percussivo — a assinatura sonora do Thrash Metal (James Hetfield) e Punk Rock. Já a **Palhetada Alternada (`↓ ↑ ↓ ↑`)** dobra imediatamente sua eficiência física, permitindo tocar colcheias e semicolcheias rápidas com metade do esforço.',
      },
      {
        heading: '2. Origem do Movimento: Punho & Rotação de Antebraço (Não o Cotovelo)',
        body: 'Evite balançar o braço inteiro a partir do cotovelo em notas isoladas. O motor mais preciso nasce de uma combinação relaxada de **desvio do punho** (como dar tchau de lado) e **rotação leve do antebraço** (como girar uma chave na fechadura), mantendo a amplitude da palheta minúscula — apenas o suficiente para atravessar a corda (~4–6 mm).',
      },
      {
        heading: '3. Sincronismo Mão Direita + Mão Esquerda (O "Clique Único")',
        body: 'A sensação de "som sujo" em iniciantes quase sempre vem de **dessincronia**: o dedo esquerdo chega 30 ms depois da palheta, ou sai 30 ms antes. A regra de ouro é: **o dedo esquerdo pisa 1 milissegundo ANTES da palheta atacar**, produzindo um estalo único e cristalino em cada nota.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: '**Downpicking** com Palm Mute para riffs demolidores (*Master of Puppets*, *Creeping Death*); **Alternada** estrita para tremolos, galopes e solos rápidos.' },
      { style: 'Blues', text: 'Ataques dinâmicos alternando palhetada forte para baixo nos tempos acentuados e palhetada leve para cima em notas de passagem.' },
      { style: 'Jazz', text: 'Palhetada alternada suave com leve acento no contratempo (*upbeat*) para criar o balanço *swing* das colcheias de bebop.' },
      { style: 'Country', text: 'Palhetada alternada ultra-precisa combinada com *hybrid picking* (dedos médio e anelar puxando cordas agudas) para frases estaladas.' },
    ],
    commonMistakes: [
      { mistake: 'Som da palhetada para cima (↑) muito mais fraco ou diferente da para baixo (↓)', fix: 'Pratique em uma única corda gravando ou ouvindo com atenção até `↓` e `↑` terem exatamente o mesmo timbre e volume.' },
      { mistake: 'Afundar a palheta fundo demais entre as cordas (enroscando)', fix: 'Use apenas os **2–3 mm da pontinha** da palheta com inclinação leve (~20° de *edge picking*).' },
      { mistake: 'Perder a alternância ao trocar de corda sem perceber', fix: 'Em exercícios de alternada estrita, marque mentalmente: tempo forte = `↓`, contratempo (`e`) = `↑`, sem quebrar o pêndulo.' },
    ],
    quiz: [
      {
        question: 'Por que o Downpicking (↓ ↓ ↓ ↓) ainda é indispensável mesmo depois de dominar a Palhetada Alternada?',
        options: ['Porque é sempre mais rápido que alternada', 'Porque produz ataque agressivo, uniforme e peso percussivo único em riffs de Rock/Metal', 'Porque economiza palhetas', 'Porque funciona apenas em violão'],
        correctIndex: 1,
        explanation: 'Cada golpe para baixo ataca a corda com a mesma gravidade e ângulo, gerando a "parede sonora" clássica do Rock e Thrash Metal.',
      },
      {
        question: 'Em qual instante exato o dedo da mão esquerda deve pressionar a casa em relação ao ataque da palheta?',
        options: ['Depois que a palheta já tocou a corda', 'Uma fração de milissegundo ANTES da palheta atingir a corda', 'Apenas no tempo 1 de cada compasso', 'A ordem não faz diferença'],
        correctIndex: 1,
        explanation: 'Chegar uma fração antes da palheta garante nota definida, sem "cliques mortos" nem notas fantasma indesejadas.',
      },
      {
        question: 'Qual articulação deve comandar a palhetada alternada precisa na maior parte do tempo?',
        options: ['O ombro inteiro', 'Punho relaxado e leve rotação do antebraço com movimento curto', 'Apenas os dedos abrindo e fechando sem mover o punho', 'O cotovelo travado balançando o braço todo'],
        correctIndex: 1,
        explanation: 'Punho solto + rotação suave de antebraço oferecem máxima precisão, resistência e controle dinâmico.',
      },
    ],
  },

  b2_4: {
    sections: [
      {
        heading: '1. O Metrônomo como Parceiro de Banda (Nunca como Inimigo)',
        body: 'Tocar fora do tempo destrói até o solo tecnicamente mais difícil; tocar **dentro do bolso (*in the pocket*)** faz até um riff de 2 notas soar profissional. O metrônomo não serve para te "julgar" — ele representa o baterista da sua banda. Seu objetivo é **enterrar o clique** (quando você toca exatamente no milissegundo do clique, parece que o clique some dentro da sua guitarra!).',
      },
      {
        heading: '2. A Pirâmide Rítmica: 1, 2, 3 e 4 Notas por Tempo',
        body: 'Com o metrônomo fixo em `70 BPM`, você pode multiplicar sua velocidade percebida sem mexer no andamento apenas trocando a **subdivisão**:\n• **Semínimas (`1/4`):** 1 nota por clique (`1 · 2 · 3 · 4`).\n• **Colcheias (`1/8`):** 2 notas por clique (`1 e 2 e 3 e 4 e`).\n• **Tercinas (`1/8T`):** 3 notas por clique (`1-ti-ta 2-ti-ta`).\n• **Semicolcheias (`1/16`):** 4 notas por clique (`1-e-i-a 2-e-i-a`).',
      },
      {
        heading: '3. O Segredo de Ouro: Acentuar a 1ª Nota de Cada Grupo',
        body: 'Quando você toca tercinas (`3` por tempo) ou semicolcheias (`4` por tempo), dê um pequeno **acento dinâmico** na primeira nota de cada pulso (`>1-ti-ta >2-ti-ta` / `>1-e-i-a >2-e-i-a`). Isso ancora seu relógio interno no metrônomo e evita o clássico erro de "correr" (acelerar) nas notas rápidas.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Trocar instantaneamente entre colcheias, galopes (`1 - i-a`) e semicolcheias em 120–160 BPM mantendo o riff colado no bumbo (Iron Maiden, Metallica, Lamb of God).' },
      { style: 'Blues', text: 'O **Shuffle** nasce diretamente da **Tercina** (`1-ti-ta`), tocando a 1ª e a 3ª nota da tercina e omitindo a do meio (`1 - ta, 2 - ta`).' },
      { style: 'Jazz', text: 'Treinar o metrônomo clicando apenas nos tempos **2 e 4** (simulando o chimbal do baterista) desenvolve o verdadeiro *swing* interno.' },
      { style: 'Country', text: 'Precisão cirúrgica em semicolcheias limpas e acentos deslocados no *boom-chick* para dar propulsão dançante.' },
    ],
    commonMistakes: [
      { mistake: 'Começar rápido demais sem conseguir contar as subdivisões em voz alta', fix: 'Se você não consegue **falar** `1-e-i-a` no pulso antes de tocar, sua mão vai chutá-lo. Fale primeiro, toque depois.' },
      { mistake: 'Tratar a tercina como "duas rápidas + uma longa" (ou vice-versa)', fix: 'As 3 notas da tercina devem ter espaçamento matemático idêntico (`33,3%` do tempo cada). Use o laboratório abaixo para internalizar o som.' },
      { mistake: 'Estudar sempre sem metrônomo e só ligar na hora de gravar', fix: 'Ligue o metrônomo pelo menos em 50% do seu treino diário — inclusive em trocas de acordes!' },
    ],
    quiz: [
      {
        question: 'Com o metrônomo fixo em 80 BPM, quantas notas você toca em 1 único clique usando Semicolcheias (1/16)?',
        options: ['1 nota', '2 notas', '3 notas', '4 notas'],
        correctIndex: 3,
        explanation: 'Semicolcheias (1/16) dividem cada tempo (semínima) em exatamente 4 partes iguais: 1-e-i-a.',
      },
      {
        question: 'Qual subdivisão é a base rítmica direta do groove de Blues Shuffle?',
        options: ['Semínima (1 por tempo)', 'Tercina (3 por tempo, tocando 1ª e 3ª)', 'Semicolcheia reta', 'Mínima (1 a cada 2 tempos)'],
        correctIndex: 1,
        explanation: 'O Blues Shuffle deriva da tercina (1-ti-ta), sustentando a 1ª+2ª subdivisão e atacando a 3ª ("1 - ta, 2 - ta").',
      },
      {
        question: 'No Jazz, qual é o exercício clássico de metrônomo para desenvolver o groove interno de banda?',
        options: ['Desligar o metrônomo completamente', 'Ouvir o clique representando os tempos 2 e 4 (como o chimbal)', 'Tocar sempre em 220 BPM', 'Tocar apenas semínimas sem acento'],
        correctIndex: 1,
        explanation: 'Sentir os cliques como tempos 2 e 4 (backbeat/chimbal) força o guitarrista a gerar internamente os tempos 1 e 3 com swing.',
      },
    ],
  },

  b2_5: {
    sections: [
      {
        heading: '1. O Segredo Invisível dos Profissionais: Silenciar 5 Cordas Enquanto 1 Soa',
        body: 'Na guitarra elétrica — especialmente com overdrive ou distorção de Rock/Metal — **cada corda solta que vibra por simpatia vira lama sonora**. Tocar limpo significa gerenciar **todas as 6 cordas o tempo todo** dividindo o trabalho entre as duas mãos: a **mão direita** silencia as cordas mais **graves** que a nota tocada, e a **mão esquerda** (carne do dedo indicador) silencia as cordas mais **agudas**!',
      },
      {
        heading: '2. Palm Mute (PM): O Motor Percussivo do Rock & Metal',
        body: 'O **Palm Mute** consiste em repousar a borda lateral externa da palma direita (região hipotenar) **exatamente sobre os saddles da ponte**, onde a corda sai da ponte para o braço. Se avançar 2 cm demais em direção aos captadores, a nota "morre" sem pitch; se recuar demais atrás dos saddles, a corda soa aberta. Encontre o **ponto doce** onde há peso grave (*chug*) + altura definida da nota.',
      },
      {
        heading: '3. Contraste Dinâmico: Aberto vs. Abafado (PM)',
        body: 'A mágica dos grandes riffs (Metallica, AC/DC, Avenged Sevenfold, John Mayer) está em **alternar no mesmo compasso** notas com `PM` pesado e acordes/acentos totalmente abertos — levantando a palma apenas 5 mm nos acentos para criar contraste de estúdio.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Indispensável! Sem abafamento de 2 mãos, distorção high-gain vira barulho. O `PM` cirúrgico cria o *chug* pesado das cordas 6 e 5.' },
      { style: 'Blues', text: 'Permite dar *rakes* agressivos (raspar 2–3 cordas abafadas antes da nota principal — assinatura de Stevie Ray Vaughan e David Gilmour).' },
      { style: 'Jazz', text: 'Abafamento de mão esquerda controla a duração exata (*staccato* vs. *legato*) dos acordes de acompanhamento sem sobras dissonantes.' },
      { style: 'Country', text: 'Palm Mute leve na linha do baixo (*boom-chick* estilo Chet Atkins / Travis Picking) separa o acompanhamento grave da melodia cristalina nas agudas.' },
    ],
    commonMistakes: [
      { mistake: 'Apoiar a palma longe demais da ponte (em cima do captador da ponte)', fix: 'Recue a borda da mão até sentir o metal dos **saddles** da ponte encostando de leve na lateral da palma.' },
      { mistake: 'Deixar a corda E grave (6ª) vibrando solta durante solos nas cordas agudas', fix: 'Desça a palma da mão direita para repousar suavemente sobre as cordas graves não utilizadas.' },
      { mistake: 'Deixar a corda B/e vazar ao fazer bends na corda G', fix: 'Use a ponta do dedo `1` (ou o dedo que empurra o bend) para tocar levemente na corda acima e abafá-la ao retornar o bend.' },
    ],
    quiz: [
      {
        question: 'Na regra profissional de abafamento das 2 mãos durante um solo na 3ª corda (G), quem silencia cada região?',
        options: [
          'Nenhuma mão — o amplificador limpa sozinho',
          'Mão direita silencia as cordas mais graves (6ª, 5ª, 4ª) e o indicador esquerdo abafa as mais agudas (2ª, 1ª)',
          'Apenas o polegar direito silencia tudo',
          'Você abaixa o knob de Volume entre cada nota',
        ],
        correctIndex: 1,
        explanation: 'A divisão de trabalho (palma direita nas graves + carne do dedo 1 esquerdo nas agudas) garante limpeza absoluta mesmo com alto ganho.',
      },
      {
        question: 'Onde a lateral da palma direita deve encostar para um Palm Mute (PM) encorpado e com nota definida?',
        options: ['No meio do braço (casa 12)', 'Sobre o captador do braço', 'Exatamente sobre os saddles da ponte (ponto de saída das cordas)', 'Apenas no escudo de plástico sem tocar nas cordas'],
        correctIndex: 2,
        explanation: 'Encostar logo sobre os saddles abafa os harmônicos excessivos preservando a fundamental grave e o punch percussivo.',
      },
      {
        question: 'O que acontece se você avançar a palma 3 cm para frente (em direção ao captador do meio) durante um Palm Mute?',
        options: ['A nota fica ainda mais definida e afinada', 'A corda perde a altura definida (pitch) e vira um ruído morto/abafado demais', 'A guitarra ganha mais volume', 'Ocorre um harmônico artificial automático'],
        correctIndex: 1,
        explanation: 'Quanto mais longe da ponte você abafa, mais energia da vibração é morta, eliminando o pitch musical da nota.',
      },
    ],
  },

  // ==========================================================================
  // UNIT 3 — APRENDENDO OS ACORDES ESSENCIAIS (b3_1 .. b3_5)
  // ==========================================================================
  b3_1: {
    sections: [
      {
        heading: '1. Os 5 Formatos Maiores Abertos: A Semente do Sistema CAGED',
        body: 'Os 5 acordes abertos maiores — **`C`, `A`, `G`, `E` e `D`** — não são apenas "acordes de fogueira". Eles são literalmente as **5 geometrias-mãe de todo o braço da guitarra (o Sistema CAGED)**! Cada um deles combina apenas **3 notas (Tríade Maior: `1 – 3 – 5`)** distribuídas em oitavas e inversões confortáveis usando cordas soltas.',
      },
      {
        heading: '2. Regra do Baixo Correto (Quais Cordas Tocar em Cada Acorde)',
        body: 'Um erro que denuncia iniciantes imediatamente é rasgar todas as 6 cordas em qualquer acorde. Respeite o **baixo fundamental (tônica)**:\n• **`E` e `G`:** tocam todas as **6 cordas** (baixo na 6ª corda).\n• **`C` e `A`:** tocam **5 cordas** (abafe a 6ª corda `E` com o polegar ou ponta do dedo!).\n• **`D`:** toca apenas as **4 cordas agudas** (baixo na 4ª corda `D` solta — evite a 6ª e a 5ª).',
      },
      {
        heading: '3. O Teste Arpejado (Corda por Corda)',
        body: 'Antes de sair batendo o acorde, toque **uma corda de cada vez lentamente** do grave para o agudo. Se alguma nota sair muda (*thud*) ou trastejando, ajuste o arco dos dedos (ponta vertical!) e aproxime os dedos dos trastes metálicos. Só passe para o próximo acorde quando todas as cordas soarem como um piano.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'A base de clássicos gigantes (AC/DC *Highway to Hell* usa `A–D–G`; Guns N\' Roses, Led Zeppelin e intros limpas de baladas de Metal).' },
      { style: 'Blues', text: 'Os shapes de `E`, `A` e `D` abertos são o ponto de partida para *turnarounds*, *boogie* riffs e bases acústicas de Delta Blues.' },
      { style: 'Jazz', text: 'Ao entender onde está a `3ª` e a `5ª` dentro de `C, A, G, E, D`, você transforma qualquer um deles em `Maj7` ou `6/9` movendo apenas 1 dedo.' },
      { style: 'Country', text: 'Os acordes `G`, `C` e `D` abertos com *hammer-ons* nas cordas soltas (`G-run`, estilo Chet Atkins/Merle Travis) são o coração do Country.' },
    ],
    commonMistakes: [
      { mistake: 'Tocar a 6ª corda solta (E) no acorde de D Maior', fix: 'Isso coloca uma 2ª/9ª no baixo e embola o acorde. Comece a palhetada na **4ª corda (D)** e abafe a 6ª com o polegar.' },
      { mistake: 'Dedo 1 no acorde de C encostando na 1ª corda (e) e abafando-a', fix: 'Arqueie a falange do dedo `1` na 2ª corda casa 1 para deixar a 1ª corda (`E` — a 3ª maior do acorde!) soar livre.' },
      { mistake: 'Montar o acorde colocando um dedo por vez muito devagar', fix: 'Pratique o "aterrissar em bloco": levante os dedos 1 cm mantendo o desenho no ar e pouse todos juntos.' },
    ],
    quiz: [
      {
        question: 'Quais 3 intervalos formam qualquer Tríade Maior (como C, A, G, E ou D)?',
        options: ['Tônica (1), 3ª Menor (b3) e 5ª Justa (5)', 'Tônica (1), 3ª Maior (3) e 5ª Justa (5)', 'Tônica (1), 4ª Justa (4) e 7ª Menor (b7)', 'Apenas Tônica (1) e 5ª Justa (5)'],
        correctIndex: 1,
        explanation: 'Toda tríade maior é construída pela fórmula 1 – 3 – 5 (por exemplo, C Maior = C – E – G).',
      },
      {
        question: 'No acorde de D Maior aberto, a partir de qual corda você deve iniciar a palhetada para manter o baixo na Tônica?',
        options: ['6ª corda (E grave)', '5ª corda (A)', '4ª corda (D solta)', '3ª corda (G)'],
        correctIndex: 2,
        explanation: 'A 4ª corda solta é exatamente a nota D (tônica). Tocar a 6ª corda (E) no baixo descaracteriza o acorde.',
      },
      {
        question: 'Por que os 5 acordes abertos C, A, G, E e D são tão importantes para o restante do seu estudo?',
        options: ['Porque são os únicos acordes que existem no Rock', 'Porque eles formam as 5 geometrias móveis do Sistema CAGED que mapeiam o braço inteiro', 'Porque não usam cordas soltas', 'Porque têm exatamente o mesmo baixo'],
        correctIndex: 1,
        explanation: 'Ao transformar a pestana (nut) no seu dedo 1, esses 5 desenhos se tornam móveis em todas as 12 tonalidades.',
      },
    ],
  },

  b3_2: {
    sections: [
      {
        heading: '1. A Diferença de 1 Semitom que Muda Toda a Emoção (Maior vs. Menor)',
        body: 'Compare `E → Em`, `A → Am` e `D → Dm`: a única diferença teórica e física é **abaixar a 3ª Maior em 1 casa (1 semitom)** para virar **3ª Menor (`b3`)**! No `E` você apenas levanta o dedo `1` (`G# → G`); no `A` você recua `C# → C`; no `D` você recua `F# → F`. Esse único semitom transforma brilho/alegria em melancolia/tensão.',
      },
      {
        heading: '2. Acordes Dominantes (`7`): O Motor Gravitacional da Harmonia',
        body: 'Um acorde com **7ª menor sobre tríade maior** (`E7`, `A7`, `G7`, `D7` — fórmula `1 – 3 – 5 – b7`) contém internamente um intervalo altamente tenso chamado **Trítono** (entre a `3` e a `b7`). Esse trítono cria uma "gravidade magnética" que **pede resolução** no acorde de tônica uma 5ª abaixo (ex.: `G7 → C`, `E7 → Am`, `A7 → D`).',
      },
      {
        heading: '3. Ouvindo a Cor de Cada Qualidade',
        body: 'No laboratório interativo abaixo, clique alternadamente entre `A`, `Am` e `A7` (ou `E`, `Em`, `E7`). Feche os olhos e sinta a mudança instantânea: **Maior** = aberto/estável, **Menor** = introspectivo/dramático, **Dominante 7** = tenso/Bluesy pedindo movimento.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Acordes menores (`Em`, `Am`, `Dm`) são o berço das baladas e introduções sombrias (*Nothing Else Matters*, *Stairway to Heaven*, *Fade to Black*).' },
      { style: 'Blues', text: 'No Blues de 12 compassos, **todos os 3 acordes** (`I7 – IV7 – V7`, ex.: `E7 – A7 – B7`) são Dominantes 7! O trítono dá o tempero "sujo" característico.' },
      { style: 'Jazz', text: 'A resolução `V7 → I` (`G7 → C` ou `E7 → Am`) é o coração de 90% dos standards de Jazz e do famoso `ii – V – I`.' },
      { style: 'Country', text: 'Dominantes (`A7`, `D7`, `E7`) preparam modulações alegres e *turnarounds* clássicos antes de voltar ao refrão.' },
    ],
    commonMistakes: [
      { mistake: 'Confundir a cifra "E7" com "Emaj7"', fix: '`E7` tem 7ª **menor** (`D`, som de Blues/tensão); `Emaj7` tem 7ª **maior** (`D#`, som sonhador de Jazz/MPB).' },
      { mistake: 'Achar que precisa decorar dezenas de desenhos isolados sem conexão', fix: 'Sempre derive `Am` de `A`, `Em` de `E` e `Dm` de `D` sabendo qual dedo está na **3ª do acorde**.' },
      { mistake: 'Esquecer de abafar a 6ª corda no Am e Dm', fix: 'Em `Am` comece na 5ª corda (`A`); em `Dm` comece na 4ª corda (`D`).' },
    ],
    quiz: [
      {
        question: 'Qual alteração exata transforma qualquer acorde Maior (1 – 3 – 5) em um acorde Menor (1 – b3 – 5)?',
        options: ['Subir a 5ª em 1 casa', 'Abaixar a 3ª em 1 semitom (1 casa)', 'Remover a Tônica', 'Adicionar a 7ª maior'],
        correctIndex: 1,
        explanation: 'Apenas abaixar a 3ª em 1 semitom (3 → b3) converte qualquer acorde maior em menor.',
      },
      {
        question: 'Qual intervalo interno dá ao acorde Dominante (ex.: G7, E7) sua forte tensão que pede resolução?',
        options: ['Oitava justa', 'Trítono (entre a 3ª maior e a 7ª menor)', '5ª justa', 'Uníssono'],
        correctIndex: 1,
        explanation: 'A distância de 3 tons (6 semitons) entre a 3ª maior e a b7 gera o trítono, responsável pela gravidade harmônica V7 → I.',
      },
      {
        question: 'Para qual acorde de tônica o acorde dominante G7 resolve com maior força natural?',
        options: ['F#m', 'C (Dó Maior)', 'Bb', 'E'],
        correctIndex: 1,
        explanation: 'G7 é o V7 (quinto grau dominante) de Dó Maior (C): a 3ª (B) sobe para C e a b7 (F) desce para E.',
      },
    ],
  },

  b3_3: {
    sections: [
      {
        heading: '1. O Segredo dos Dedos-Pivô (Anchor Fingers)',
        body: 'Guitarristas experientes **nunca** desmontam a mão inteira quando dois acordes compartilham a mesma nota! Um **dedo-pivô** permanece imóvel (ou desliza na mesma corda) enquanto os outros se reposicionam:\n• **`C ↔ Am`:** dedos `1` (2ª casa 1) e `2` (4ª casa 2) **não saem do lugar** — só o dedo `3` move!\n• **`G ↔ D` (ou `Em7 ↔ D`):** dedo `3` na 2ª corda casa 3 atua como âncora.\n• **`Am ↔ E`:** o formato inteiro dos dedos `1-2-3` apenas sobe 1 corda em bloco!',
      },
      {
        heading: '2. A Regra de Ouro do Tempo 4 (Nunca Pare a Mão Direita!)',
        body: 'O maior vício ao aprender acordes é **parar a batida da mão direita** esperando a mão esquerda montar o próximo acorde — isso quebra o groove da música inteira. A regra profissional: **a mão direita NUNCA para o pêndulo**! No último contratempo (`4 e`), você já solta o acorde atual (soando uma fração de cordas soltas de transição — truque usado em milhares de discos!) para aterrissar cravado no **Tempo 1** do novo acorde.',
      },
      {
        heading: '3. Método "Trocas em 1 Minuto" (JustinGuitar / Conservatório)',
        body: 'Escolha um par específico (ex.: `G ↔ C` ou `D ↔ A`), ligue um cronômetro de **60 segundos** e conte quantas trocas **limpas** consegue fazer. Meta de fluência real: **30+ trocas/min** para baladas e **60+ trocas/min** para Rock/Pop sem pensar.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Trocas instantâneas em bloco entre `G – D – C` (AC/DC, Oasis, Foo Fighters) mantendo o pêndulo de colcheias ininterrupto.' },
      { style: 'Blues', text: 'Transição suave de `E7 → A7 → B7` aproveitando dedos-guia que deslizam pela mesma corda.' },
      { style: 'Jazz', text: 'O conceito de dedo-pivô evolui diretamente para **Voice-Leading**: conectar acordes movendo as notas o mínimo possível (1–2 casas).' },
      { style: 'Country', text: 'A troca `G → C → D` em andamentos de 120–150 BPM só funciona mantendo o pêndulo da mão direita implacável.' },
    ],
    commonMistakes: [
      { mistake: 'Parar a mão direita esperando a mão esquerda se organizar', fix: 'Mantenha a mão direita balançando no metrônomo mesmo que a esquerda erre uma vez — o tempo da música é sagrado.' },
      { mistake: 'Levantar os dedos-pivô sem necessidade entre C e Am', fix: 'Cole mentalmente os dedos `1` e `2` no braço ao trocar `C ↔ Am`: apenas o dedo `3` se movimenta.' },
      { mistake: 'Treinar 8 acordes diferentes sem dominar nenhuma troca específica', fix: 'Isole **1 par difícil** por 2 minutos diários (ex.: `C ↔ G` ou `D ↔ Em`) até virar memória muscular.' },
    ],
    quiz: [
      {
        question: 'Na troca entre C Maior e Am (Lá Menor), quais dedos funcionam como dedos-pivô (não precisam sair do braço)?',
        options: ['Nenhum dedo', 'Dedos 1 e 2 (apenas o dedo 3 se move)', 'Apenas o mindinho', 'Dedos 3 e 4'],
        correctIndex: 1,
        explanation: 'Tanto C quanto Am mantêm o dedo 1 na 2ª corda casa 1 (C) e o dedo 2 na 4ª corda casa 2 (E). Só o dedo 3 troca de lugar!',
      },
      {
        question: 'Qual é a regra profissional mais importante para a mão direita durante uma troca difícil de acordes?',
        options: ['Parar totalmente até a mão esquerda terminar', 'Nunca parar o movimento contínuo do pêndulo — priorize o ritmo e o Tempo 1', 'Acelerar o dobro para compensar', 'Trocar para palhetada só para cima'],
        correctIndex: 1,
        explanation: 'Na música em conjunto, manter o pulso intacto é mais importante que a perfeição de uma batida isolada no tempo "4 e".',
      },
      {
        question: 'Qual relação existe entre os shapes de Am e E Maior abertos?',
        options: ['Não têm nenhuma relação visual', 'É exatamente o mesmo desenho dos dedos 1-2-3 deslocado 1 corda para cima/baixo', 'Usam apenas 1 dedo cada', 'São o mesmo acorde'],
        correctIndex: 1,
        explanation: 'Am e E compartilham a mesma geometria exata dos dedos 1-2-3 — basta mover o bloco inteiro 1 corda para cima ou para baixo!',
      },
    ],
  },

  b3_4: {
    sections: [
      {
        heading: '1. O que é um Power Chord (`5`) e por que ele Domina a Distorção',
        body: 'Um **Power Chord** (cifrado como `E5`, `A5`, `G5`, `C5`) contém apenas **Tônica (`1`) + 5ª Justa (`5`)** (e opcionalmente a **Oitava `8`**). Ele **não tem 3ª** (nem maior, nem menor)! Por que isso é genial no Rock e Metal? Porque a razão acústica da 5ª Justa (`3:2`) gera harmônicos limpos mesmo sob distorção extrema — enquanto uma 3ª distorcida cria intermodulação dissonante e "lama".',
      },
      {
        heading: '2. Um Único Shape Móvel para Todos os 12 Tons',
        body: 'O formato do Power Chord é idêntico na 6ª e na 5ª corda: **dedo `1` na Tônica** + **dedo `3` uma corda abaixo e 2 casas à frente (5ª)** + **dedo `4` logo abaixo do 3 (Oitava)**. Sabendo as notas da 6ª e 5ª corda, você toca instantaneamente qualquer riff de Rock/Metal nos 12 tons! Em afinação **Drop D** (`D–A–D–G–B–e`), o Power Chord na 6ª corda vira uma pestana reta de **1 único dedo**.',
      },
      {
        heading: '3. O Segredo do Peso: Abafamento das Cordas Agudas + Palm Mute',
        body: 'Ao tocar um Power Chord na 6ª ou 5ª corda, deixe a parte de baixo do **dedo `1`** repousar suavemente sobre as cordas mais agudas (`G, B, e`) para abafá-las. Assim você pode atacar com energia e agressividade sem nenhuma corda solta indesejada vazar na distorção.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'A coluna vertebral de 50 anos de Rock/Metal: Black Sabbath, Iron Maiden, Metallica, Nirvana, Green Day, Megadeth e Slipknot.' },
      { style: 'Blues', text: 'Power chords com alternância `5ª → 6ª` (o clássico *shuffle boogie* `casa 2 → casa 4` na corda abaixo) constroem a base de Rock-Blues.' },
      { style: 'Jazz', text: 'Raro como acorde principal, mas o intervalo de 5ª aberta (`quartal/quintal`) aparece em voicings modernos de Fusion e Jazz-Rock.' },
      { style: 'Country', text: 'Usado no Country-Rock moderno (Keith Urban, Brad Paisley) com drive médio e Palm Mute para dar peso ao refrão.' },
    ],
    commonMistakes: [
      { mistake: 'Deixar as cordas G, B e e soando soltas por acidente no meio do riff', fix: 'Deite levemente o dedo `1` sobre as cordas de baixo (sem pressionar no traste) como escudo anti-ruído.' },
      { mistake: 'Desmontar a forma do Power Chord ao deslizar de uma casa para outra', fix: 'Trave a distância de `+2 casas` entre os dedos `1` e `3` como um "carimbo rígido" que desliza inteiro pelo braço.' },
      { mistake: 'Usar Power Chord na 4ª corda sem lembrar da compensação da corda B', fix: 'Da 4ª para a 3ª corda ainda é `+2 casas`; mas se incluir a oitava na 2ª corda (B), ela avança `+3 casas`!' },
    ],
    quiz: [
      {
        question: 'Qual intervalo está AUSENTE no Power Chord (ex.: A5), tornando-o neutro (nem maior nem menor) e cristalino com distorção?',
        options: ['A Tônica (1)', 'A 3ª (maior ou menor)', 'A 5ª Justa (5)', 'A Oitava (8)'],
        correctIndex: 1,
        explanation: 'Sem a 3ª, o Power Chord funciona sobre acordes maiores ou menores e evita dissonância de intermodulação em high-gain.',
      },
      {
        question: 'Se o seu dedo 1 está na 6ª corda casa 5 (nota A), onde ficam a 5ª Justa e a Oitava do Power Chord A5?',
        options: ['5ª corda casa 6 e 4ª corda casa 6', '5ª corda casa 7 e 4ª corda casa 7', '5ª corda casa 5 e 4ª corda casa 5', '5ª corda casa 8 e 4ª corda casa 9'],
        correctIndex: 1,
        explanation: 'Na afinação padrão, o Power Chord na 6ª ou 5ª corda avança sempre +2 casas na corda abaixo (5ª casa 7 = E; 4ª casa 7 = A).',
      },
      {
        question: 'Como evitar que as cordas agudas (G, B, e) façam barulho ao tocar um Power Chord agressivo na 6ª corda?',
        options: ['Tirando as cordas agudas da guitarra', 'Deixando a parte inferior do dedo 1 encostar suavemente nas cordas agudas para abafá-las', 'Tocando só com o polegar', 'Zerando o Tone da guitarra'],
        correctIndex: 1,
        explanation: 'O dedo 1 funciona simultaneamente como nota tônica e como "mudo" (abafador) das cordas mais agudas.',
      },
    ],
  },

  b3_5: {
    sections: [
      {
        heading: '1. O Motor Invisível de Toda Batida: A Lei do Pêndulo Contínuo',
        body: 'O segredo de qualquer guitarrista com groove matador é simples: **sua mão direita é um metrônomo físico em pêndulo constante (`↓ ↑ ↓ ↑ ↓ ↑ ↓ ↑`)**! Em um compasso `4/4` de colcheias (`1 e 2 e 3 e 4 e`), **todos os tempos fortes (`1, 2, 3, 4`) são sempre para BAIXO (`↓`)** e **todos os contratempos (`e`) são sempre para CIMA (`↑`)**. O ritmo nasce de escolher em quais passagens a palheta **encosta** nas cordas e em quais ela passa **no ar (*ghost strum*)**!',
      },
      {
        heading: '2. Os 4 Padrões Essenciais que Tocam 80% das Músicas do Mundo',
        body: 'Domine estes 4 grooves no laboratório abaixo:\n• **1. Rock Drive (`↓ ↓ ↓ ↓` ou `↓ ↑ ↓ ↑`):** acento firme nos tempos `2` e `4` (caixa da bateria).\n• **2. Pop/Rock Universal (`↓  ↓ ↑  ↑ ↓ ↑`):** o padrão mais gravado da história — o segredo é o *ghost down* no tempo `3`!\n• **3. Balada 6/8 / Dedilhado Aberto (`↓  ↓ ↓ ↑`):** divisão grave (cordas 6–4) vs. agudo (cordas 3–1).\n• **4. Funk / Percussivo (`↓ x ↑ ↓ x ↑`):** insere batidas abafadas (*chuck/rake* `x`) nos tempos `2` e `4` simulando a caixa da bateria.',
      },
      {
        heading: '3. Dinâmica de 2 Andares: Graves vs. Agudos',
        body: 'Não ataque todas as 6 cordas com força máxima em todas as batidas. Para soar como gravação de estúdio, **toque principalmente as cordas graves** no tempo `1` (como o bumbo) e **abra nas cordas agudas** nos tempos `2` e `4` (como a caixa), soltando o punho como se estivesse sacudindo água dos dedos.',
      },
    ],
    styleApplications: [
      { style: 'Rock & Metal', text: 'Batidas secas com acentos nos tempos `2` e `4`, alternando acordes abertos rasgados e ataques abafados (AC/DC, Foo Fighters, Oasis).' },
      { style: 'Blues', text: 'Pêndulo em **tercinas (Shuffle)** com balanço elástico: batida para baixo mais longa e subida atrasada no `ta`.' },
      { style: 'Jazz', text: 'O famoso *Freddie Green Comping* (4 semínimas leves para baixo por compasso com leve acento no 2 e 4) ou sincopações estilo Bossa Nova.' },
      { style: 'Country', text: 'O clássico *Boom-Chick*: baixo alternado grave no `1` e `3` (`Boom`) e batida seca nas cordas agudas no `2` e `4` (`Chick`).' },
    ],
    commonMistakes: [
      { mistake: 'Parar a mão direita no ar quando há uma pausa ou ligadura (quebrando o pêndulo)', fix: 'No padrão `↓  ↓ ↑  ↑ ↓ ↑`, faça o movimento para baixo **no ar** no tempo `3` — ele garante que o `↑` seguinte caia no milissegundo exato!' },
      { mistake: 'Segurar a palheta rígida demais, fazendo a batida soar "dura" e travada', fix: 'Relaxe a pegada em ~20% durante batidas abertas e incline levemente a palheta para deslizar pelas cordas.' },
      { mistake: 'Usar a mesma intensidade (volume 10) em todas as 8 colcheias do compasso', fix: 'Crie contraste: toque `1` e `3` médios, **acentue `2` e `4`** e mantenha as subidas (`↑`) mais leves e cristalinas.' },
    ],
    quiz: [
      {
        question: 'Na Lei do Pêndulo em colcheias (1 e 2 e 3 e 4 e), em qual direção a mão direita se move nos tempos fortes (1, 2, 3, 4) e nos contratempos ("e")?',
        options: [
          'Aleatoriamente conforme o acorde',
          'Sempre para BAIXO (↓) nos números (1, 2, 3, 4) e sempre para CIMA (↑) nos contratempos ("e")',
          'Sempre para cima nos números e para baixo nos "e"',
          'Apenas para baixo em todas as subdivisões',
        ],
        correctIndex: 1,
        explanation: 'Manter números = ↓ e "e" = ↑ transforma sua mão direita em um relógio físico infalível.',
      },
      {
        question: 'No padrão universal de Pop/Rock (↓  ↓ ↑  ↑ ↓ ↑), o que sua mão direita faz exatamente no Tempo 3?',
        options: ['Fica congelada parada', 'Faz um movimento para baixo NO AR (ghost strum) sem tocar nas cordas', 'Toca duas vezes para cima', 'Muda o tom da música'],
        correctIndex: 1,
        explanation: 'O ghost strum (passagem no ar no tempo 3) mantém o pêndulo vivo para que a batida para cima no "3 e" entre cravada no groove.',
      },
      {
        question: 'Qual técnica de dinâmica faz uma batida de guitarra soar como uma banda completa (bumbo + caixa)?',
        options: [
          'Tocar todas as 6 cordas no volume máximo o tempo todo',
          'Focar nas cordas graves nos tempos 1/3 e acentuar as agudas (ou "chuck" percussivo) nos tempos 2/4',
          'Tocar apenas a 1ª corda',
          'Desligar o metrônomo',
        ],
        correctIndex: 1,
        explanation: 'Separar graves (1 e 3) e acentos agudos/percussivos (2 e 4) cria profundidade tridimensional no acompanhamento.',
      },
    ],
  },
};
