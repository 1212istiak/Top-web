import { useEffect, useMemo, type CSSProperties } from "react";
import { createPortal } from "react-dom";

export type Shatter = {
  /** where the pop-up was on screen */
  left: number;
  top: number;
  width: number;
  height: number;
  /** point of impact, measured from the pop-up's top left corner */
  x: number;
  y: number;
  image: string | null;
};

type Point = [number, number];
const DURATION = 750;

// Cracks run from the impact point to the edge, crossed by two uneven rings, so
// the pieces fit together exactly: small near the hit, large further away.
function makeShards({ width: w, height: h, x, y }: Shatter) {
  const edge: Point[] = [];
  const corners: Point[] = [[0, 0], [w, 0], [w, h], [0, h]];
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % 4];
    const steps = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 150));
    for (let s = 0; s < steps; s++) {
      const t = s === 0 ? 0 : (s + (Math.random() - 0.5) * 0.6) / steps;
      edge.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  });
  const ring = (at: number) =>
    edge.map(([px, py]): Point => {
      const t = at * (0.75 + Math.random() * 0.5);
      return [x + (px - x) * t, y + (py - y) * t];
    });
  const inner = ring(0.2);
  const outer = ring(0.55);

  return edge.flatMap((_, i) => {
    const j = (i + 1) % edge.length;
    const pieces: Point[][] = [
      [[x, y], inner[i], inner[j]],
      [inner[i], outer[i], outer[j], inner[j]],
      [outer[i], edge[i], edge[j], outer[j]],
    ];
    return pieces.map((points) => {
      const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
      const cy = points.reduce((sum, p) => sum + p[1], 0) / points.length;
      const distance = Math.hypot(cx - x, cy - y) || 1;
      const push = 30 + Math.random() * 90;
      return {
        points: points.map((p) => p.join(",")).join(" "),
        dx: ((cx - x) / distance) * push,
        dy: ((cy - y) / distance) * push,
        fall: window.innerHeight * (0.3 + Math.random() * 0.45),
        turn: (Math.random() - 0.5) * 140,
        delay: Math.min(110, distance * 0.14),
        shade: Math.random() * 0.22,
      };
    });
  });
}

/** The pop-up breaking like glass. Draws on top of the page and removes itself. */
export function GlassShatter({ shatter, onDone }: { shatter: Shatter; onDone: () => void }) {
  const shards = useMemo(() => makeShards(shatter), [shatter]);

  useEffect(() => {
    const timer = setTimeout(onDone, DURATION + 150);
    return () => clearTimeout(timer);
  }, [shatter, onDone]);

  const { left, top, width, height, image } = shatter;
  return createPortal(
    <svg
      aria-hidden="true"
      data-glass-shatter
      width={width}
      height={height}
      style={{ position: "fixed", left, top, zIndex: 100, overflow: "visible", pointerEvents: "none" }}
    >
      <defs>
        <pattern id="glass-picture" patternUnits="userSpaceOnUse" width={width} height={height}>
          <rect width={width} height={height} fill="#0b1522" />
          {image && <image href={image} width={width} height={height} preserveAspectRatio="xMidYMid slice" opacity="0.8" />}
        </pattern>
      </defs>
      {shards.map((s, i) => (
        <g
          key={i}
          className="glass-shard"
          style={
            {
              "--dx": `${s.dx}px`,
              "--dy": `${s.dy}px`,
              "--fall": `${s.fall}px`,
              "--turn": `${s.turn}deg`,
              animationDelay: `${s.delay}ms`,
              animationDuration: `${DURATION - s.delay}ms`,
            } as CSSProperties
          }
        >
          <polygon points={s.points} fill="url(#glass-picture)" />
          <polygon points={s.points} fill="#bfefff" fillOpacity={s.shade} stroke="rgba(255,255,255,0.7)" strokeWidth="1" />
        </g>
      ))}
    </svg>,
    document.body,
  );
}
