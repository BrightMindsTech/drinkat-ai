import * as faceapi from "face-api.js";
import type { FaceApiSingleFace } from "./faceSignatureFaceApi";

/**
 * Model weight files are **not** bundled in the npm package; they ship from the GitHub repo.
 * `cdn.jsdelivr.net/npm/face-api.js/.../weights` 404s — use jsDelivr's GitHub mirror instead.
 */
export const FACE_API_WEIGHTS_URI =
  "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@v0.22.2/weights";

const FACE_API_WEIGHTS_URI_FALLBACK =
  "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights";

const FACE_API_WEIGHTS_URI_RAW_FALLBACK =
  "https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function loadFaceApiModelsFromUri(uri: string): Promise<void> {
  await faceapi.nets.tinyFaceDetector.loadFromUri(uri);
  await faceapi.nets.faceLandmark68Net.loadFromUri(uri);
  await faceapi.nets.faceExpressionNet.loadFromUri(uri);
}

/**
 * Loads weights with retries and a CDN fallback — transient CDN/network blips
 * are common on first launch.
 */
export async function loadFaceApiModels(): Promise<void> {
  const uris = [
    FACE_API_WEIGHTS_URI,
    FACE_API_WEIGHTS_URI_FALLBACK,
    FACE_API_WEIGHTS_URI_RAW_FALLBACK,
  ];
  let lastErr: unknown;
  for (const uri of uris) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await loadFaceApiModelsFromUri(uri);
        return;
      } catch (e) {
        lastErr = e;
        if (attempt < 2) {
          await sleep(350 + attempt * 400);
        }
      }
    }
  }
  throw lastErr;
}

export async function detectSingleFaceExpressions(
  video: HTMLVideoElement,
): Promise<FaceApiSingleFace> {
  return faceapi
    .detectSingleFace(
      video,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: 416,
        scoreThreshold: 0.5,
      }),
    )
    .withFaceLandmarks()
    .withFaceExpressions()
    .run();
}
