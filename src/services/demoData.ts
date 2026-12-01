import { Channel, EpgMap, EpgProgram } from '../types/iptv';

const DEMO_STREAMS = {
  bigBuck: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  sintel: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
  bipbop: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
  tears: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
};

export function createDemoChannels(): Channel[] {
  return [
    {
      id: 'demo-1',
      number: 1,
      name: 'TiviCine 4K',
      url: DEMO_STREAMS.bigBuck,
      group: 'Filmes & Séries',
      tvgId: 'tivicine.br',
      tvgName: 'TiviCine 4K',
      streamType: 'hls',
    },
    {
      id: 'demo-2',
      number: 2,
      name: 'Action HD',
      url: DEMO_STREAMS.tears,
      group: 'Filmes & Séries',
      tvgId: 'actionhd.br',
      tvgName: 'Action HD',
      streamType: 'hls',
    },
    {
      id: 'demo-3',
      number: 3,
      name: 'Anima Plus',
      url: DEMO_STREAMS.sintel,
      group: 'Infantil',
      tvgId: 'animaplus.br',
      tvgName: 'Anima Plus',
      streamType: 'hls',
    },
    {
      id: 'demo-4',
      number: 4,
      name: 'Esporte Total 1',
      url: DEMO_STREAMS.bigBuck,
      group: 'Esportes',
      tvgId: 'esporte1.br',
      tvgName: 'Esporte Total 1',
      streamType: 'hls',
    },
    {
      id: 'demo-5',
      number: 5,
      name: 'Esporte Total 2',
      url: DEMO_STREAMS.bipbop,
      group: 'Esportes',
      tvgId: 'esporte2.br',
      tvgName: 'Esporte Total 2',
      streamType: 'hls',
    },
    {
      id: 'demo-6',
      number: 6,
      name: 'Jornal 24h',
      url: DEMO_STREAMS.tears,
      group: 'Notícias',
      tvgId: 'jornal24.br',
      tvgName: 'Jornal 24h',
      streamType: 'hls',
    },
    {
      id: 'demo-7',
      number: 7,
      name: 'Tech & Ciência',
      url: DEMO_STREAMS.bipbop,
      group: 'Documentários',
      tvgId: 'techciencia.br',
      tvgName: 'Tech & Ciência',
      streamType: 'hls',
    },
    {
      id: 'demo-8',
      number: 8,
      name: 'Natura UHD',
      url: DEMO_STREAMS.sintel,
      group: 'Documentários',
      tvgId: 'naturauhd.br',
      tvgName: 'Natura UHD',
      streamType: 'hls',
    },
  ];
}

const SAMPLE_TITLES: Record<string, Array<{ title: string; desc: string; mins: number }>> = {
  'tivicine.br': [
    { title: 'Sessão Estreia: Horizonte Infinito', desc: 'Ficção científica em alta definição com áudio original.', mins: 90 },
    { title: 'Big Buck Bunny Special', desc: 'Curta-metragem de animação clássico em streaming adaptativo.', mins: 45 },
    { title: 'Clássicos da Meia-Noite', desc: 'Seleção premiada de cinema internacional.', mins: 75 },
    { title: 'Bastidores do Cinema', desc: 'Entrevistas com diretores e efeitos visuais.', mins: 60 },
  ],
  'actionhd.br': [
    { title: 'Tears of Steel (Diretor)', desc: 'Produção sci-fi futurista em Amsterdã.', mins: 60 },
    { title: 'Operação Resgate', desc: 'Suspense policial cheio de ação.', mins: 90 },
    { title: 'Rota de Fuga', desc: 'Ação contínua sem intervalos.', mins: 60 },
  ],
  'animaplus.br': [
    { title: 'Sintel: A Jornada do Dragão', desc: 'Aventura épica de fantasia animada.', mins: 45 },
    { title: 'Clube das Manhãs', desc: 'Desenhos educativos e divertidos.', mins: 60 },
    { title: 'Aventuras no Reino', desc: 'Maratona de episódios inéditos.', mins: 60 },
  ],
  'esporte1.br': [
    { title: 'Pré-Jogo ao Vivo', desc: 'Análise tática, escalações e aquecimento.', mins: 45 },
    { title: 'Campeonato Nacional - Rodada 18', desc: 'Transmissão ao vivo direto do estádio.', mins: 120 },
    { title: 'Mesa Redonda Pós-Jogo', desc: 'Gols da rodada e debate esportivo.', mins: 60 },
  ],
  'esporte2.br': [
    { title: 'Basquete Internacional', desc: 'Melhores momentos e análise da temporada.', mins: 60 },
    { title: 'Fórmula Velocidade - Treinos', desc: 'Cobertura completa dos boxes e telemetria.', mins: 75 },
    { title: 'Esportes Radicais', desc: 'Surfe, skate e escalada pelo mundo.', mins: 45 },
  ],
  'jornal24.br': [
    { title: 'Edição da Manhã', desc: 'Principais notícias do Brasil e do mundo em tempo real.', mins: 60 },
    { title: 'Economia & Mercado', desc: 'Cotações, bolsas e análises financeiras.', mins: 45 },
    { title: 'Plantão Informativo', desc: 'Cobertura ao vivo dos principais acontecimentos.', mins: 60 },
  ],
  'techciencia.br': [
    { title: 'Arquitetura de Smart TVs', desc: 'Como funcionam sistemas webOS e streaming adaptativo.', mins: 60 },
    { title: 'Fronteiras da IA', desc: 'Documentário sobre computação e robótica.', mins: 60 },
    { title: 'Exploração Espacial', desc: 'Novos telescópios e missões orbitais.', mins: 60 },
  ],
  'naturauhd.br': [
    { title: 'Planeta Azul', desc: 'Vida marinha nas profundezas do oceano.', mins: 60 },
    { title: 'Florestas Tropicais', desc: 'Biodiversidade e preservação ambiental.', mins: 60 },
    { title: 'Céu do Deserto', desc: 'Fotografia noturna e astronomia.', mins: 45 },
  ],
};

export function createDemoEpg(): EpgMap {
  const map: EpgMap = {};
  const now = new Date();
  // Começa 2 horas antes da hora cheia atual para preencher a timeline do guia
  const anchor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - 2, 0, 0, 0).getTime();

  for (const [channelId, templates] of Object.entries(SAMPLE_TITLES)) {
    const programs: EpgProgram[] = [];
    let cursor = anchor;
    for (let cycle = 0; cycle < 4; cycle++) {
      for (let i = 0; i < templates.length; i++) {
        const tpl = templates[i];
        const start = cursor;
        const end = cursor + tpl.mins * 60_000;
        programs.push({
          id: `${channelId}-${cycle}-${i}`,
          channelId,
          title: tpl.title,
          description: tpl.desc,
          start,
          end,
        });
        cursor = end;
      }
    }
    map[channelId] = programs;
  }

  return map;
}
