import type { SVGProps } from "react";
import { isLikelyNetworkErrorMessage } from "./errorMessagesArabic";

type ScannerErrorModalProps = {
  message: string;
  onRetry: () => void;
  onReturnToLock: () => void;
};

function SvgWifi(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={56}
      height={56}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      <path d="M8 38h32" opacity={0.9} />
      <path d="M12 30c8-10 16-10 24 0" />
      <path d="M16 23c8-9 14-9 22 2" opacity={0.95} />
      <path d="M20 16c8-8 13-8 21 5" opacity={0.9} />
    </svg>
  );
}

function SvgAlert(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={52}
      height={52}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      aria-hidden
      {...props}
    >
      <path d="M24 34v.02M24 26V14M10 41L24 9l14 32H10z" />
    </svg>
  );
}

export function ScannerErrorModal({
  message,
  onRetry,
  onReturnToLock,
}: ScannerErrorModalProps) {
  const showWifi = isLikelyNetworkErrorMessage(message);

  return (
    <div
      className="scanner-error-modal-backdrop"
      role="presentation"
      aria-hidden={false}
    >
      <div
        className="scanner-error-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="scanner-error-modal-title"
        aria-describedby="scanner-error-modal-desc"
      >
        <div className={`scanner-error-modal-icon scanner-error-modal-icon-${showWifi ? "wifi" : "alert"}`}>
          {showWifi ? (
            <SvgWifi className="scanner-error-svg" />
          ) : (
            <SvgAlert className="scanner-error-svg" />
          )}
        </div>
        <h2 id="scanner-error-modal-title" className="scanner-error-modal-title">
          {showWifi ? "لم نستطِع تحميل المكوّنات" : "تنبيه"}
        </h2>
        <p id="scanner-error-modal-desc" className="scanner-error-modal-text">
          {message}
        </p>
        <div className="scanner-error-modal-actions">
          <button type="button" className="btn-modal-primary" onClick={onRetry}>
            إعادة المحاولة
          </button>
          <button type="button" className="btn-modal-secondary" onClick={onReturnToLock}>
            العودة لشاشة القفل
          </button>
        </div>
      </div>
    </div>
  );
}
