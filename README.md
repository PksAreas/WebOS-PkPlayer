# WebOS-PkPlayer

Player IPTV e VOD para **LG webOS Smart TVs**, construído com **React + TypeScript + Vite + HLS.js + MPEGTS.js**.

## Recursos incluídos
- **Guia de TV (EPG) em grade horizontal** com linha de horário atual e preview ao vivo no canto superior direito (sem recarregar o stream ao alternar para tela cheia).
- **Fontes suportadas**:
  - **Xtream Codes API** (`player_api.php`, categorias, canais ao vivo `.m3u8` ou `.ts`, e `xmltv.php` automático)
  - **Playlists M3U / M3U8** (por URL ou importação de arquivo `.m3u` local)
  - **EPG XMLTV** com ajuste de fuso horário (`-12h` a `+12h`)
  - **Lista Demo** integrada com streams HLS públicos e EPG gerado para testar imediatamente.
- **Player Híbrido**: `HLS.js` (ou HLS nativo da TV LG webOS) + `MPEGTS.js` para streams `.ts` ao vivo.
- **Controle Remoto LG webOS / Magic Remote**:
  - Setas (`▲ ▼ ◀ ▶`): navegam entre Grupos, Canais e Grade EPG
  - `OK / Enter`: seleciona canal no preview, 2º clique abre tela cheia, e em tela cheia alterna o OSD
  - `Voltar / Esc`: volta para o Guia TV ou coluna anterior
  - `Ch+ / Ch-` (`PageUp / PageDown`): troca rápida de canal
  - `0-9`: digitação direta do número do canal
  - Teclas coloridas: **Amarelo** (Salvar nos Favoritos), **Vermelho** (Atualizar), **Verde** (Buscar), **Azul** (Gerenciar Listas).

## Como rodar no navegador (Preview)
```bash
npm install
npm run dev
```

## Como gerar o pacote `.ipk` e instalar na TV LG (Developer Mode)
1. Instale o **Developer Mode** na LG Content Store da sua TV, faça login e ative **Dev Mode Status** + **Key Server**.
2. Gere o build e empacote o `.ipk`:
```bash
npm run package:ipk
```
O arquivo `.ipk` será gerado na pasta `release/`.

3. Cadastre sua TV no CLI webOS e instale o app:
```bash
npx @webos-tools/cli ares-setup-device
npx @webos-tools/cli ares-novacom --device <NOME_DA_TV> --getkey
npx @webos-tools/cli ares-install --device <NOME_DA_TV> release/com.pkplayer.webos_1.0.4_all.ipk
npx @webos-tools/cli ares-launch --device <NOME_DA_TV> com.pkplayer.webos
```

## Como instalar pelo LG Homebrew Channel (Repositório Customizado)

Se você já possui o **Homebrew Channel** instalado na sua TV LG webOS, pode adicionar este repositório diretamente pelo aplicativo na TV:

1. Abra o **Homebrew Channel** na sua TV LG.
2. Acesse **Settings** (ícone de engrenagem no canto superior) → **Repositories** → **Add Repository**.
3. Informe a seguinte URL do repositório:
   ```text
   https://raw.githubusercontent.com/PksAreas/WebOS-PkPlayer/main/repo.json
   ```
4. Salve e volte para a lista de aplicativos — o **PkPlayer** aparecerá na categoria **Media** pronto para instalar e atualizar.

## Deep-Link (Abrir direto em um canal ou no último assistido)

O app escuta `webOSLaunch`, `webOSRelaunch` (`launchParams`) e parâmetros na URL (para testes no navegador), permitindo abrir ou retomar o **PkPlayer** diretamente no conteúdo desejado (ex.: via `ares-launch`, Home Assistant ou atalhos externos):

```bash
# Retomar imediatamente o último canal assistido em tela cheia
npx @webos-tools/cli ares-launch --device <NOME_DA_TV> com.pkplayer.webos -p '{"action":"last","fullscreen":true}'

# Abrir direto por número, nome ou ID do canal
npx @webos-tools/cli ares-launch --device <NOME_DA_TV> com.pkplayer.webos -p '{"channelNumber":1,"fullscreen":true}'
npx @webos-tools/cli ares-launch --device <NOME_DA_TV> com.pkplayer.webos -p '{"channelName":"Esporte Total 1","fullscreen":true}'
npx @webos-tools/cli ares-launch --device <NOME_DA_TV> com.pkplayer.webos -p '{"channelId":"xt-12345","fullscreen":true}'

# Abrir direto em Filmes ou Séries
npx @webos-tools/cli ares-launch --device <NOME_DA_TV> com.pkplayer.webos -p '{"mode":"movies"}'
```

Parâmetros suportados: `action` (`"last"`), `channelId` (ou `contentId`), `channelNumber`, `channelName`, `group`, `mode` (`"live" | "movies" | "series"`), `fullscreen` (`true` por padrão ao sintonizar canal), `playlistId`, `streamUrl` (com `title` e `logo` opcionais).

Para testar no navegador local:
```text
http://localhost:5173/?action=last&fullscreen=true
http://localhost:5173/?channelNumber=2&fullscreen=true
```