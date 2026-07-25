'use server';

import { sendMagicLinkEmail } from '@/lib/email';

/**
 * 直接发送魔法链接邮件（应用内部调用，无需经过公开 API）
 */
export async function queueMagicLinkEmail(to: string, link: string): Promise<string> {
  const result = await sendMagicLinkEmail(to, link);
  console.log(`[Email] ✅ Magic link email sent to ${to}`);
  return result?.id || `sent-${Date.now()}`;
}
