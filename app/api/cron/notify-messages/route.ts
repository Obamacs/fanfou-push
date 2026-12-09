import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { sendNewMessageEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

// GitHub Actions 的定时任务可能延迟或漏跑；24 小时窗口提供重试空间，
// 已成功处理的消息由 MessageEmailLog 的唯一约束排除。
const LOOKBACK_MS = 24 * 60 * 60 * 1000;

async function sendInChunks<T>(items: T[], chunkSize: number, worker: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    await Promise.all(chunk.map(worker));
  }
}

export async function GET(request: Request) {
  const unauthorized = assertCronAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const appUrl = (process.env.NEXTAUTH_URL || "https://meal-meet.com").replace(/\/$/, "");
    const lookbackTime = new Date(Date.now() - LOOKBACK_MS);

    // 查询窗口内尚未发过邮件的消息。emailLogs 为空的条件把绝大部分
    // 已处理的消息挡在数据库层，减少无用的往返。
    const newMessages = await db.directMessage.findMany({
      where: {
        createdAt: { gte: lookbackTime },
        emailLogs: { none: {} },
      },
      select: {
        id: true,
        content: true,
        createdAt: true,
        sender: {
          select: {
            id: true,
            name: true,
          },
        },
        receiver: {
          select: {
            id: true,
            email: true,
            name: true,
            notificationSettings: {
              select: {
                emailNewMessage: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    if (newMessages.length === 0) {
      return NextResponse.json({
        success: true,
        emailsSent: 0,
        notificationsCreated: 0,
      });
    }

    // 过滤掉关闭了邮件提醒、或没有邮箱的接收者
    const validMessages = newMessages
      .filter(
        (msg) =>
          Boolean(msg.receiver.email) &&
          msg.receiver.notificationSettings?.emailNewMessage !== false
      )
      .map((msg) => ({
        messageId: msg.id,
        email: msg.receiver.email as string,
        receiverId: msg.receiver.id,
        receiverName: msg.receiver.name,
        senderName: msg.sender.name,
        senderId: msg.sender.id,
        messagePreview: msg.content.substring(0, 100),
        conversationUrl: `${appUrl}/messages/${msg.sender.id}`,
      }));

    const sentMessageIds: string[] = [];
    const skippedCount = { value: 0 };
    const errors: Array<{ messageId: string; error: string }> = [];

    await sendInChunks(validMessages, 5, async (job) => {
      // 先写日志占位再发信：唯一约束让并发的多个实例只有一个能占到，
      // 其余直接跳过。反过来（先发后写）会在并发时重复打扰用户。
      try {
        await db.messageEmailLog.create({
          data: {
            messageId: job.messageId,
            userId: job.receiverId,
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          skippedCount.value++;
          return;
        }
        throw error;
      }

      try {
        await sendNewMessageEmail(
          job.email,
          job.receiverName,
          job.senderName,
          job.messagePreview,
          job.conversationUrl
        );
        sentMessageIds.push(job.messageId);
      } catch (error) {
        // 发送失败则释放占位，交给下一轮重试
        await db.messageEmailLog
          .deleteMany({
            where: { messageId: job.messageId, userId: job.receiverId },
          })
          .catch(() => undefined);

        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error(`Failed to send email for message ${job.messageId}:`, error);
        errors.push({ messageId: job.messageId, error: errorMessage });
      }
    });

    return NextResponse.json({
      success: errors.length === 0,
      emailsSent: sentMessageIds.length,
      totalMessagesProcessed: validMessages.length,
      skippedAsDuplicate: skippedCount.value,
      errors: errors.length > 0 ? errors : undefined,
    }, { status: errors.length > 0 ? 502 : 200 });
  } catch (error) {
    console.error("Error in notify-messages cron:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
