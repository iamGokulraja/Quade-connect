const PREFIX = "quade-daily-quote-popup:";

export function dailyQuotePopupKey(employeeId, quoteDate) {
  return `${PREFIX}${employeeId}:${quoteDate}`;
}

export function clearDailyQuotePopupFlags(employeeId) {
  try {
    const keys = Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index)).filter(Boolean);
    keys.filter((key) => key.startsWith(`${PREFIX}${employeeId}:`)).forEach((key) => sessionStorage.removeItem(key));
  } catch { /* Session storage may be unavailable; the popup can still work for this visit. */ }
}

export function clearAllDailyQuotePopupFlags() {
  try {
    const keys = Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index)).filter(Boolean);
    keys.filter((key) => key.startsWith(PREFIX)).forEach((key) => sessionStorage.removeItem(key));
  } catch { /* Ignore storage restrictions. */ }
}
