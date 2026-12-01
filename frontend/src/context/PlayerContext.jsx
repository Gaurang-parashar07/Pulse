import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, streamUrl } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const PlayerContext = createContext(null);

export function PlayerProvider({ children }) {
  const { user } = useAuth();
  const audioRef = useRef(null);
  const [queue, setQueue] = useState([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [liked, setLiked] = useState(new Set());
  const [playlists, setPlaylists] = useState([]);

  const current = index >= 0 ? queue[index] : null;
  const lastIdRef = useRef(null);

  const refreshLibraryMeta = useCallback(async () => {
    if (!user) {
      setLiked(new Set());
      setPlaylists([]);
      return;
    }
    try {
      const [likedRes, pls] = await Promise.all([api.liked(), api.playlists()]);
      setLiked(new Set((likedRes.tracks || []).map((t) => String(t._id))));
      setPlaylists(pls || []);
    } catch {
      /* ignore */
    }
  }, [user]);

  useEffect(() => {
    refreshLibraryMeta();
  }, [refreshLibraryMeta]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    const url = streamUrl(current);
    if (!url) return;
    if (lastIdRef.current === current._id) return;
    lastIdRef.current = current._id;
    audio.src = url;
    audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    if (user) api.play(current._id).catch(() => {});
  }, [current, user]);

  const [statsTick, setStatsTick] = useState(0);

  // Track listening time while audio is playing (sends heartbeat every 5s)
  useEffect(() => {
    if (!playing || !user || !current) return;
    const interval = setInterval(() => {
      api.sendListeningHeartbeat(5)
        .then(() => setStatsTick((t) => t + 1))
        .catch(() => {});
    }, 5000);
    return () => clearInterval(interval);
  }, [playing, user, current]);

  const playTrack = (track, list = null) => {
    const nextQueue = list && list.length ? list : [track];
    const i = nextQueue.findIndex((t) => String(t._id) === String(track._id));
    setQueue(nextQueue);
    setIndex(i >= 0 ? i : 0);
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (audio.paused) {
      audio.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const next = useCallback(() => {
    if (!queue.length) return;
    setIndex((i) => (i + 1) % queue.length);
  }, [queue.length]);

  const prev = () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    if (!queue.length) return;
    setIndex((i) => (i <= 0 ? queue.length - 1 : i - 1));
  };

  const seek = (ratio) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    audio.currentTime = ratio * duration;
  };

  const toggleLike = async (trackId) => {
    const id = String(trackId);
    const was = liked.has(id);
    setLiked((prev) => {
      const nextSet = new Set(prev);
      if (was) nextSet.delete(id);
      else nextSet.add(id);
      return nextSet;
    });
    try {
      if (was) await api.unlike(id);
      else await api.like(id);
    } catch {
      setLiked((prev) => {
        const nextSet = new Set(prev);
        if (was) nextSet.add(id);
        else nextSet.delete(id);
        return nextSet;
      });
    }
  };

  const addToPlaylist = async (playlistId, trackId) => {
    await api.updatePlaylistTracks(playlistId, { add: [trackId] });
    await refreshLibraryMeta();
  };

  const value = useMemo(
    () => ({
      current,
      queue,
      playing,
      progress,
      duration,
      volume,
      setVolume,
      playTrack,
      toggle,
      next,
      prev,
      seek,
      liked,
      toggleLike,
      playlists,
      addToPlaylist,
      refreshLibraryMeta,
      statsTick,
    }),
    [current, queue, playing, progress, duration, volume, liked, playlists, next, refreshLibraryMeta, statsTick]
  );

  return (
    <PlayerContext.Provider value={value}>
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={next}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}
