import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { combineFaceWeatherTime } from "./menu";
import {
  ammanHour,
  fetchJordanWeather,
  formatAmmanTime,
  type JordanWeatherSnapshot,
} from "./weather";
import { detectSingleFaceExpressions, loadFaceApiModels } from "./faceApiModels";
import { buildFaceSignatureFromFaceApi } from "./faceSignatureFaceApi";
import { SPLASH_IDLE_MESSAGES, SPLASH_IDLE_MESSAGE_MS } from "./splashIdleMessages";
import { shortExpressionQuipFromFaceApi } from "./faceVibe";
import { cameraFailureJordanian, modelFailureJordanian } from "./errorMessagesArabic";
import { ScannerErrorModal } from "./ScannerErrorModal";
import "./App.css";

const HOLD_MS = 3000;
/** After a suggestion is shown, return to lock screen unless the user closes sooner. */
const RESULT_AUTO_CLOSE_MS = 30000;
export function App() {
  const shellRef = useRef<HTMLDivElement>(null);
  /** Curtain lift in px; underneath (scanner) is revealed as lift increases */
  const [curtainLiftPx, setCurtainLiftPx] = useState(0);
  const curtainLiftPxRef = useRef(0);
  const [viewportH, setViewportH] = useState(
    typeof window !== "undefined" ? window.innerHeight : 600,
  );
  /** Dragging disables CSS transition */
  const [curtainDragging, setCurtainDragging] = useState(false);
  const curtainPointerRef = useRef<{
    id: number;
    y0: number;
    lift0: number;
  } | null>(null);
  const curtainDragStartedOn = useRef<EventTarget | null>(null);

  /** Camera runs only once the splash curtain has cleared (lifted aside). */
  const [scannerUnlocked, setScannerUnlocked] = useState(false);
  const canScan = scannerUnlocked;

  const [modelError, setModelError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scannerSetupRetryNonce, setScannerSetupRetryNonce] = useState(0);
  const [modelReady, setModelReady] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [isMatching, setIsMatching] = useState(false);

  const [resultPayload, setResultPayload] = useState<{
    menuName: string;
    menuTagline: string;
    menuDescription: string;
    menuImageUrl: string;
    category: string;
    menuPriceJod?: number;
    faceQuip: string;
    weather: JordanWeatherSnapshot;
    timeLabel: string;
  } | null>(null);

  /** Seconds until auto-return to lock while a result is visible; null when not counting. */
  const [resultCloseSecondsLeft, setResultCloseSecondsLeft] = useState<number | null>(
    null,
  );
  /** Rotating hints on lock screen only */
  const [splashIdleIndex, setSplashIdleIndex] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const faceSinceRef = useRef<number | null>(null);
  const capturingRef = useRef(false);
  /** Avoid NodeJS.Timeout vs DOM timer ID mismatch when @types/node is present */
  const resultAutoCloseTimerRef = useRef<number | null>(null);
  const resultCountdownIntervalRef = useRef<number | null>(null);

  const clearResultAutoCloseTimers = useCallback(() => {
    if (resultAutoCloseTimerRef.current !== null) {
      clearTimeout(resultAutoCloseTimerRef.current);
      resultAutoCloseTimerRef.current = null;
    }
    if (resultCountdownIntervalRef.current !== null) {
      clearInterval(resultCountdownIntervalRef.current);
      resultCountdownIntervalRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const v = videoRef.current;
    if (v) v.srcObject = null;
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  const goSplash = useCallback(() => {
    clearResultAutoCloseTimers();
    setResultCloseSecondsLeft(null);
    capturingRef.current = false;
    faceSinceRef.current = null;
    setHoldProgress(0);
    setIsMatching(false);
    setModelError(null);
    setCameraError(null);
    setResultPayload(null);
    setModelReady(false);
    stopLoop();
    stopCamera();
    curtainLiftPxRef.current = 0;
    setCurtainLiftPx(0);
    setScannerUnlocked(false);
    setSplashIdleIndex(0);
    setScannerSetupRetryNonce(0);
  }, [clearResultAutoCloseTimers, stopCamera, stopLoop]);

  const retryScannerSetup = useCallback(() => {
    setScannerSetupRetryNonce((n) => n + 1);
  }, []);

  const goSplashRef = useRef(goSplash);
  goSplashRef.current = goSplash;

  useEffect(() => {
    curtainLiftPxRef.current = curtainLiftPx;
  }, [curtainLiftPx]);

  const scannerUnlockedRef = useRef(scannerUnlocked);
  scannerUnlockedRef.current = scannerUnlocked;

  useEffect(() => {
    if (scannerUnlocked) return;
    const id = window.setInterval(() => {
      setSplashIdleIndex((i) => (i + 1) % SPLASH_IDLE_MESSAGES.length);
    }, SPLASH_IDLE_MESSAGE_MS);
    return () => window.clearInterval(id);
  }, [scannerUnlocked]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const h = shell.getBoundingClientRect().height;
      setViewportH(h);
      if (scannerUnlockedRef.current) {
        curtainLiftPxRef.current = h;
        setCurtainLiftPx(h);
      } else {
        setCurtainLiftPx((prev) => Math.min(prev, h));
      }
    });
    ro.observe(shell);
    const h0 = shell.getBoundingClientRect().height;
    setViewportH(h0);
    return () => ro.disconnect();
  }, []);

  const clampLift = useCallback(
    (px: number) => Math.max(0, Math.min(px, viewportH)),
    [viewportH],
  );

  const finishCurtainOpen = useCallback(() => {
    if (scannerUnlockedRef.current) return;
    const h = shellRef.current?.getBoundingClientRect().height ?? viewportH;
    curtainLiftPxRef.current = h;
    setCurtainLiftPx(h);
    setScannerUnlocked(true);
  }, [viewportH]);

  const onCurtainPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (scannerUnlocked) return;
      curtainDragStartedOn.current = e.target;
      curtainPointerRef.current = {
        id: e.pointerId,
        y0: e.clientY,
        lift0: curtainLiftPxRef.current,
      };
      setCurtainDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    },
    [scannerUnlocked],
  );

  const onCurtainPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const p = curtainPointerRef.current;
      if (!p || p.id !== e.pointerId || scannerUnlocked) return;
      const deltaUp = p.y0 - e.clientY;
      const next = clampLift(p.lift0 + deltaUp);
      curtainLiftPxRef.current = next;
      setCurtainLiftPx(next);
    },
    [clampLift, scannerUnlocked],
  );

  const onCurtainPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const p = curtainPointerRef.current;
      if (!p || p.id !== e.pointerId) return;
      curtainPointerRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setCurtainDragging(false);

      if (scannerUnlocked) return;

      const lift = curtainLiftPxRef.current;
      const threshold = viewportH * 0.2;
      const dragUp = p.y0 - e.clientY;

      const startedOnHandle =
        curtainDragStartedOn.current instanceof Element &&
        typeof curtainDragStartedOn.current.closest === "function" &&
        Boolean(curtainDragStartedOn.current.closest(".swipe-zone"));

      curtainDragStartedOn.current = null;

      if (lift >= threshold || lift >= viewportH - 2) {
        finishCurtainOpen();
        return;
      }

      if (startedOnHandle && Math.abs(dragUp) < 14) {
        finishCurtainOpen();
        return;
      }

      curtainLiftPxRef.current = 0;
      setCurtainLiftPx(0);
    },
    [finishCurtainOpen, scannerUnlocked, viewportH],
  );

  const onCurtainPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      curtainPointerRef.current = null;
      curtainDragStartedOn.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      setCurtainDragging(false);
      if (!scannerUnlocked && curtainLiftPxRef.current < viewportH * 0.2) {
        curtainLiftPxRef.current = 0;
        setCurtainLiftPx(0);
      }
    },
    [scannerUnlocked, viewportH],
  );

  const scanAgain = useCallback(() => {
    clearResultAutoCloseTimers();
    setResultCloseSecondsLeft(null);
    capturingRef.current = false;
    faceSinceRef.current = null;
    setHoldProgress(0);
    setIsMatching(false);
    setResultPayload(null);
    setModelError(null);
  }, [clearResultAutoCloseTimers]);

  useEffect(() => {
    clearResultAutoCloseTimers();
    if (!resultPayload || !scannerUnlocked) {
      setResultCloseSecondsLeft(null);
      return;
    }

    setResultCloseSecondsLeft(Math.ceil(RESULT_AUTO_CLOSE_MS / 1000));

    resultAutoCloseTimerRef.current = window.setTimeout(() => {
      resultAutoCloseTimerRef.current = null;
      goSplashRef.current();
    }, RESULT_AUTO_CLOSE_MS);

    resultCountdownIntervalRef.current = window.setInterval(() => {
      setResultCloseSecondsLeft((s) =>
        s === null ? null : Math.max(0, s - 1),
      );
    }, 1000);

    return () => {
      clearResultAutoCloseTimers();
    };
  }, [clearResultAutoCloseTimers, resultPayload, scannerUnlocked]);

  useEffect(() => {
    if (!canScan) {
      stopLoop();
      faceSinceRef.current = null;
      setHoldProgress(0);
      capturingRef.current = false;
      setIsMatching(false);
      stopCamera();
      setModelReady(false);
      setModelError(null);
      setCameraError(null);
      return;
    }

    let cancelled = false;
    capturingRef.current = false;
    faceSinceRef.current = null;
    setHoldProgress(0);
    setModelError(null);
    setCameraError(null);
    setModelReady(false);

    const video = videoRef.current;
    if (!video) return;

    void (async () => {
      try {
        await loadFaceApiModels();
        if (cancelled) return;
        setModelReady(true);
      } catch (eFinal) {
        if (!cancelled) setModelError(modelFailureJordanian(eFinal));
      }
    })();

    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        video.srcObject = stream;
        await video.play();
      } catch (e) {
        if (!cancelled) setCameraError(cameraFailureJordanian(e));
      }
    })();

    return () => {
      cancelled = true;
      stopLoop();
      stopCamera();
    };
  }, [canScan, stopCamera, stopLoop, scannerSetupRetryNonce]);

  useEffect(() => {
    if (!canScan || !modelReady || cameraError || resultPayload !== null) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let busy = false;

    const reschedule = () => {
      if (cancelled || capturingRef.current) return;
      rafRef.current = requestAnimationFrame(tickLoop);
    };

    const tickLoop = () => {
      if (cancelled || capturingRef.current) return;
      if (video.readyState < 2) {
        reschedule();
        return;
      }
      if (busy) {
        reschedule();
        return;
      }
      busy = true;

      void detectSingleFaceExpressions(video)
        .then((det) => {
          busy = false;
          if (cancelled) return;

          const hasFace = det !== undefined;
          const now = performance.now();

          const continuePolling = () => {
            reschedule();
          };

          if (!hasFace) {
            faceSinceRef.current = null;
            setHoldProgress(0);
            continuePolling();
            return;
          }

          if (faceSinceRef.current === null) faceSinceRef.current = now;
          const faceStart = faceSinceRef.current;
          if (faceStart === null) {
            continuePolling();
            return;
          }
          const held = now - faceStart;
          setHoldProgress(Math.min(1, held / HOLD_MS));

          if (held < HOLD_MS) {
            continuePolling();
            return;
          }

          if (!det) {
            faceSinceRef.current = null;
            setHoldProgress(0);
            continuePolling();
            return;
          }

          capturingRef.current = true;
          stopLoop();
          const sig = buildFaceSignatureFromFaceApi(
            det,
            video.videoWidth,
            video.videoHeight,
          );
          const faceQuip = shortExpressionQuipFromFaceApi(det.expressions);
          setIsMatching(true);
          void (async () => {
            try {
              const weather = await fetchJordanWeather();
              const hour = ammanHour();
              const item = combineFaceWeatherTime({
                faceSignature: sig,
                temperatureC: weather.temperatureC,
                weatherCode: weather.weatherCode,
                hourAmman: hour,
              });
              setResultPayload({
                menuName: item.name,
                menuTagline: item.tagline,
                menuDescription: item.description,
                menuImageUrl: item.imageUrl,
                category: item.category,
                menuPriceJod: item.priceJod,
                faceQuip,
                weather,
                timeLabel: formatAmmanTime(),
              });
            } catch (e) {
              const msg =
                e instanceof Error
                  ? e.message
                  : "حدث خطأ أثناء جلب الطقس. حاول مجدداً بعد قليل.";
              setModelError(msg);
              capturingRef.current = false;
              faceSinceRef.current = null;
              setHoldProgress(0);
              rafRef.current = requestAnimationFrame(tickLoop);
            } finally {
              setIsMatching(false);
            }
          })();
        })
        .catch(() => {
          busy = false;
          if (!cancelled && !capturingRef.current) reschedule();
        });
    };

    rafRef.current = requestAnimationFrame(tickLoop);
    return () => {
      cancelled = true;
      stopLoop();
    };
  }, [canScan, modelReady, cameraError, resultPayload, stopLoop]);

  const scannerSetupErrorMessage = useMemo(() => {
    if (!modelError && !cameraError) return "";
    if (modelError && cameraError) return `${modelError}\n\n${cameraError}`;
    return modelError ?? cameraError ?? "";
  }, [cameraError, modelError]);

  const faceHoldSecondsLeft = useMemo(() => {
    if (resultPayload || isMatching) return null;
    if (holdProgress <= 0 || holdProgress >= 1) return null;
    return Math.max(1, Math.ceil((HOLD_MS * (1 - holdProgress)) / 1000));
  }, [holdProgress, isMatching, resultPayload]);

  return (
    <div className="app">
      <div ref={shellRef} className="shell">
        <section
          className="page page-scanner viewport-fill page-underlay"
          aria-label="مسح الوجه والنتيجة"
          aria-hidden={!scannerUnlocked}
        >
          <div className="split-layout">
            <aside className="split-left">
              <div className="result-panel-inner">
                <span className="result-badge brand-latin" dir="ltr" lang="en">
                  DrinkatAI
                </span>

                {!resultPayload && !isMatching && (
                  <div className="result-placeholder">
                    <p className="result-placeholder-lead">
                      هنا يظهر اقتراح المشروب مع الوقت (توقيت عمّان) ووصف مختصر للطقس.
                    </p>
                    <p className="result-placeholder-hint">
                      في الجانب الآخر تظهر الكاميرا: ضع وجهك داخل الإطار وابقَ ثابتاً لمدة 3
                      ثوانٍ حتى يكتمل الشريط.
                    </p>
                  </div>
                )}

                {isMatching && (
                  <div className="result-loading">
                    <p className="result-loading-title">جارٍ جلب الطقس وإعداد الاقتراح…</p>
                    <p className="result-loading-sub">الوقت محسوب لتوقيت عمّان.</p>
                  </div>
                )}

                {resultPayload && (
                  <article className="result-card">
                    <div className="result-hero">
                      <img
                        src={resultPayload.menuImageUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        width={960}
                        height={960}
                      />
                    </div>
                    <div className="result-card-inner">
                      {resultPayload.faceQuip.trim() !== "" && (
                        <p className="result-face-quip">{resultPayload.faceQuip}</p>
                      )}
                      <p className="result-kicker">المقترح اليوم 👇</p>
                      <h2 className="result-title">{resultPayload.menuName}</h2>
                      <p className="result-tagline">{resultPayload.menuTagline}</p>
                      {resultPayload.menuDescription !== resultPayload.menuTagline && (
                        <p className="result-desc">{resultPayload.menuDescription}</p>
                      )}
                      <ul className="result-meta-strip" aria-label="تفاصيل إضافية">
                        {typeof resultPayload.menuPriceJod === "number" &&
                          resultPayload.menuPriceJod > 0 && (
                            <li className="result-meta-chip">
                              حوالي {resultPayload.menuPriceJod} د.أ — وفق أسعار المنصّة وقت تحديث
                              القائمة
                            </li>
                          )}
                        <li className="result-meta-chip">{resultPayload.category}</li>
                        <li className="result-meta-chip">{resultPayload.timeLabel}</li>
                        <li className="result-meta-chip result-meta-chip-wide">
                          نحو {Math.round(resultPayload.weather.temperatureC)} درجة مئوية —{" "}
                          {resultPayload.weather.label}
                        </li>
                      </ul>
                      {typeof resultCloseSecondsLeft === "number" && (
                        <p
                          className="result-auto-close-hint"
                          role="status"
                          aria-live="polite"
                          aria-atomic="true"
                        >
                          العودة التلقائية لشاشة القفل خلال{" "}
                          <span className="result-auto-close-num">
                            {resultCloseSecondsLeft}
                          </span>{" "}
                          ثانية
                        </p>
                      )}
                      <div className="result-actions">
                        <button type="button" className="btn-secondary" onClick={scanAgain}>
                          مسح جديد
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={goSplash}
                          aria-label="إنهاء الآن والعودة لشاشة القفل دون انتظار العد التنازلي"
                        >
                          إنهاء الآن والعودة للقفل
                        </button>
                      </div>
                    </div>
                  </article>
                )}
              </div>
            </aside>

            <div className="split-right">
              <header className="scanner-head">
                <h1>الكاميرا</h1>
                <p>
                  وجّه الكاميرا نحو وجهك، وانتظر حتى يمتلئ الشريط (3 ثوانٍ). يظهر الاقتراح في
                  اللوحة المجاورة بعد اكتمال القياس.
                </p>
              </header>
              <div className="video-wrap">
                <video ref={videoRef} playsInline muted autoPlay />
                <div className="scanner-frame" />
                {faceHoldSecondsLeft !== null && (
                  <div
                    className="face-hold-timer"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    aria-label={`العد التنازلي للمسح: ${faceHoldSecondsLeft} ${
                      faceHoldSecondsLeft === 1 ? "ثانية" : "ثوانٍ"
                    } متبقية`}
                  >
                    <span className="face-hold-timer-num">{faceHoldSecondsLeft}</span>
                  </div>
                )}
              </div>
              <footer className="scanner-foot">
                <div className="hold-bar" aria-hidden="true">
                  <div
                    className="hold-bar-fill"
                    style={{
                      inlineSize: `${holdProgress * 100}%`,
                    }}
                  />
                </div>
                <p className="hold-label">
                  {resultPayload
                    ? "للمحاولة مجدداً استخدم زر «مسح جديد» في اللوحة المجاورة."
                    : !modelReady && !modelError && !cameraError
                      ? "جاري تحضير مسح الوج…"
                      : modelError || cameraError
                        ? "راجع النافذة المنبثقة لمزيد من التفاصيل وخيارات إعادة المحاولة."
                        : isMatching
                          ? "جارٍ جلب بيانات الطقس وتوليد الاقتراح…"
                          : "ابقَ أمام الكاميرا حتى يمتلئ الشريط خلال ثلاث ثوانٍ."}
                </p>
              </footer>
            </div>
          </div>
        </section>

        <section
          className={
            "page page-splash splash-curtain viewport-fill" +
            (scannerUnlocked ? " splash-curtain--dismissed" : "") +
            (curtainDragging ? " splash-curtain--dragging" : "")
          }
          style={{ transform: `translateY(${-curtainLiftPx}px)` }}
          aria-label="الصفحة الرئيسية، DrinkatAI"
          aria-hidden={scannerUnlocked}
          onPointerDown={onCurtainPointerDown}
          onPointerMove={onCurtainPointerMove}
          onPointerUp={onCurtainPointerUp}
          onPointerCancel={onCurtainPointerCancel}
        >
          <img
            className="splash-logo"
            src="/logo.png"
            alt="شعار الماركة"
            draggable={false}
          />
          <h1 className="splash-title brand-latin" dir="ltr" lang="en">
            DrinkatAI
          </h1>
          {!scannerUnlocked && (
            <div className="splash-idle-slot" aria-live="polite" aria-atomic="true">
              <p key={splashIdleIndex} className="splash-idle-msg">
                {SPLASH_IDLE_MESSAGES[splashIdleIndex]}
              </p>
            </div>
          )}
          <button
            type="button"
            className="swipe-zone"
            onClick={finishCurtainOpen}
            aria-label="البدء: كشف الشاشة والانتقال للكاميرا"
          >
            <div className="swipe-chevron" aria-hidden="true">
              <span />
              <span />
            </div>
            <p className="swipe-label">اسحب للأعلى لكشف الشاشة، أو اضغط للبدء</p>
          </button>
        </section>
      </div>
      {canScan && scannerSetupErrorMessage !== "" && (
        <ScannerErrorModal
          message={scannerSetupErrorMessage}
          onRetry={retryScannerSetup}
          onReturnToLock={goSplash}
        />
      )}
    </div>
  );
}
