export interface Candidate {
  id: string;
  ageGroup?: string | null;
  gender?: string | null;
  relationshipGoal?: string | null;
  smokingHabit?: string | null;
  drinkingHabit?: string | null;
  wantsChildren?: string | null;
  interests: { interest: { id: string; name: string } }[];
  answers: { questionId: string; answer: string }[];
  score?: number;
}

export function buildAnswerMap(
  answers?: { questionId: string; answer: string }[] | null
): Map<string, string> {
  const map = new Map<string, string>();
  if (answers && Array.isArray(answers)) {
    for (const a of answers) {
      map.set(a.questionId, a.answer);
    }
  }
  return map;
}

const ACTIVITY_INTEREST_MAP: Record<string, string[]> = {
  "吃饭": ["美食", "烹饪"],
  "运动": ["运动", "健身", "户外"],
  "看电影": ["电影"],
  "看展览": ["艺术", "摄影"],
  "唱歌": ["音乐"],
  "旅行": ["旅行", "户外"],
  "读书": ["读书"],
  "茶艺": ["茶艺"],
  "棋牌": ["棋牌"],
  "舞蹈": ["舞蹈"],
  "游戏": ["游戏"],
  "摄影": ["摄影"],
  "手工": ["手工"],
  "冥想": ["冥想"],
};

function calculateActivityInterestScore(
  candidate: Candidate,
  activityType: string
): number {
  const relevantInterests = ACTIVITY_INTEREST_MAP[activityType] || [];
  if (relevantInterests.length === 0) return 50;

  const candidateInterestNames = candidate.interests.map((i) => i.interest.name);
  const matchedInterests = candidateInterestNames.filter((name) =>
    relevantInterests.includes(name)
  ).length;

  return matchedInterests > 0 ? 80 + matchedInterests * 10 : 30;
}

function calculateRelationshipGoalScore(
  user: Candidate,
  candidate: Candidate
): number {
  const u = user.relationshipGoal;
  const c = candidate.relationshipGoal;
  if (!u || !c) return 0;
  if (u === c && u === "SERIOUS") return 35;
  if (u === c && u === "OPEN") return 25;
  if ((u === "SERIOUS" && c === "OPEN") || (u === "OPEN" && c === "SERIOUS"))
    return 15;
  if (u === c && u === "FRIENDSHIP") return 20;
  return 10;
}

function calculateLifestyleScore(
  user: Candidate,
  candidate: Candidate
): number {
  const habitScore = (a?: string | null, b?: string | null): number => {
    if (!a || !b) return 3;
    if (a === b) return 5;
    const levels = ["NEVER", "OCCASIONALLY", "REGULARLY"];
    const diff = Math.abs(levels.indexOf(a) - levels.indexOf(b));
    return diff === 1 ? 2 : 0;
  };
  const childScore = (a?: string | null, b?: string | null): number => {
    if (!a || !b) return 3;
    if (a === b) return 5;
    if (a === "OPEN" || b === "OPEN") return 3;
    return 0;
  };
  return (
    habitScore(user.smokingHabit, candidate.smokingHabit) +
    habitScore(user.drinkingHabit, candidate.drinkingHabit) +
    childScore(user.wantsChildren, candidate.wantsChildren)
  );
}

function calculateAgeScore(user: Candidate, candidate: Candidate): number {
  const ageOrder = ["18-25", "26-35", "36-45", "46+"];
  const u = user.ageGroup;
  const c = candidate.ageGroup;
  if (!u || !c) return 10;

  const uIdx = ageOrder.indexOf(u);
  const cIdx = ageOrder.indexOf(c);
  if (uIdx === -1 || cIdx === -1) return 10;

  const diff = Math.abs(uIdx - cIdx);
  if (diff === 0) return 20;
  if (diff === 1) return 10;
  if (diff === 2) return 2;
  return 0;
}

function calculateCuisineScore(
  candidateAnswerMap: Map<string, string>,
  userAnswerMap: Map<string, string>
): number {
  const userCuisine = userAnswerMap.get("q-cuisine-1");
  const candidateCuisine = candidateAnswerMap.get("q-cuisine-1");

  if (!userCuisine || !candidateCuisine) return 0;
  if (userCuisine === candidateCuisine) return 15;
  return 5;
}

