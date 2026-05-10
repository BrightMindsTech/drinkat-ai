import type { FaceExpressions } from "face-api.js";

/** Short Arabic caption from Face-API probs; lines open with «شكلك» (you look…) */
export function shortExpressionQuipFromFaceApi(exp: FaceExpressions | undefined): string {
  if (!exp) return "";
  const ranked = exp.asSortedArray();
  const top = ranked[0];
  /** Require a clear dominant class so labels match what the net actually saw */
  if (!top || top.probability < 0.45) return "شكلك رايق وعادي.";

  switch (top.expression) {
    case "happy":
      return "شكلك مبسوط بزيادة اليوم";
    case "surprised":
      return "شكلك متفاجئ ومندهش؟";
    case "sad":
      return "شكلك شوي مضايِق أو دايخ؟";
    case "angry":
      return "شكلك متضايِق أو زعلان؟";
    case "fearful":
      return "شكلك متوتر أو مش مرتاح؟";
    case "disgusted":
      return "شكلك مش رايق؛ الكاميرا مزعجة؟";
    case "neutral":
    default:
      return "شكلك رايق وهادي ومروّق.";
  }
}
