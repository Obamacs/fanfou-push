export const BUDGET_REFERENCE_PRICES: Record<string, number> = {
  "经济实惠 (￥50-100/人)": 75,
  "中端品质 (￥100-200/人)": 150,
  "轻奢小资 (￥200-350/人)": 275,
  "高端奢华 (￥350+/人)": 400,
};

export function computeBasePlatformFee(
  estimatedSpend: string | null | undefined,
  serviceFeeRate: number
): number {
  const refSpend = estimatedSpend || "中端品质 (￥100-200/人)";
  const refPrice = BUDGET_REFERENCE_PRICES[refSpend] || 150;
  return Math.max(0, Math.round(refPrice * (serviceFeeRate / 100)));
}

/**
 * Detects empty URLs or known AI-generated placeholder filenames that cannot be scanned by WeChat/Alipay.
 */
export function isLikelyPlaceholderQrUrl(url: string | null | undefined): boolean {
  const clean = (url || "").trim();
  if (!clean) return true;
  if (/chatgpt-image/i.test(clean)) return true;
  if (/placeholder|sample-qr|demo-qr/i.test(clean)) return true;
  return false;
}

export function getQrReadinessStatus(params: {
  wechatQRCodeUrl?: string | null;
  alipayQRCodeUrl?: string | null;
}) {
  const wechatConfigured = Boolean(params.wechatQRCodeUrl?.trim());
  const alipayConfigured = Boolean(params.alipayQRCodeUrl?.trim());
  const wechatPlaceholder = isLikelyPlaceholderQrUrl(params.wechatQRCodeUrl);
  const alipayPlaceholder = isLikelyPlaceholderQrUrl(params.alipayQRCodeUrl);

  return {
    wechatReady: wechatConfigured && !wechatPlaceholder,
    alipayReady: alipayConfigured && !alipayPlaceholder,
    wechatPlaceholder: wechatConfigured && wechatPlaceholder,
    alipayPlaceholder: alipayConfigured && alipayPlaceholder,
    anyReady:
      (wechatConfigured && !wechatPlaceholder) ||
      (alipayConfigured && !alipayPlaceholder),
  };
}
