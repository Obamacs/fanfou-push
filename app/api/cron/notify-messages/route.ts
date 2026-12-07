import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { sendNewMessageEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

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
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    // 查询过去 10 分钟内的新消息
    const newMessages = await db.directMessage.findMany({
      where: {
        createdAt: { gte: tenMinutesAgo },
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

    // 过滤需要发送邮件的消息
    const messagesToNotify = await Promise.all(
      newMessages.map(async (msg) => {
        // 检查是否已经发送过邮件
        const existingLog = await db.messageEmailLog.findUnique({
          where: {
            messageId_userId: {
              messageId: msg.id,
              userId: msg.receiver.id,
            },
          },
        });

        if (existingLog) {
          return null; // 已发送，跳过
        }

        // 检查接收者是否启用了邮件通知
        const emailEnabled = msg.receiver.notificationSettings?.emailNewMessage !== false;

        if (!emailEnabled || !msg.receiver.email) {
          return null;
        }

        return {
          messageId: msg.id,
          email: msg.receiver.email,
          receiverId: msg.receiver.id,
          receiverName: msg.receiver.name,
          senderName: msg.sender.name,
          senderId: msg.sender.id,
          messagePreview: msg.content.substring(0, 100),
          conversationUrl: `${appUrl}/messages/${msg.sender.id}`,
        };
      })
    );

    const validMessages = messagesToNotify.filter(
      (msg): msg is NonNullable<typeof msg> => msg !== null
    );

    // 批量发送邮件
    const sentMessageIds: string[] = [];
    const errors: Array<{ messageId: string; error: string }> = [];

    await sendInChunks(validMessages, 5, async (job) => {
      try {
        await sendNewMessageEmail(
          job.email,
          job.receiverName,
          job.senderName,
          job.messagePreview,
          job.conversationUrl
        );

        // 创建邮件日志记录（防止重复发送）
        await db.messageEmailLog.create({
          data: {
            messageId: job.messageId,
            userId: job.receiverId,
          },
        });

        sentMessageIds.push(job.messageId);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error(`Failed to send email for message ${job.messageId}:`, error);
        errors.push({ messageId: job.messageId, error: errorMessage });
      }
    });

    // 创建应用内通知（仅对成功发送邮件的消息）
    const notificationJobs = validMessages
      .filter((msg) => sentMessageIds.includes(msg.messageId))
      .map((msg) => ({
        userId: msg.receiverId,
        type: "NEW_MESSAGE" as const,
        title: `${msg.senderName} 发来新消息`,
        content: msg.messagePreview,
        link: `/messages/${msg.senderId}`,
        dataJson: {
          senderId: msg.senderId,
          messageId: msg.messageId,
        },
      }));

    if (notificationJobs.length > 0) {
      await db.notification.createMany({
        data: notificationJobs,
      });
    }

    return NextResponse.json({
      success: errors.length === 0,
      emailsSent: sentMessageIds.length,
      notificationsCreated: notificationJobs.length,
      totalMessagesProcessed: validMessages.length,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error("Error in notify-messages cron:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
