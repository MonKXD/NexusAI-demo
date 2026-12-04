// Subtle hexagon-cube background that fades diagonally. Pure decoration (aria-hidden).
const R = 24;
const W = Math.sqrt(3) * R;

function hexPath(cx: number, cy: number): string {
  const p = [0, 1, 2, 3, 4, 5].map((k) => {
    const a = ((-90 + 60 * k) * Math.PI) / 180;
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)] as const;
  });
  const outline = 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
  const spokes = [1, 3, 5].map((k) => `M${cx.toFixed(1)} ${cy.toFixed(1)}L${p[k][0].toFixed(1)} ${p[k][1].toFixed(1)}`).join('');
  return outline + spokes;
}

const TILE = [hexPath(0, 0), hexPath(W, 0), hexPath(0, 3 * R), hexPath(W, 3 * R), hexPath(W / 2, 1.5 * R)].join('');

export function Lattice() {
  return (
    <div className="lattice" aria-hidden="true" data-testid="lattice">
      <svg width="100%" height="100%">
        <defs>
          <pattern id="hex" width={W} height={3 * R} patternUnits="userSpaceOnUse">
            <path d={TILE} fill="none" stroke="var(--lattice-line)" strokeWidth="1.2" strokeLinejoin="round" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hex)" />
      </svg>
    </div>
  );
}
