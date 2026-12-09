import { requireAuth } from "@/lib/api-helpers";
import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";
import {
  AGE_OPTIONS,
  GENDER_OPTIONS,
  RELATIONSHIP_GOAL_OPTIONS,
  HABIT_OPTIONS,
  CHILDREN_OPTIONS,
} from "@/lib/onboarding-constants";

function isSafeImageUrl(url: string): boolean {
  return (
    url.startsWith("https://") ||
    url.startsWith("/api/supabase/") ||
    url.startsWith("/")
  );
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.error) return authResult.error;
    const userId = authResult.userId;

    const {
      ageGroup,
      gender,
      relationshipGoal,
      smokingHabit,
      drinkingHabit,
      wantsChildren,
      avatar,
      city,
      interestIds,
      answers,
      refundMethod,
      refundAccount,
      refundRealName,
    } = await req.json();

    const resolvedGoal = relationshipGoal || "FRIENDSHIP";

    if (!ageGroup || !gender || !city || !interestIds || interestIds.length === 0) {
      return NextResponse.json({ error: "请填写城市、年龄段、性别并至少选择 1 个兴趣标签" }, { status: 400 });
    }

    if (
      !Array.isArray(interestIds) ||
      interestIds.length > 50 ||
      !interestIds.every((id) => typeof id === "string" && id.length > 0)
    ) {
      return NextResponse.json({ error: "兴趣标签格式无效" }, { status: 400 });
    }

    if (
      answers !== undefined &&
      (!Array.isArray(answers) ||
        answers.length > 50 ||
        !answers.every(
          (a) =>
            a &&
            typeof a.questionId === "string" &&
            a.questionId.length > 0 &&
            typeof a.answer === "string"
        ))
    ) {
      return NextResponse.json({ error: "问卷答案格式无效" }, { status: 400 });
    }

    if (!AGE_OPTIONS.includes(ageGroup)) {
      return NextResponse.json({ error: "年龄组无效" }, { status: 400 });
    }
    if (!GENDER_OPTIONS.includes(gender)) {
      return NextResponse.json({ error: "性别选择无效" }, { status: 400 });
    }
    const validGoals = RELATIONSHIP_GOAL_OPTIONS.map((o) => o.value);
    if (!validGoals.includes(resolvedGoal)) {
      return NextResponse.json({ error: "交友目标无效" }, { status: 400 });
    }
    if (smokingHabit && !HABIT_OPTIONS.includes(smokingHabit)) {
      return NextResponse.json({ error: "吸烟习惯选择无效" }, { status: 400 });
    }
    if (drinkingHabit && !HABIT_OPTIONS.includes(drinkingHabit)) {
      return NextResponse.json({ error: "饮酒习惯选择无效" }, { status: 400 });
    }
    const validChildren = CHILDREN_OPTIONS.map((o) => o.value);
    if (wantsChildren && !validChildren.includes(wantsChildren)) {
      return NextResponse.json({ error: "生育意愿无效" }, { status: 400 });
    }
    if (typeof city !== "string" || city.trim().length === 0 || city.trim().length > 50) {
      return NextResponse.json({ error: "请选择或输入有效城市" }, { status: 400 });
    }

    if (avatar !== undefined && avatar !== null && avatar !== "") {
      if (typeof avatar !== "string" || avatar.length > 1000 || !isSafeImageUrl(avatar)) {
        return NextResponse.json({ error: "头像地址无效" }, { status: 400 });
      }
    }

    if (refundMethod && refundMethod !== "WECHAT" && refundMethod !== "ALIPAY") {
      return NextResponse.json({ error: "退款方式无效" }, { status: 400 });
    }
    if (refundAccount && (typeof refundAccount !== "string" || refundAccount.length > 1000)) {
      return NextResponse.json({ error: "退款账号格式无效" }, { status: 400 });
    }
    if (refundRealName && (typeof refundRealName !== "string" || refundRealName.length > 50)) {
      return NextResponse.json({ error: "真实姓名格式无效" }, { status: 400 });
    }

    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          ageGroup,
          gender,
          relationshipGoal: resolvedGoal,
          ...(smokingHabit ? { smokingHabit } : {}),
          ...(drinkingHabit ? { drinkingHabit } : {}),
          ...(wantsChildren ? { wantsChildren } : {}),
          ...(avatar !== undefined ? { avatarUrl: avatar || null } : {}),
          city: city.trim(),
          isOnboarded: true,
          ...(refundMethod !== undefined ? { refundMethod: refundMethod || null } : {}),
          ...(refundAccount !== undefined
            ? { refundAccount: refundAccount ? String(refundAccount).trim() : null }
            : {}),
          ...(refundRealName !== undefined
            ? { refundRealName: refundRealName ? String(refundRealName).trim() : null }
            : {}),
        },
      });

      await tx.userInterest.deleteMany({ where: { userId } });
      await tx.userInterest.createMany({
        data: interestIds.map((interestId: string) => ({
          userId,
          interestId,
        })),
        skipDuplicates: true,
      });

      if (answers && answers.length > 0) {
        await tx.questionnaireAnswer.deleteMany({ where: { userId } });
        await tx.questionnaireAnswer.createMany({
          data: answers.map((item: { questionId: string; answer: string }) => ({
            userId,
            questionId: item.questionId,
            answer: item.answer,
          })),
          skipDuplicates: true,
        });
      }
    });

    return NextResponse.json(
      { message: "引导完成，欢迎加入饭否！" },
      { status: 200 }
    );
  } catch (error) {
    console.error("Onboarding error:", error);
    return NextResponse.json(
      { error: "引导保存失败，请重试" },
      { status: 500 }
    );
  }
}
