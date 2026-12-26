import { needsPlan } from '@/features/pro/PlanGate';
import { PlanScreen } from '@/features/checkin/PlanScreen';

// Read only without a plan: the plans show instead (Josue's rule).
export default needsPlan(PlanScreen);
