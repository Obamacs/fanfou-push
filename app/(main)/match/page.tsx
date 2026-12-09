import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/get-current-user";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function MatchPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (!user.isOnboarded) {
    redirect("/onboarding");
  }

  // Query current user's active (non-expired) match
  const now = new Date();
  const matchMember = await db.matchMember.findFirst({
    where: {
      userId: user.id,
      match: {
        OR: [
          { status: "CONFIRMED" },
          { status: "PENDING", expiresAt: { gt: now } },
        ],
      },
    },
    include: {
      match: {
        include: {
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  ageGroup: true,
                  city: true,
                  interests: {
                    include: {
                      interest: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!matchMember) {
    // No active match - show entry point
    return (
      <div className="py-8 px-4">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold mb-2">开始匹配</h1>
            <p className="text-[#B8A099]">
              我们将在你所在城市中，找到与你最合拍的 4-6 位朋友
            </p>
          </div>

          <Card className="mb-6">
            <CardContent className="pt-6">
              <div className="space-y-3">
                <div>
                  <div className="text-sm text-[#B8A099]">你的城市</div>
                  <div className="font-semibold">{user.city}</div>
                </div>
                <div>
                  <div className="text-sm text-[#B8A099]">年龄段</div>
                  <div className="font-semibold">{user.ageGroup}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <form
            action={async () => {
              "use server";
              const { findMatch } = await import("@/lib/match-actions");
              const result = await findMatch();
              if (result.matchId) {
                redirect(`/match/${result.matchId}`);
              }
            }}
          >
            <Button type="submit" className="w-full" size="lg">
              开始匹配
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const match = matchMember.match;
  const currentUserMember = match.members.find(
    (m) => m.userId === user.id
  );
  const confirmedCount = match.members.filter((m) => m.confirmed).length;
  const totalMembers = match.members.length;

  const timeLeft = new Date(match.expiresAt).getTime() - now.getTime();
  const isExpired = timeLeft <= 0;
  const hoursLeft = Math.max(0, Math.floor(timeLeft / (1000 * 60 * 60)));
  const minutesLeft = Math.max(
    0,
    Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60))
  );

  if (match.status === "CONFIRMED") {
    // Show confirmed match with create event button
    return (
      <div className="py-8 px-4">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-3xl font-bold mb-6">匹配已确认！</h1>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {match.members.map((member) => (
              <Card key={member.userId}>
                <CardContent className="pt-6">
                  <div className="flex flex-col items-center text-center">
                    <div className="w-16 h-16 rounded-full bg-[#FFF0F3] flex items-center justify-center text-2xl font-semibold text-[#FF2442] mb-3">
                      {member.user.name.charAt(0)}
                    </div>
                    <h3 className="font-semibold mb-1">{member.user.name}</h3>
                    <p className="text-sm text-[#B8A099] mb-3">
                      {member.user.ageGroup} · {member.user.city}
                    </p>
                    {member.user.interests.length > 0 && (
                      <div className="flex flex-wrap gap-1 justify-center">
                        {member.user.interests.slice(0, 3).map((interest) => (
                          <Badge key={interest.interestId} variant="secondary">
                            {interest.interest.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Link href={`/events/new?matchId=${match.id}`}>
            <Button className="w-full" size="lg">
              基于此次匹配创建活动
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  // Show pending match with confirmation UI
  return (
    <div className="py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold mb-2">
            {isExpired ? "本次匹配已结束" : "你的匹配已就绪！"}
          </h1>
          <p className="text-[#B8A099]">
            {isExpired ? "本次匹配确认时间已过，可重新发起匹配或直接前往活动大厅。" : `${hoursLeft}小时 ${minutesLeft}分钟后过期`}
          </p>
        </div>

        <div className="mb-6 p-4 bg-[#FFF0F3] border border-[#FF2442]/20 rounded-lg">
          <p className="text-[#FF2442]">
            {confirmedCount} / {totalMembers} 人已确认
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          {match.members.map((member) => (
            <Card key={member.userId}>
              <CardContent className="pt-6">
                <div className="flex flex-col items-center text-center">
                  <div className="w-16 h-16 rounded-full bg-[#FFF0F3] flex items-center justify-center text-2xl font-semibold text-[#FF2442] mb-3">
                    {member.user.name.charAt(0)}
                  </div>
                  <h3 className="font-semibold mb-1">{member.user.name}</h3>
                  <p className="text-sm text-[#B8A099] mb-3">
                    {member.user.ageGroup} · {member.user.city}
                  </p>
                  {member.user.interests.length > 0 && (
                    <div className="flex flex-wrap gap-1 justify-center mb-3">
                      {member.user.interests.slice(0, 3).map((interest) => (
                        <Badge key={interest.interestId} variant="secondary">
                          {interest.interest.name}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {member.confirmed && (
                    <Badge className="bg-green-100 text-green-700 border-0">
                      ✓ 已确认
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {!isExpired && !currentUserMember?.confirmed && (
          <form
            action={async () => {
              "use server";
              const { confirmMatch } = await import("@/lib/match-actions");
              const res = await confirmMatch(match.id);
              if (res.success) {
                // Revalidate and redirect
                redirect(`/match/${match.id}`);
              }
            }}
          >
            <Button type="submit" className="w-full" size="lg">
              确认加入
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
