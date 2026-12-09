import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { AdminNavLinks } from "./AdminNavLinks";

async function AdminNavbar() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "ADMIN") {
    redirect("/admin-login");
  }

  const admin = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, isBanned: true, isActive: true },
  });

  if (!admin || admin.role !== "ADMIN" || admin.isBanned || !admin.isActive) {
    redirect("/admin-login");
  }

  return <AdminNavLinks adminEmail={session.user?.email} />;
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#0F0A09] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
      <AdminNavbar />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        {children}
      </main>
    </div>
  );
}
