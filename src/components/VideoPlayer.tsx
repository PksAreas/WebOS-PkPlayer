import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { Channel } from '../types/iptv';
import { isWebOS } from '../utils/webos';

export interface StreamMeta {
  width: number;
  height: number;
  engine: 'Native' | 'HLS.js' | 'MPEG-TS';
}

interface VideoPlayerProps {
  channel: Channel | null;
  preferNativeHlsOnWebOS: boolean;
  muted: boolean;
  paused: boolean;
  onStreamMeta?: (meta: StreamMeta | null) => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  channel,
  preferNativeHlsOnWebOS,
  muted,
  paused,
  onStreamMeta,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const mpegtsRef = useRef<mpegts.Player | null>(null);

  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [retrySeed, setRetrySeed] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
  }, [muted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) return;
    if (paused) {
      video.pause();
    } else if (video.paused && status === 'playing') {
      video.play().catch(() => {});
    }
  }, [paused, channel, status]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const cleanup = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (mpegtsRef.current) {
        try {
          mpegtsRef.current.pause();
          mpegtsRef.current.unload();
          mpegtsRef.current.detachMediaElement();
          mpegtsRef.current.destroy();
        } catch {
          // Ignora erro de teardown
        }
        mpegtsRef.current = null;
      }
      video.removeAttribute('src');
      video.load();
    };

    if (!channel) {
      cleanup();
      setStatus('idle');
      setErrorMsg('');
      onStreamMeta?.(null);
      return cleanup;
    }

    cleanup();
    setStatus('loading');
    setErrorMsg('');
    onStreamMeta?.(null);

    const url = channel.url;
    const lowerUrl = url.toLowerCase();
    const isTs = channel.streamType === 'ts' || lowerUrl.endsWith('.ts') || lowerUrl.includes('.ts?');
    const isHls =
      channel.streamType === 'hls' ||
      lowerUrl.includes('.m3u8') ||
      (!isTs && channel.streamType !== 'mp4' && !lowerUrl.endsWith('.mp4'));

    let engine: StreamMeta['engine'] = 'Native';

    const reportMeta = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        onStreamMeta?.({
          width: video.videoWidth,
          height: video.videoHeight,
          engine,
        });
      }
    };

    const handlePlaying = () => {
      setStatus('playing');
      reportMeta();
    };

    const handleWaiting = () => {
      setStatus((prev) => (prev === 'error' ? prev : 'loading'));
    };

    const handleLoadedMeta = () => {
      reportMeta();
    };

    const handleNativeError = () => {
      setStatus('error');
      setErrorMsg('Não foi possível reproduzir este stream. Verifique a URL ou tente outro canal.');
    };

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('loadedmetadata', handleLoadedMeta);
    video.addEventListener('error', handleNativeError);

    const startPlayback = () => {
      if (!paused) {
        video.play().catch(() => {
          // Alguns navegadores desktop bloqueiam autoplay com áudio na primeira interação
          video.muted = true;
          video.play().catch(() => {});
        });
      }
    };

    if (isTs && mpegts.isSupported()) {
      engine = 'MPEG-TS';
      const player = mpegts.createPlayer(
        {
          type: 'mpegts',
          isLive: true,
          url,
        },
        {
          enableWorker: true,
          liveBufferLatencyChasing: true,
          liveBufferLatencyMaxLatency: 3.5,
          liveBufferLatencyMinRemain: 0.8,
        },
      );
      mpegtsRef.current = player;
      player.attachMediaElement(video);
      player.load();
      player.on(mpegts.Events.ERROR, (_type, details) => {
        setStatus('error');
        setErrorMsg(`Erro no stream MPEG-TS (${String(details)}).`);
      });
      startPlayback();
    } else if (
      isHls &&
      !(isWebOS() && preferNativeHlsOnWebOS && video.canPlayType('application/vnd.apple.mpegurl')) &&
      Hls.isSupported()
    ) {
      engine = 'HLS.js';
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        maxBufferLength: 30,
        liveSyncDurationCount: 3,
      });
      hlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        startPlayback();
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          setStatus('error');
          setErrorMsg(`Falha ao carregar stream HLS (${data.details}).`);
          hls.destroy();
        }
      });
    } else {
      engine = 'Native';
      video.src = url;
      startPlayback();
    }

    return () => {
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('loadedmetadata', handleLoadedMeta);
      video.removeEventListener('error', handleNativeError);
      cleanup();
    };
  }, [channel?.id, channel?.url, preferNativeHlsOnWebOS, retrySeed]);

  return (
    <div className="video-player-root">
      <video ref={videoRef} className="video-element" playsInline autoPlay />

      {!channel && (
        <div className="video-overlay-state">
          <span>Selecione um canal para assistir</span>
        </div>
      )}

      {channel && status === 'loading' && (
        <div className="video-overlay-state">
          <Loader2 className="spin-icon" size={38} />
          <span>Conectando a {channel.name}...</span>
        </div>
      )}

      {channel && status === 'error' && (
        <div className="video-overlay-state is-error">
          <AlertTriangle size={38} />
          <p>{errorMsg}</p>
          <button
            type="button"
            className="retry-btn"
            onClick={() => setRetrySeed((n) => n + 1)}
          >
            <RefreshCw size={16} />
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  );
};
