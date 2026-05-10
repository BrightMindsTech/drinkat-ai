import type { FaceExpressions } from "face-api.js";

/** Result of `.detectSingleFace(...).withFaceLandmarks().withFaceExpressions().run()` */
export type FaceApiSingleFace =
  | (Readonly<{
      detection: { box: { x: number; y: number; width: number; height: number } };
      landmarks: { positions: { x: number; y: number }[] };
      expressions: FaceExpressions;
    }> &
      Record<string, unknown>)
  | undefined;

export function buildFaceSignatureFromFaceApi(
  det: FaceApiSingleFace,
  vw: number,
  vh: number,
): string {
  if (!det?.detection || vw <= 0 || vh <= 0) return "لم-يُكتشف-وجه-واضح";
  const { x, y, width, height } = det.detection.box;
  const parts: string[] = [
    "fa",
    (x / vw).toFixed(4),
    (y / vh).toFixed(4),
    (width / vw).toFixed(4),
    (height / vh).toFixed(4),
  ];
  const pos = det.landmarks?.positions ?? [];
  const step = Math.max(1, Math.floor(pos.length / 28));
  for (let i = 0; i < pos.length; i += step) {
    const p = pos[i]!;
    parts.push(`${(p.x / vw).toFixed(3)}:${(p.y / vh).toFixed(3)}`);
  }
  const ex = det.expressions;
  parts.push(
    `neutral=${ex.neutral.toFixed(3)}`,
    `happy=${ex.happy.toFixed(3)}`,
    `sad=${ex.sad.toFixed(3)}`,
    `angry=${ex.angry.toFixed(3)}`,
    `fear=${ex.fearful.toFixed(3)}`,
    `disgusted=${ex.disgusted.toFixed(3)}`,
    `surprised=${ex.surprised.toFixed(3)}`,
  );
  return parts.join("|");
}
