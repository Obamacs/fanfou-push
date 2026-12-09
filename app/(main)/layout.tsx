import { auth } from "@/lib/auth";
import { getCurrentUser } from "@/lib/get-current-user";
import { redirect } from "next/navigation";
import { MainNav } from "@/components/layout/MainNav";

async function AuthenticatedShell() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const user = await getCurrentUser();

  if (!user || user.isBanned || !user.isActive) {
    redirect("/login?error=access_denied");
  }

  if (!user.isOnboarded) {
    redirect("/onboarding");
  }

  const userInitial =
    user.name?.[0]?.toUpperCase() ||
    session.user?.email?.[0]?.toUpperCase() ||
    "饭";

  return (
    <MainNav
      userInitial={userInitial}
      userName={user.name || "饭否用户"}
      userCity={user.city}
    />
  );
}

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-transparent pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <AuthenticatedShell />
      <main>{children}</main>
    </div>
  );
}
