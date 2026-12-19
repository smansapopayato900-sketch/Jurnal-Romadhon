export interface Point {
  x: number;
  y: number;
}

function perpendicularDistance(pt: Point, lineStart: Point, lineEnd: Point): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  if (dx === 0 && dy === 0) {
    return Math.hypot(pt.x - lineStart.x, pt.y - lineStart.y);
  }
  const t = ((pt.x - lineStart.x) * dx + (pt.y - lineStart.y) * dy) / (dx * dx + dy * dy);
  const projX = lineStart.x + t * dx;
  const projY = lineStart.y + t * dy;
  return Math.hypot(pt.x - projX, pt.y - projY);
}

export function simplifyStrokePoints(points: Point[], tolerance = 1.8): Point[] {
  if (points.length <= 2) return points;

  let maxDistance = 0;
  let index = 0;
  const end = points.length - 1;

  for (let i = 1; i < end; i++) {
    const dist = perpendicularDistance(points[i], points[0], points[end]);
    if (dist > maxDistance) {
      index = i;
      maxDistance = dist;
    }
  }

  if (maxDistance > tolerance) {
    const left = simplifyStrokePoints(points.slice(0, index + 1), tolerance);
    const right = simplifyStrokePoints(points.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }

  return [points[0], points[end]];
}

const MAX_SVG_PATH_BYTES = 2000;

export function strokesToSvgPath(strokes: Point[][], width: number, height: number): string {
  const normalizedScaleX = width > 0 ? 300 / width : 1;
  const normalizedScaleY = height > 0 ? 120 / height : 1;

  const buildPath = (tolerance: number): string => {
    const segments: string[] = [];
    for (const rawStroke of strokes) {
      if (rawStroke.length === 0) continue;
      const simplified = simplifyStrokePoints(rawStroke, tolerance);
      const commands = simplified.map((pt, idx) => {
        const x = Math.round(pt.x * normalizedScaleX * 10) / 10;
        const y = Math.round(pt.y * normalizedScaleY * 10) / 10;
        return `${idx === 0 ? 'M' : 'L'}${x} ${y}`;
      });
      if (commands.length === 1) {
        const x = Math.round(simplified[0].x * normalizedScaleX * 10) / 10;
        const y = Math.round(simplified[0].y * normalizedScaleY * 10) / 10;
        commands.push(`L${(x + 0.5).toFixed(1)} ${y}`);
      }
      segments.push(commands.join(' '));
    }
    return segments.join(' ');
  };

  let tolerance = 1.6;
  let path = buildPath(tolerance);
  while (path.length > MAX_SVG_PATH_BYTES && tolerance < 8) {
    tolerance += 1.2;
    path = buildPath(tolerance);
  }
  return path.slice(0, MAX_SVG_PATH_BYTES);
}

export function isValidSvgSignaturePath(path: string | null | undefined): boolean {
  if (!path) return false;
  return /^M[\d.\-\sL]+$/.test(path.trim()) && path.trim().length >= 5;
}
