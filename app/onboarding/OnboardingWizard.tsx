"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  OptionGrid,
  OptionButton,
  StepSection,
} from "@/components/onboarding/OnboardingComponents";
import {
  AGE_OPTIONS,
  GENDER_OPTIONS,
  GENDER_LABELS,
  RELATIONSHIP_GOAL_OPTIONS,
  CITY_OPTIONS,
} from "@/lib/onboarding-constants";

interface Interest {
  id: string;
  name: string;
  icon?: string | null;
}

interface Question {
  id: string;
  text: string;
  options: string | null;
}

interface OnboardingState {
  city: string;
  ageGroup: string;
  gender: string;
  selectedInterests: string[];
  relationshipGoal: string;
  answers: Array<{ questionId: string; answer: string }>;
}

interface OnboardingWizardProps {
  interests: Interest[];
  questions: Question[];
  userName: string;
}

const TOTAL_STEPS = 3;

export default function OnboardingWizard({
  interests,
  questions,
  userName,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [stepError, setStepError] = useState("");
  const [state, setState] = useState<OnboardingState>({
    city: "长沙",
    ageGroup: "",
    gender: "",
    selectedInterests: [],
    relationshipGoal: "FRIENDSHIP",
    answers: [],
  });

  const progress = (step / TOTAL_STEPS) * 100;

  const updateState = <K extends keyof OnboardingState>(
    key: K,
    value: OnboardingState[K]
  ) => {
    setState((prev) => ({ ...prev, [key]: value }));
  };

  const handleInterestToggle = (interestId: string) => {
    setState((prev) => ({
      ...prev,
      selectedInterests: prev.selectedInterests.includes(interestId)
        ? prev.selectedInterests.filter((id) => id !== interestId)
        : [...prev.selectedInterests, interestId],
    }));
  };

  const handleQuestionAnswer = (questionId: string, answer: string) => {
    setState((prev) => ({
      ...prev,
      answers: prev.answers.some((a) => a.questionId === questionId)
        ? prev.answers.map((a) =>
            a.questionId === questionId ? { ...a, answer } : a
          )
        : [...prev.answers, { questionId, answer }],
    }));
  };

  const validateCurrentStep = (): string | null => {
    if (step === 1) {
      if (!state.city.trim()) return "请选择或输入你所在的城市";
      if (!state.ageGroup) return "请选择你的年龄段";
      if (!state.gender) return "请选择你的性别";
      return null;
    }
    if (step === 2) {
      if (state.selectedInterests.length < 1) {
        return "至少选择 1 个感兴趣的标签，方便为你匹配同频餐桌";
      }
      return null;
    }
    if (step === 3) {
      if (!state.relationshipGoal) return "请选择你期待的聚餐氛围";
      return null;
    }
    return null;
  };

  const handleSubmit = async () => {
    const err = validateCurrentStep();
    if (err) {
      setStepError(err);
      return;
    }

    setLoading(true);
    setStepError("");
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: state.city.trim(),
          ageGroup: state.ageGroup,
          gender: state.gender,
          relationshipGoal: state.relationshipGoal || "FRIENDSHIP",
          interestIds: state.selectedInterests,
          answers: state.answers,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setStepError(data.error || "引导保存失败，请重试");
        return;
      }

      router.push("/events");
      router.refresh();
    } catch (error) {
      console.error("Onboarding error:", error);
      setStepError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <StepSection
            title="先认识一下你"
            subtitle="只需 30 秒，帮助算法为你匹配最同频的 6 人餐桌"
          >
            <div className="space-y-6">
              <div>
                <Label className="mb-2.5 block text-sm font-semibold text-[#2D2420]">
                  所在城市
                </Label>
                <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {CITY_OPTIONS.map((c) => (
                    <OptionButton
                      key={c}
                      value={c}
                      label={c}
                      isSelected={state.city === c}
                      onClick={(val) => updateState("city", val)}
                      className="py-2 text-xs"
                    />
                  ))}
                </div>
                <Input
                  placeholder="或输入其他城市名"
                  value={state.city}
                  onChange={(e) => updateState("city", e.target.value)}
                  className="border-[#F0E4E0] bg-white text-sm"
                />
              </div>

              <div>
                <Label className="mb-2.5 block text-sm font-semibold text-[#2D2420]">
                  你的年龄段
                </Label>
                <OptionGrid
                  options={AGE_OPTIONS.map((age) => ({ value: age, label: age }))}
                  selectedValue={state.ageGroup}
                  onSelect={(val) => updateState("ageGroup", val)}
                  columns={2}
                />
              </div>

              <div>
                <Label className="mb-2.5 block text-sm font-semibold text-[#2D2420]">
                  你的性别
                </Label>
                <OptionGrid
                  options={GENDER_OPTIONS.map((g) => ({
                    value: g,
                    label: GENDER_LABELS[g],
                  }))}
                  selectedValue={state.gender}
                  onSelect={(val) => updateState("gender", val)}
                  columns={3}
                />
              </div>
            </div>
          </StepSection>
        );

      case 2:
        return (
          <StepSection
            title="选择你的兴趣标签"
            subtitle={`至少选 1 个即可（已选 ${state.selectedInterests.length} 个），后续可在个人中心随时补充`}
          >
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {interests.map((interest) => {
                const selected = state.selectedInterests.includes(interest.id);
                return (
                  <button
                    key={interest.id}
                    type="button"
                    onClick={() => handleInterestToggle(interest.id)}
                    className={`rounded-xl border-2 px-3 py-3 text-sm font-medium transition active:scale-[0.98] ${
                      selected
                        ? "border-[#FF2442] bg-[#FFF0F3] text-[#FF2442]"
                        : "border-[#F0E4E0] bg-white text-[#2D2420] hover:border-[#FF6B35]/35"
                    }`}
                  >
                    {interest.icon ? `${interest.icon} ` : ""}
                    {interest.name}
                  </button>
                );
              })}
            </div>
          </StepSection>
        );

      case 3:
        return (
          <StepSection
            title="你期待怎样的餐桌氛围？"
            subtitle="选完即刻开启同城餐桌（以下口味问题为可选，可随时在个人中心完善）"
          >
            <div className="space-y-5">
              <div className="space-y-2.5">
                {RELATIONSHIP_GOAL_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => updateState("relationshipGoal", option.value)}
                    className={`w-full rounded-xl border-2 p-4 text-left transition ${
                      state.relationshipGoal === option.value
                        ? "border-[#FF2442] bg-[#FFF0F3]"
                        : "border-[#F0E4E0] bg-white hover:border-[#FF6B35]/30"
                    }`}
                  >
                    <div className="font-semibold text-[#2D2420]">
                      {option.label}
                    </div>
                    <div className="mt-0.5 text-xs text-[#8f7772]">
                      {option.desc}
                    </div>
                  </button>
                ))}
              </div>

              {questions.length > 0 && (
                <div className="space-y-4 border-t border-[#F0E4E0] pt-4">
                  <p className="text-xs font-semibold text-[#9d8580]">
                    可选：补充口味与聚餐习惯（跳过也可以完成）
                  </p>
                  {questions.slice(0, 3).map((question) => {
                    let options: string[] = [];
                    if (question.options) {
                      try {
                        const parsed = JSON.parse(question.options);
                        options = Array.isArray(parsed) ? parsed : [];
                      } catch {
                        options = [];
                      }
                    }
                    const currentAnswer = state.answers.find(
                      (a) => a.questionId === question.id
                    )?.answer;

                    return (
                      <div
                        key={question.id}
                        className="space-y-2.5 rounded-xl border border-[#F0E4E0]/80 bg-[#FFFAF8] p-4"
                      >
                        <Label className="block text-sm font-semibold text-[#2D2420]">
                          {question.text}
                        </Label>
                        <div className="flex flex-wrap gap-2">
                          {options.map((option) => {
                            const isSelected = currentAnswer === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                onClick={() =>
                                  handleQuestionAnswer(question.id, option)
                                }
                                className={`rounded-full border px-3 py-1.5 text-xs transition ${
                                  isSelected
                                    ? "border-[#FF2442] bg-[#FF2442] font-semibold text-white"
                                    : "border-[#E8D8D1] bg-white text-[#4A3D39] hover:border-[#FF2442]/40"
                                }`}
                              >
                                {option}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </StepSection>
        );

      default:
        return null;
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbf7f4] p-4">
      <Card className="w-full max-w-2xl rounded-2xl border-[#ece0d9] bg-white shadow-[0_24px_64px_rgba(38,24,20,0.08)]">
        <div className="p-6 sm:p-8">
          <div className="mb-7">
            <div className="mb-2 flex items-center justify-between">
              <h1 className="font-editorial text-2xl font-bold text-[#2D2420]">
                欢迎来到饭否，{userName || "新朋友"}！
              </h1>
              <span className="rounded-full bg-[#FFF0F3] px-3 py-1 text-xs font-semibold text-[#FF2442]">
                第 {step} / {TOTAL_STEPS} 步
              </span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>

          {renderStepContent()}

          {stepError && (
            <div className="mt-5 rounded-xl border border-[#FF2442]/20 bg-[#FFF0F3] p-3 text-center text-sm text-[#FF2442]">
              {stepError}
            </div>
          )}

          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={() => {
                setStepError("");
                setStep(Math.max(1, step - 1));
              }}
              disabled={step === 1 || loading}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-[#E7D8D0] bg-white px-4 text-sm font-medium text-[#2D2420] transition-colors hover:bg-[#FFF5F3] disabled:pointer-events-none disabled:opacity-45"
            >
              上一步
            </button>
            <button
              type="button"
              onClick={() => {
                const err = validateCurrentStep();
                if (err) {
                  setStepError(err);
                  return;
                }
                setStepError("");
                if (step === TOTAL_STEPS) {
                  void handleSubmit();
                } else {
                  setStep(step + 1);
                }
              }}
              disabled={loading}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[#FF2442] px-4 text-sm font-semibold text-white shadow-md transition-all hover:bg-[#e11c38] active:scale-[0.98] disabled:opacity-60"
            >
              {step === TOTAL_STEPS
                ? loading
                  ? "保存中..."
                  : "完成并挑选本周餐桌"
                : "下一步"}
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}
