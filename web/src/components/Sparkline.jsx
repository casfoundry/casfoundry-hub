import React from 'react';

export default function Sparkline({ data = [0, 0, 0, 0, 0, 0, 0], color = '#10b981' }) {
  const vals = Array.isArray(data) && data.length > 1 ? data : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(...vals, 1);
  const w = 84;
  const h = 24;
  const pad = 2;

  const pts = vals.map((v, i) => {
    const x = pad + (i / (vals.length - 1)) * (w - pad * 2);
    const y = h - pad - (v / max) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const area = `${pad},${h - pad} ${pts.join(' ')} ${w - pad},${h - pad}`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polygon points={area} fill={color} fillOpacity="0.12" />
      <polyline fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" points={pts.join(' ')} />
    </svg>
  );
}
