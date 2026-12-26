import { needsPlan } from '@/features/pro/PlanGate';
import { CategoriesScreen } from '@/features/settings/CategoriesScreen';

// Read only without a plan: the plans show instead (Josue's rule).
export default needsPlan(CategoriesScreen);
