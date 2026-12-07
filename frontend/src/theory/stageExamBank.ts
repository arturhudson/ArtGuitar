// ============================================================================
// ARTGUITAR v4.0 — Official S01..S10 Stage Promotion Exam Question Bank
// Aligned 1-to-1 with backend `CONSERVATORY_STAGES` (5 surgical questions/stage)
// Supports Ear Training playback (Chords & Sequential Scales), Fretboard & Theory
// ============================================================================

import { mod12, spellPitchClass, type PitchClass } from './notes';
import { TUNINGS, getFretMidi } from './tunings';
import { formatChordSymbol } from './voicings';

export interface ExamQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  playMidis?: number[];
  playAsScale?: boolean;
}

export function buildStageExamQuestions(stageId: number): ExamQuestion[] {
  const sid = Math.max(1, Math.min(10, Math.round(stageId)));
  const r = ((sid * 5) % 12) as PitchClass;
  const rName = spellPitchClass(r, false);

  switch (sid) {
    // S01 — Mapeamento do Braço & Biomecânica Base
    case 1: {
      const fStr = 4; // 5th string (A)
      const fret = 7;
      const midi = getFretMidi(TUNINGS.standard, fStr, fret);
      const ans = spellPitchClass(mod12(midi), false);
      return [
        {
          prompt: `1. [Braço] Qual nota exata soa na 5ª corda (A), Casa ${fret} em afinação padrão?`,
          options: [ans, spellPitchClass(mod12(midi + 2), false), spellPitchClass(mod12(midi + 3), false), spellPitchClass(mod12(midi + 5), false)],
          correctIndex: 0,
          playMidis: [midi],
        },
        {
          prompt: '2. [Geometria] Em quantas casas acima na mesma corda a nota se repete exatamente uma oitava acima?',
          options: ['10 casas', '12 casas', '7 casas', '5 casas'],
          correctIndex: 1,
        },
        {
          prompt: '3. [Atalho de Oitava] Da 6ª para a 4ª corda (pulando a 5ª), onde fica a mesma nota uma oitava acima?',
          options: ['Mesma casa', '1 casa à frente', '2 casas à frente (ex.: Casa 5 na 6ª → Casa 7 na 4ª)', '3 casas atrás'],
          correctIndex: 2,
          playMidis: [45, 57],
          playAsScale: true,
        },
        {
          prompt: '4. [Biomecânica] Qual postura da mão esquerda evita tendinite e maximiza alcance horizontal?',
          options: [
            'Polegar apoiado atrás do braço alinhado ao dedo médio e punho neutro',
            'Polegar dobrado por cima travando a 6ª corda o tempo todo',
            'Levantar os dedos 4 cm após cada nota',
            'Tocar com os dedos deitados tocando sempre os trastes de plástico',
          ],
          correctIndex: 0,
        },
        {
          prompt: `5. [Ouvido] Ouça o intervalo saindo de ${rName}. Qual distância ele forma?`,
          options: ['4ª Justa', '5ª Justa (Power Chord)', '2ª menor', '7ª Maior'],
          correctIndex: 1,
          playMidis: [48 + r, 48 + r + 7],
          playAsScale: true,
        },
      ];
    }

    // S02 — Tríades & Sistema CAGED Vivo
    case 2: {
      const majSym = formatChordSymbol(r, 'Maj');
      const minSym = formatChordSymbol(r, 'm');
      return [
        {
          prompt: `1. [Ouvido] Ouça a tríade em ${rName}. Ela é Maior, Menor, Diminuta ou Aumentada?`,
          options: [`Tríade Maior (${majSym})`, `Tríade Menor (${minSym})`, 'Tríade Diminuta', 'Tríade Aumentada'],
          correctIndex: 1,
          playMidis: [48 + r, 48 + r + 3, 48 + r + 7],
        },
        {
          prompt: '2. [Inversões] Em uma tríade em 1ª Inversão (ex.: C/E), qual nota está no baixo (mais grave)?',
          options: ['A Tônica (1)', 'A Terça (3)', 'A Quinta (5)', 'A Sétima (7)'],
          correctIndex: 1,
        },
        {
          prompt: '3. [CAGED] Ao conectar os 5 desenhos C–A–G–E–D pelo braço, o que permanece constante em todos eles?',
          options: [
            'Apenas o número da casa',
            'O mesmo conjunto de graus do acorde/escala (Tônica, Terça e Quinta)',
            'Sempre usar cordas soltas',
            'Tocar apenas na 1ª corda',
          ],
          correctIndex: 1,
        },
        {
          prompt: '4. [Visão Mick Goodrick] Como destravar a horizontalidade de uma tríade pelo braço inteiro?',
          options: [
            'Praticar os 3 formatos (Fundamental, 1ª e 2ª inversão) subindo e descendo no mesmo grupo de 3 cordas (ex.: G–B–e)',
            'Ficar apenas na Casa 5',
            'Tocar apenas a tônica em semínimas',
            'Pular direto para arpejos de 6 cordas sem conhecer tríades',
          ],
          correctIndex: 0,
        },
        {
          prompt: '5. [Tríades Diatônicas] Na Escala Maior, quais graus formam tríades MAIORES naturais?',
          options: ['I, IV e V', 'ii, iii e vi', 'ii e vii°', 'I, ii e V'],
          correctIndex: 0,
        },
      ];
    }

    // S03 — Ritmo, Groove & Subdivisão
    case 3: {
      return [
        {
          prompt: '1. [Subdivisão] Quantas semicolcheias cabem em UM único tempo de um compasso 4/4 (1 tempo = semínima)?',
          options: ['2 notas', '3 notas', '4 notas (1-e-&-a)', '6 notas'],
          correctIndex: 2,
          playMidis: [60, 60, 60, 60],
          playAsScale: true,
        },
        {
          prompt: '2. [Groove] Qual sensação rítmica diferencia o Galope Metal (8 + 16-16) de colcheias retas?',
          options: [
            'A combinação de 1 nota longa (colcheia) seguida de 2 notas rápidas (semicolcheias) por tempo',
            'Tocar sempre sem palheta',
            'Eliminar o metrônomo nos compassos pares',
            'Tocar apenas acordes abertos de 6 cordas',
          ],
          correctIndex: 0,
        },
        {
          prompt: '3. [Precisão Plugada] No Avaliador Maestro (ms), um offset médio de -24ms indica o quê?',
          options: [
            'Você está no pocket exato',
            'Você está correndo (Rush) 24 milissegundos à frente do clique',
            'Você está atrasando (Drag)',
            'Sua guitarra está desafinada',
          ],
          correctIndex: 1,
        },
        {
          prompt: '4. [Ghost Notes] Como produzir uma ghost note limpa em funk/groove sem soar nota definida?',
          options: [
            'Encostar levemente os dedos da mão esquerda na corda sem pressionar até o traste',
            'Pressionar com força máxima na casa 12',
            'Usar apenas alavanca',
            'Abaixar o volume da guitarra no zero',
          ],
          correctIndex: 0,
        },
        {
          prompt: '5. [Swing / Shuffle] Qual divisão geométrica origina o swing clássico de Blues e Jazz?',
          options: ['Tercina de colcheias (ligando as 2 primeiras: 2/3 + 1/3)', 'Fusas contínuas', 'Notas longas redondas', 'Compasso 2/4 reto'],
          correctIndex: 0,
        },
      ];
    }

    // S04 — Mecânica de Palhetada & Legato (Grady / Govan)
    case 4: {
      return [
        {
          prompt: '1. [Troy Grady — USX / DSX] Por que usar Pick Slanting (inclinação controlada da palheta)?',
          options: [
            'Para fazer a palheta escapar acima do plano das cordas no momento exato da troca de corda',
            'Para gastar a palheta mais rápido',
            'Para aumentar o volume do ruído de corda',
            'Apenas por estética visual',
          ],
          correctIndex: 0,
        },
        {
          prompt: '2. [Economia de Movimento] Em frases rápidas de 3 notas por corda (3-NPS), qual erro mais trava a velocidade da mão esquerda?',
          options: [
            'Levantar os dedos muito alto entre ataques (voo excessivo) e apertar força além do ponto de trastejamento',
            'Manter o polegar relaxado atrás do braço',
            'Alternar palheta para baixo e para cima',
            'Praticar com metrônomo lento primeiro',
          ],
          correctIndex: 0,
        },
        {
          prompt: '3. [Legato Limpo] O que dá o mesmo punch do ataque de palheta durante um Pull-off descendente?',
          options: [
            'Apenas soltar o dedo verticalmente sem contato',
            'Puxar levemente a corda para baixo antes de soltar (beliscão controlado) mantendo abafamento nas cordas vizinhas',
            'Palhetar duas vezes mais forte na próxima nota',
            'Deixar todas as cordas soltas vibrarem juntas',
          ],
          correctIndex: 1,
        },
        {
          prompt: '4. [Abafamento Dual] Ao tocar solos com alto ganho nas cordas agudas (B/e), como evitar sobras das cordas graves (E/A/D)?',
          options: [
            'Apoiar levemente a lateral da palma da mão direita sobre as cordas graves livres',
            'Desligar os captadores graves',
            'Tocar sem encostar nada nas cordas',
            'Usar palheta mais grossa sem mudar a postura',
          ],
          correctIndex: 0,
        },
        {
          prompt: '5. [Ouvido] Ouça o padrão de 3-NPS vs. salto de cordas abaixo. Ele sobe em grau conjunto ou em arpejo?',
          options: ['Grau conjunto escalar 3-NPS', 'Arpejo com salto amplo', 'Uníssono repetido', 'Cluster cromático'],
          correctIndex: 0,
          playMidis: [57, 59, 60, 62, 64, 65],
          playAsScale: true,
        },
      ];
    }

    // S05 — Modos Gregos & Harmonia Funcional
    case 5: {
      return [
        {
          prompt: '1. [Ouvido Modal] Ouça esta escala em C (C–D–Eb–F–G–A–Bb). Qual modo grego é esse?',
          options: ['C Eólio (b6)', 'C Dórico (6ª Maior sobre base menor ★)', 'C Frígio (b2)', 'C Lídio (#4)'],
          correctIndex: 1,
          playMidis: [48, 50, 51, 53, 55, 57, 58, 60],
          playAsScale: true,
        },
        {
          prompt: '2. [Nota Característica] Qual intervalo cria a atmosfera espacial e cinematográfica de Steve Vai / Satriani no Modo Lídio?',
          options: ['4ª justa (P4)', '4ª aumentada (#4 / #11)', '2ª menor (b2)', '6ª menor (b6)'],
          correctIndex: 1,
        },
        {
          prompt: '3. [Avoid Notes] Por que a 4ª justa (F) exige cuidado sobre Cmaj7 (Modo Jônio), enquanto #4 (F#) soa livre sobre Cmaj7 no Lídio?',
          options: [
            'Porque F forma intervalo tenso de b9 (semitom + oitava) contra a 3ª Maior (E) do acorde',
            'Porque F não existe no braço da guitarra',
            'Porque F# é sempre mais agudo que G',
            'Por convenção histórica sem relação acústica',
          ],
          correctIndex: 0,
        },
        {
          prompt: '4. [Brilho Modal] Ordene do modo MAIS BRILHANTE ao MAIS SOMBRIO saindo da mesma tônica:',
          options: [
            'Lídio → Jônio → Mixolídio → Dórico → Eólio → Frígio → Lócrio',
            'Lócrio → Frígio → Jônio → Lídio → Dórico',
            'Mixolídio → Lídio → Lócrio → Eólio',
            'Frígio → Dórico → Jônio → Lídio',
          ],
          correctIndex: 0,
        },
        {
          prompt: '5. [Pensamento Paralelo] Para improvisar sobre um vamp estático de Am7, por que pensar em "A Dórico = notas de G Maior" ajuda menos do que pensar paralelo?',
          options: [
            'Pensar paralelo coloca a Tônica (A), a b3 (C) e a nota característica 6M (F#) direto no ouvido e nos pontos de resolução',
            'Porque G Maior tem notas diferentes de A Dórico',
            'Porque A Dórico não possui tríade menor',
            'Não há diferença nenhuma entre as duas abordagens',
          ],
          correctIndex: 0,
        },
      ];
    }

    // S06 — Linguagem Rock & Metal Moderno (Menor Harmônica, Frígio Dom., Sweep)
    case 6: {
      return [
        {
          prompt: '1. [Ouvido Neoclássico] Ouça esta escala em A (A–B–C–D–E–F–G#). Qual escala está soando?',
          options: ['A Menor Natural (Eólio)', 'A Menor Harmônica (salto F → G# ★)', 'A Dórico', 'A Penta Menor'],
          correctIndex: 1,
          playMidis: [45, 47, 48, 50, 52, 53, 56, 57],
          playAsScale: true,
        },
        {
          prompt: '2. [Frígio Dominante] Em A Menor Harmônica, sobre o acorde dominante V7 (E7) antes de resolver em Am, qual modo corresponde exatamente às mesmas notas?',
          options: ['E Frígio Dominante (5º modo da Menor Harmônica)', 'E Jônio', 'E Lídio', 'E Pentatônica Maior'],
          correctIndex: 0,
        },
        {
          prompt: '3. [Simetria Diminuta] De quantas em quantas casas um arpejo dim7 (1–b3–b5–bb7) se repete com exatamente as mesmas 4 notas no braço?',
          options: ['2 em 2 casas', '3 em 3 casas (terças menores iguais)', '5 em 5 casas', '7 em 7 casas'],
          correctIndex: 1,
        },
        {
          prompt: '4. [Sweep Picking Limpo] Qual erro clássico transforma um arpejo sweep de 5 cordas em um acorde "embolado"?',
          options: [
            'Deixar os dedos da mão esquerda presos após palhetar cada corda em vez de levantar imediatamente após o ataque',
            'Palhetar na direção da corda seguinte',
            'Tocar devagar com metrônomo',
            'Fazer rolling com a falange em pestanas parciais',
          ],
          correctIndex: 0,
        },
        {
          prompt: '5. [Acorde VII°7] Na progressão Am → E7 → G#°7 → Am, que função harmônica cumpre G#°7?',
          options: ['Dominante sem tônica (funciona como E7(b9) puxando direto para Am)', 'Subdominante plagal', 'Acorde Lídio', 'Tônica suspensa'],
          correctIndex: 0,
        },
      ];
    }

    // S07 — Blues Profundo & Micro-Expressão
    case 7: {
      return [
        {
          prompt: '1. [Hibridização] Qual movimento instantâneo cria o som vocal clássico de BB King / SRV sobre um acorde I7 (ex.: A7)?',
          options: [
            'Atacar a 3ª menor (C) com micro-bend/hammer-on resolvendo na 3ª Maior (C#) + usar a 6ª Maior (F#)',
            'Tocar apenas a 7ª Maior estática durante o solo inteiro',
            'Evitar qualquer bend ou vibrato',
            'Usar apenas escala Frígia sobre I7',
          ],
          correctIndex: 0,
        },
        {
          prompt: '2. [Voice Leading no Compasso 5] Em um Blues em A (A7 → D7), por que a nota C (b3 de A) cai como uma luva no instante que entra D7?',
          options: [
            'Porque C é exatamente a b7 (nota-guia característica) do acorde D7!',
            'Porque C é a 5ª justa de D7',
            'Porque C anula a tônica de D7',
            'Por acaso estatístico',
          ],
          correctIndex: 0,
        },
        {
          prompt: '3. [Expressão em Cents] No treino de Bends (±12¢), como garantir que o ouvido acerte um bend de 1 tom cheio sem ficar baixo (flat)?',
          options: [
            'Tocar a nota-alvo 2 casas acima como referência mental antes e apoiar 2 ou 3 dedos juntos para empurrar a corda',
            'Empurrar apenas com o dedo mínimo isolado',
            'Aumentar a distorção até não ouvir a altura real',
            'Desafinar a corda antes do solo',
          ],
          correctIndex: 0,
        },
        {
          prompt: '4. [Arpejo Substituto] Tocar C#m7b5 (meio-diminuto a partir da 3ª Maior de A7) gera quais graus em relação a A?',
          options: ['3 – 5 – b7 – 9 (voicing raizless perfeito de A9!)', 'Apenas Tônica e Oitava', 'Notas da escala Lócria de A', 'Tríade de Ebm'],
          correctIndex: 0,
          playMidis: [52, 55, 58, 62],
        },
        {
          prompt: '5. [Turnaround Moderno] Nos últimos 2 tempos do compasso 12 antes de voltar para A7, qual acorde escorrega ½ tom abaixo como Substituto Trítono (SubV7) de E7?',
          options: ['Bb7 / Bb9 → A7', 'D7 → A7', 'Em7 → A7', 'F#m7 → A7'],
          correctIndex: 0,
        },
      ];
    }

    // S08 — Harmonia Jazz, Drop 2 & Fusion (Menor Melódica & II–V–I)
    case 8: {
      return [
        {
          prompt: '1. [Ouvido Jazz] Ouça esta escala em C (C–D–Eb–F–G–A–B). Qual matriz harmônica acaba de soar?',
          options: ['C Menor Natural', 'C Menor Melódica (Escala Maior com b3 ★)', 'C Menor Harmônica', 'C Mixolídio'],
          correctIndex: 1,
          playMidis: [48, 50, 51, 53, 55, 57, 59, 60],
          playAsScale: true,
        },
        {
          prompt: '2. [Atalho da Alterada] Sobre G7alt em um II–V–I para Cmaj7 (Dm7 → G7alt → Cmaj7), qual escala Menor Melódica entrega todas as tensões (b9, #9, #11, b13)?',
          options: [
            'Menor Melódica ½ tom ACIMA da tônica do V7 (Ab Menor Melódica sobre G7alt!)',
            'Menor Melódica 1 tom abaixo',
            'G Maior natural',
            'Pentatônica Maior de C',
          ],
          correctIndex: 0,
        },
        {
          prompt: '3. [Guide Tones II–V–I] Em Dm7 → G7 → Cmaj7, para onde resolve por meio tom a 7ª de Dm7 (nota C)?',
          options: [
            'Desce ½ tom direto para a 3ª Maior de G7 (nota B!)',
            'Sobe 5 casas para G',
            'Não tem conexão melódica',
            'Vira F# imediatamente',
          ],
          correctIndex: 0,
          playMidis: [60, 59, 59],
          playAsScale: true,
        },
        {
          prompt: '4. [Lídio Dominante] Qual é a escala nº 1 sobre acordes Dominantes sem função de resolução V→I (ex.: SubV7, IV7 ou acordes 7#11)?',
          options: ['Lídio Dominante (4º modo da Menor Melódica: 1–2–3–#4–5–6–b7)', 'Frígio', 'Eólio', 'Diminuta W-H'],
          correctIndex: 0,
        },
        {
          prompt: '5. [Voicings Drop 2] Como se constrói um voicing Drop 2 a partir de um bloco fechado de tétrade?',
          options: [
            'Baixa a 2ª nota mais aguda uma oitava abaixo — gerando abertura ergonômica em 4 cordas adjacentes na guitarra',
            'Dobra a tônica nas 6 cordas',
            'Elimina a 3ª e a 7ª',
            'Afina todas as cordas em Ré',
          ],
          correctIndex: 0,
        },
      ];
    }

    // S09 — Country: Hybrid Picking, Double-Stops & Chicken Pickin'
    case 9: {
      return [
        {
          prompt: '1. [Hybrid Picking] Qual combinação da mão direita caracteriza o ataque estalado (snap) do Country moderno?',
          options: [
            'Palheta tocando notas graves/bordões combinada com dedos Médio (m) e Anelar (a) puxando as cordas agudas',
            'Usar apenas o polegar sem palheta em tudo',
            'Palhetada sweep descendente contínua sem parar',
            'Tapping contínuo com duas mãos no captador da ponte',
          ],
          correctIndex: 0,
        },
        {
          prompt: '2. [Escala Country] Além da Pentatônica Maior (1–2–3–5–6), qual adição cria o som típico de Brent Mason / Albert Lee sobre acordes I7/IV7?',
          options: [
            'Passagem cromática b3 → 3 combinada com a b7 Mixolídia e cordas soltas em cascata (banjo rolls)',
            'Usar apenas escala Alterada o tempo todo',
            'Tocar apenas notas da Menor Harmônica',
            'Remover a 3ª maior dos acordes',
          ],
          correctIndex: 0,
        },
        {
          prompt: '3. [Pedal Steel Bend] Como simular o efeito de Pedal Steel na guitarra mantendo uma nota estática enquanto outra sobe 1 tom?',
          options: [
            'Fazer bend na corda G ou B enquanto mantém a nota da corda imediatamente abaixo (e ou B) soando parada com o mínimo/anelar',
            'Girar o knob de tonalidade rápido',
            'Usar slide de vidro em todas as 6 cordas',
            'Fazer vibrato no braço inteiro',
          ],
          correctIndex: 0,
        },
        {
          prompt: '4. [Double-Stops] Quais intervalos harmônicos em 2 cordas são o coração dos fills Country sobre tríades I–IV–V?',
          options: ['Terças e Sextas paralelas (diatônicas com aproximação cromática)', 'Segundas menores contínuas', 'Trítonos paralelos', 'Sétimas maiores secas'],
          correctIndex: 0,
          playMidis: [64, 67, 65, 69, 67, 71],
          playAsScale: true,
        },
        {
          prompt: '5. [Domínio Rítmico] No Chicken Pickin’, como soar percusivo e "seco" nas cordas agudas?',
          options: [
            'Puxar a corda com dedo m/a deixando bater de leve no traste (pop) + abafar logo em seguida com a mão esquerda',
            'Deixar o reverb no máximo com notas longas',
            'Palhetar perto do braço com fuzz extremo',
            'Tocar apenas colcheias ligadas sem pausa',
          ],
          correctIndex: 0,
        },
      ];
    }

    // S10 — Síntese & Maestria Improvisacional
    default: {
      return [
        {
          prompt: '1. [Arquitetura de Solo em 4 Atos] Qual é a função musical do Ato 1 (Exposição) ao iniciar um solo marcante?',
          options: [
            'Apresentar um motivo curto e cantável (3–5 notas) com espaço/respiro antes de escalar tensão técnica',
            'Tocar imediatamente a frase mais rápida possível em semicolcheias no compasso 1',
            'Evitar notas-guia do acorde de abertura',
            'Repetir a escala cromática de 24 casas',
          ],
          correctIndex: 0,
        },
        {
          prompt: '2. [Outside Playing Controlado] O que faz um trecho "Outside" soar genial (Guthrie Govan / Scott Henderson) em vez de erro?',
          options: [
            'Manter coerência rítmica/motívica (ex.: deslocar um motivo ½ tom acima) e RESOLVER forte em nota-alvo (3ª/7ª/Tônica) do acorde atual',
            'Tocar notas aleatórias fora do tempo sem resolver',
            'Ignorar a harmonia inteira da música',
            'Parar no meio do fraseado em b2 sem vibrato',
          ],
          correctIndex: 0,
        },
        {
          prompt: '3. [Desmecanização] Como Enclosures cromáticos (+1 → -1 → alvo) eliminam a sensação mecânica de "subir e descer desenho"?',
          options: [
            'Cercam melodicamente cada nota-alvo (1-3-5-7) pelo semitom superior/inferior transformando shapes em frases cantadas',
            'Substituem todo o ritmo por notas longas',
            'Obrigam a tocar apenas na 6ª corda',
            'Eliminam completamente as tríades do braço',
          ],
          correctIndex: 0,
        },
        {
          prompt: '4. [Síntese Polirrítmica] Tocar frases de 3 ou 5 notas (hemíola / quintina) sobre uma base 4/4 produz qual efeito no fraseado?',
          options: [
            'Flutuação rítmica sofisticada ("over-the-barline phrasing") antes de reencontrar o tempo 1 com impacto',
            'Desafina o instrumento em cents',
            'Anula o andamento do baterista',
            'Funciona apenas em guitarras de 7 cordas',
          ],
          correctIndex: 0,
        },
        {
          prompt: '5. [Ouvido Avançado] Ouça esta sobreposição de tríades em sequência (C → D sobre pedal de C). Qual cor sonora ela evoca?',
          options: ['Lídio (#4 = F# cristalino com tríade upper-structure)', 'Frígio sombrio', 'Blues tradicional I–IV', 'Lócrio diminuto'],
          correctIndex: 0,
          playMidis: [48, 64, 67, 66, 69, 74],
        },
      ];
    }
  }
}
