import { needsPlan } from '@/features/pro/PlanGate';
import { NewGoalScreen } from '@/features/goals/NewGoalScreen';

// Read only without a plan: the plans show instead (Josue's rule).
export default needsPlan(NewGoalScreen);
