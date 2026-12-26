import { needsPlan } from '@/features/pro/PlanGate';
import { EditDebtScreen } from '@/features/debts/EditDebtScreen';

// Read only without a plan: the plans show instead (Josue's rule).
export default needsPlan(EditDebtScreen);
