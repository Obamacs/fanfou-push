/**
 * 事件状态工具函数
 */

import { EventStatus } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * 计算事件应该有的状态（保留已取消状态）
 */
export function calculateEventStatus(
  eventDate: Date,
  currentStatus?: EventStatus
): EventStatus {
  if (currentStatus === EventStatus.CANCELLED) {
    return EventStatus.CANCELLED;
  }

  const now = new Date();
  const timeDiff = now.getTime() - eventDate.getTime();
  const hoursDiff = timeDiff / (1000 * 60 * 60);

  if (hoursDiff > 3) {
    return EventStatus.COMPLETED;
  }
  if (hoursDiff > -3) {
    return EventStatus.ONGOING;
  }
  return EventStatus.UPCOMING;
}

/**
 * 更新单个事件的状态（如果需要）
 * 返回更新后的状态
 */
export async function ensureEventStatusUpdated(eventId: string): Promise<string> {
  try {
    const event = await db.event.findUnique({
      where: { id: eventId },
      select: { date: true, status: true },
    });

    if (!event) {
      console.warn(`[EventStatus] Event ${eventId} not found`);
      return "UNKNOWN";
    }

    const calculatedStatus = calculateEventStatus(event.date, event.status);

    if (calculatedStatus !== event.status) {
      await db.event.update({
        where: { id: eventId },
        data: { status: calculatedStatus },
      });
    }

    return calculatedStatus;
  } catch (error) {
    console.error(`[EventStatus] Error updating event ${eventId}:`, error);
    return "UNKNOWN";
  }
}

/**
 * 批量更新所有需要更新的事件状态（使用 2 次批处理 updateMany，避免 N+1 查询）
 */
export async function batchUpdateEventStatuses(): Promise<{ total: number; updated: number }> {
  try {
    const now = Date.now();
    const threeHoursAgo = new Date(now - 3 * 60 * 60 * 1000);
    const threeHoursAhead = new Date(now + 3 * 60 * 60 * 1000);

    const [completedRes, ongoingRes] = await Promise.all([
      db.event.updateMany({
        where: {
          status: { in: [EventStatus.UPCOMING, EventStatus.ONGOING] },
          date: { lt: threeHoursAgo },
        },
        data: { status: EventStatus.COMPLETED },
      }),
      db.event.updateMany({
        where: {
          status: EventStatus.UPCOMING,
          date: { gte: threeHoursAgo, lt: threeHoursAhead },
        },
        data: { status: EventStatus.ONGOING },
      }),
    ]);

    const updated = completedRes.count + ongoingRes.count;
    return { total: updated, updated };
  } catch (error) {
    console.error("[EventStatus] Error batch updating event statuses:", error);
    return { total: 0, updated: 0 };
  }
}
