import { needsPlan } from '@/features/pro/PlanGate';
import { AddScreen } from '@/features/add/AddScreen';

// Read only without a plan: the plans show instead (Josue's rule).
export default needsPlan(AddScreen);
