import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const appInfoPath = path.join(rootDir, 'public', 'appinfo.json');
const releaseDir = path.join(rootDir, 'release');

const appInfo = JSON.parse(fs.readFileSync(appInfoPath, 'utf8'));
const id = appInfo.id || 'com.pkplayer.webos';
const version = appInfo.version || '1.0.0';
const title = appInfo.title || 'PkPlayer';
const type = appInfo.type || 'web';

const ipkFilename = `${id}_${version}_all.ipk`;
const ipkPath = path.join(releaseDir, ipkFilename);

if (!fs.existsSync(ipkPath)) {
  console.error(`Erro: pacote não encontrado em ${ipkPath}. Rode o ares-package antes.`);
  process.exit(1);
}

const ipkBuffer = fs.readFileSync(ipkPath);
const sha256 = crypto.createHash('sha256').update(ipkBuffer).digest('hex');
const ipkSize = ipkBuffer.length;

const repoBase = 'https://github.com/PksAreas/WebOS-PkPlayer';
const rawBase = 'https://raw.githubusercontent.com/PksAreas/WebOS-PkPlayer/main';
const iconUri = `${rawBase}/public/icon160.png`;
const shortDescription =
  'Player IPTV e VOD para LG webOS Smart TVs (Xtream Codes, M3U/M3U8, EPG XMLTV, Filmes e Séries).';
const fullDescription =
  'Player IPTV e VOD para LG webOS Smart TVs com suporte a Xtream Codes API, playlists M3U/M3U8, guia EPG XMLTV (incluindo modo transparente sobre tela cheia), catálogo de Filmes e Séries com carregamento sob demanda, barra de busca no player VOD, Autoplay, favoritos reordenáveis e últimos canais assistidos no OSD.';

// Lê automaticamente imagens da pasta screenshots/ se existir
const screenshotsDir = path.join(rootDir, 'screenshots');
const screenshots = fs.existsSync(screenshotsDir)
  ? fs
      .readdirSync(screenshotsDir)
      .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
      .sort()
      .map((f) => `${rawBase}/screenshots/${encodeURIComponent(f)}`)
  : [];

const screenshotsHtml =
  screenshots.length > 0
    ? [
        '<p><b>Capturas de tela:</b></p>',
        ...screenshots.map(
          (url) =>
            `<p><img src="${url}" alt="PkPlayer Screenshot" style="max-width:100%;height:auto;border-radius:8px;margin-bottom:10px;" /></p>`,
        ),
      ]
    : [];

const fullDescriptionHtml = [
  '<p>Player IPTV e VOD desenvolvido para LG webOS Smart TVs com navegação completa pelo controle remoto.</p>',
  '<p><b>Recursos principais:</b></p>',
  '<ul>',
  '<li>TV ao Vivo com Guia EPG horizontal e EPG transparente sobreposto em tela cheia</li>',
  '<li>Suporte a Xtream Codes API, playlists M3U/M3U8 e EPG XMLTV</li>',
  '<li>Catálogo de Filmes (VOD) e Séries com carregamento sob demanda</li>',
  '<li>Player VOD com barra de progresso interativa, lista de episódios e Autoplay</li>',
  '<li>Favoritos reordenáveis, últimos canais assistidos no OSD e Setup Wizard inicial</li>',
  '</ul>',
  ...screenshotsHtml,
].join('\n');

fs.writeFileSync(path.join(rootDir, 'full_description.html'), fullDescriptionHtml + '\n', 'utf8');

const releaseManifest = {
  id,
  version,
  type,
  title,
  appDescription: shortDescription,
  iconUri,
  sourceUrl: repoBase,
  rootRequired: false,
  ipkUrl: ipkFilename,
  ipkHash: { sha256 },
  ipkSize,
};

const manifestFilename = `${id}.manifest.json`;
const releaseManifestPath = path.join(releaseDir, manifestFilename);
fs.writeFileSync(releaseManifestPath, JSON.stringify(releaseManifest, null, 2) + '\n', 'utf8');

const repoJson = {
  packages: [
    {
      id,
      title,
      category: 'media',
      iconUri,
      shortDescription,
      fullDescription,
      fullDescriptionUrl: `${rawBase}/full_description.html`,
      rootRequired: false,
      ...(screenshots.length > 0 ? { screenshots } : {}),
      manifestUrl: `${repoBase}/releases/latest/download/${manifestFilename}`,
      manifest: {
        ...releaseManifest,
        ipkUrl: `${repoBase}/releases/latest/download/${ipkFilename}`,
      },
    },
  ],
};

const repoJsonPath = path.join(rootDir, 'repo.json');
fs.writeFileSync(repoJsonPath, JSON.stringify(repoJson, null, 2) + '\n', 'utf8');

console.log(`Generated ${releaseManifestPath}`);
console.log(`Generated ${repoJsonPath} (sha256: ${sha256}, size: ${ipkSize} bytes)`);
