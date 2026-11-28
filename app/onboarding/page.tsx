import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/get-current-user";
import { getCachedOnboardingMeta } from "@/lib/cached-queries";
import OnboardingWizard from "./OnboardingWizard";

export default async function OnboardingPage(
  props: { searchParams?: Promise<{ edit?: string }> }
) {
  const [searchParams, user, meta] = await Promise.all([
    props.searchParams,
    getCurrentUser(),
    getCachedOnboardingMeta(),
  ]);

  if (!user) {
    redirect("/login");
  }

  if (user.isBanned || !user.isActive) {
    redirect("/login?error=access_denied");
  }

  const isEditMode = searchParams?.edit === "true";
  if (user.isOnboarded && !isEditMode) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <OnboardingWizard
        interests={meta.interests}
        questions={meta.questions}
        userName={user.name || ""}
      />
    </div>
  );
}
