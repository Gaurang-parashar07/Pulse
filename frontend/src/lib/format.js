export function coverStyle(seed = '') {
  const hues = [262, 168, 210, 32, 12, 300];
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h + seed.charCodeAt(i) * 17) % 360;
  const a = hues[h % hues.length];
  return {
    background: `linear-gradient(145deg, hsl(${a} 80% 68%), hsl(${(a + 40) % 360} 70% 48%))`,
  };
}

export function initials(text = '') {
  return (text.trim()[0] || 'P').toUpperCase();
}

export function fmtTime(sec = 0) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function fmtBytes(n = 0) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function fmtDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleString();
}
