const TOKEN_KEY = 'pulse_token';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, { method = 'GET', body, auth = true, headers = {}, signal } = {}) {
  const opts = { method, headers: { ...headers }, signal };
  if (auth) {
    const token = getToken();
    if (token) opts.headers.Authorization = `Bearer ${token}`;
  }
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  let res;
  try {
    res = await fetch(url, opts);
  } catch (fetchErr) {
    if (fetchErr.name === 'AbortError') {
      throw fetchErr;
    }
    throw fetchErr;
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text || 'unexpected response' };
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/api/auth/me'),

  tracks: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') q.set(k, v);
    });
    const qs = q.toString();
    return request(`/api/music/tracks${qs ? `?${qs}` : ''}`, { auth: false });
  },
  myTracks: () => request('/api/music/my-tracks'),
  track: (id) => request(`/api/music/tracks/${id}`, { auth: false }),
  uploadTrack: (form) => request('/api/music/tracks', { method: 'POST', body: form }),
  deleteTrack: (id) => request(`/api/music/tracks/${id}`, { method: 'DELETE' }),

  follow: (userId) => request(`/api/social/follow/${userId}`, { method: 'POST' }),
  unfollow: (userId) => request(`/api/social/follow/${userId}`, { method: 'DELETE' }),
  mutuals: () => request('/api/social/mutuals'),
  socialCounts: (userId) => request(`/api/social/users/${userId}/counts`),

  profileMe: () => request('/api/profile/me'),
  updateProfile: (payload) => request('/api/profile/me', { method: 'PUT', body: payload }),
  profile: (userId) => request(`/api/profile/${userId}`),
  liked: () => request('/api/profile/me/liked'),
  like: (trackId) => request(`/api/profile/likes/${trackId}`, { method: 'POST' }),
  unlike: (trackId) => request(`/api/profile/likes/${trackId}`, { method: 'DELETE' }),
  playlists: () => request('/api/profile/playlists'),
  createPlaylist: (payload) => request('/api/profile/playlists', { method: 'POST', body: payload }),
  playlist: (id) => request(`/api/profile/playlists/${id}`),
  updatePlaylistTracks: (id, payload) =>
    request(`/api/profile/playlists/${id}/tracks`, { method: 'PUT', body: payload }),
  deletePlaylist: (id) => request(`/api/profile/playlists/${id}`, { method: 'DELETE' }),

  play: (trackId) => request('/api/playback/play', { method: 'POST', body: { trackId } }),

  activityMutuals: () => request('/api/activity/mutuals'),
  history: () => request('/api/activity/history/me'),

  // Analytics Service (Listening Time)
  sendListeningHeartbeat: (seconds) =>
    request('/api/analytics/heartbeat', { method: 'POST', body: { seconds } }),
  getListeningStats: (period = 'this_month') =>
    request(`/api/analytics/stats?period=${period}`),

  // Search Service (Spotify-style Search & Autocomplete)
  searchSuggestions: (q, signal) =>
    request(`/api/search/suggestions?q=${encodeURIComponent(q || '')}`, { auth: false, signal }),
  searchSongs: ({ q, page = 1, limit = 20 } = {}, signal) =>
    request(`/api/search/songs?q=${encodeURIComponent(q || '')}&page=${page}&limit=${limit}`, { auth: false, signal }),
  searchArtists: ({ q, page = 1, limit = 20 } = {}, signal) =>
    request(`/api/search/artists?q=${encodeURIComponent(q || '')}&page=${page}&limit=${limit}`, { auth: false, signal }),
  searchAlbums: ({ q, page = 1, limit = 20 } = {}, signal) =>
    request(`/api/search/albums?q=${encodeURIComponent(q || '')}&page=${page}&limit=${limit}`, { auth: false, signal }),
  searchDiscover: (signal) =>
    request('/api/search/discover', { auth: false, signal }),
};

export function streamUrl(track) {
  if (!track) return '';
  if (track.streamUrl) {
    return track.streamUrl.startsWith('/') ? `${API_BASE}${track.streamUrl}` : track.streamUrl;
  }
  if (track.file) return `${API_BASE}/api/music/stream/${track.file}`;
  return '';
}