function calculateTasteScore(
  candidateAnswerMap: Map<string, string>,
  userAnswerMap: Map<string, string>
): number {
  const userTaste = userAnswerMap.get("q-taste-1");
  const candidateTaste = candidateAnswerMap.get("q-taste-1");

  if (!userTaste || !candidateTaste) return 0;
  if (userTaste === candidateTaste) return 12;

  const tasteOrder = ["清淡", "微辣", "中辣", "重口味", "无辣不欢"];
  const userIdx = tasteOrder.indexOf(userTaste);
  const candidateIdx = tasteOrder.indexOf(candidateTaste);

  if (userIdx !== -1 && candidateIdx !== -1) {
    const diff = Math.abs(userIdx - candidateIdx);
    return diff === 1 ? 8 : 3;
  }
  return 3;
}

function calculateDietScore(
  candidateAnswerMap: Map<string, string>,
  userAnswerMap: Map<string, string>
): number {
  const userDiet = userAnswerMap.get("q-diet-1");
  const candidateDiet = candidateAnswerMap.get("q-diet-1");

  if (!userDiet || !candidateDiet) return 0;
  if (userDiet === candidateDiet) return 10;
  if (userDiet === "无禁忌" || candidateDiet === "无禁忌") return 6;
  return 2;
}

function calculateBudgetScore(): number {
  return 10;
}

export function calculateActivityScore(
  user: Candidate,
  candidate: Candidate,
  activityType: string,
  precomputedUserAnswers?: Map<string, string>
): number {
  const activityInterestScore = calculateActivityInterestScore(candidate, activityType);
  const weightedActivity = (activityInterestScore / 100) * 20;
  const weightedAge = calculateAgeScore(user, candidate);
  const goalScore = calculateRelationshipGoalScore(user, candidate);
  const weightedGoal = (goalScore / 35) * 15;
  const weightedLifestyle = calculateLifestyleScore(user, candidate);

  const userAnswerMap = precomputedUserAnswers ?? buildAnswerMap(user.answers);
  const candidateAnswerMap = buildAnswerMap(candidate.answers);

  const cuisineScore = calculateCuisineScore(candidateAnswerMap, userAnswerMap);
  const tasteScore = calculateTasteScore(candidateAnswerMap, userAnswerMap);
  const dietScore = calculateDietScore(candidateAnswerMap, userAnswerMap);
  const budgetScore = calculateBudgetScore();
  const foodScore = cuisineScore + tasteScore + dietScore + budgetScore;
  const weightedFood = (foodScore / 47) * 30;

  const score = weightedActivity + weightedAge + weightedGoal + weightedLifestyle + weightedFood;
  return Math.min(100, Math.max(0, score));
}

export function selectBalancedGroup(
  currentUser: Candidate,
  candidates: (Candidate & { score: number })[],
  targetSize: number = 6,
  minCandidates: number = 3
): (Candidate & { score: number })[] {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const selected: (Candidate & { score: number })[] = [];
  const genderCount: Record<string, number> = {};

  if (currentUser.gender) {
    genderCount[currentUser.gender] = 1;
  }

  const useRelaxedMode = candidates.length < minCandidates * 2;
  const scoreThreshold = useRelaxedMode ? 20 : 40;

  for (const candidate of sorted) {
    if (selected.length >= targetSize - 1) break;

    if (!useRelaxedMode && candidate.score < scoreThreshold) {
      continue;
    }

    const gender = candidate.gender || "OTHER";
    const currentCount = genderCount[gender] || 0;

    if (currentCount <= Math.ceil((targetSize - 1) / 2)) {
      selected.push(candidate);
      genderCount[gender] = currentCount + 1;
    }
  }

  if (selected.length < targetSize - 1) {
    for (const candidate of sorted) {
      if (!selected.includes(candidate) && selected.length < targetSize - 1) {
        selected.push(candidate);
      }
    }
  }

  return selected;
}
