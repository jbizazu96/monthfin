import { needsPlan } from '@/features/pro/PlanGate';
import { BillFormScreen } from '@/features/bills/BillFormScreen';

// Read only without a plan: the plans show instead (Josue's rule).
export default needsPlan(BillFormScreen);
