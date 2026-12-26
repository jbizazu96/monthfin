import { needsPlan } from '@/features/pro/PlanGate';
import { EditEntryScreen } from '@/features/entries/EditEntryScreen';

// Read only without a plan: the plans show instead (Josue's rule).
export default needsPlan(EditEntryScreen);
