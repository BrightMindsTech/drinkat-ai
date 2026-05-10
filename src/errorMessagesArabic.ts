/** رسائل عربية واضحة للمستخدم بدون مبالغة. */

/** Use Wi‑Fi style icon for user-facing dialogs when this heuristic matches. */
export function isLikelyNetworkErrorMessage(message: string): boolean {
  return (
    message.includes("الاتصال بالشبكة") ||
    (message.includes("الإنترنت") &&
      (message.includes("المحاولة") || message.includes("تحقق")))
  );
}

export function modelFailureJordanian(ar: unknown): string {
  if (ar instanceof Error) {
    const m = ar.message.toLowerCase();
    if (m.includes("webgpu") || m.includes("gpu") || m.includes("delegat"))
      return "تعذّر تشغيل كشف الوج على كرت الشاشة. جرّبنا الوضع الاحتياطي على المعالج.";
    if (m.includes("network") || m.includes("failed to fetch"))
      return "تعذّر الاتصال بالشبكة. تحقق من الإنترنت وأعد المحاولة.";
    if (m.includes("wasm"))
      return "تعذّر تحميل جزء من البرنامج. حدّث الصفحة وحاول مجدداً.";
    return "حدث خطأ تقني أثناء تحميل كشف الوج. حدّث الصفحة وأعد المحاولة.";
  }
  return "تعذّر تحضير برنامج كشف الوج. انتظر قليلاً ثم حدّث الصفحة.";
}

export function cameraFailureJordanian(ar: unknown): string {
  if (ar instanceof Error) {
    const m = ar.message.toLowerCase();
    if (m.includes("notallowed") || m.includes("permission"))
      return "لم يتم السماح باستخدام الكاميرا. افتح الإعدادات وفعّل الإذن، ثم أعد المحاولة.";
    if (m.includes("notfound") || m.includes("devices"))
      return "لم يتم العثور على كاميرا. تأكّد أن الجهاز يدعم الكاميرا الأمامية.";
    if (m.includes("busy") || m.includes("in use"))
      return "الكاميرا مستخدمة من تطبيق آخر. أغلِقه ثم عد إلى هذه الصفحة.";
    if (
      m.includes("secure context") ||
      m.includes("https") ||
      m.includes("only supported")
    )
      return "الكاميرا تحتاج موقعاً يعمل على اتصال آمن. استخدم النسخة الرسمية للموقع أو شغّله محلياً للتجربة.";
    return "تعذّر تشغيل الكاميرا. جرّب متصفّحاً آخر أو تحقق من الإعدادات.";
  }
  return "تعذّر فتح الكاميرا. راجع الأذونات في إعدادات الجهاز أو المتصفّح.";
}
