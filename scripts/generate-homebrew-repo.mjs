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
const iconUri = 'https://raw.githubusercontent.com/PksAreas/WebOS-PkPlayer/main/public/icon160.png';
const appDescription =
  'Player IPTV e VOD para LG webOS Smart TVs com suporte a Xtream Codes, M3U/M3U8, EPG XMLTV, Filmes, Séries e Favoritos.';

const releaseManifest = {
  id,
  version,
  type,
  title,
  appDescription,
  iconUri,
  sourceUrl: repoBase,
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
