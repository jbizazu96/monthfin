import {
  Baby,
  Banknote,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Church,
  Coffee,
  CreditCard,
  Droplet,
  Dumbbell,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HandHeart,
  HeartHandshake,
  House,
  Landmark,
  Music,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  Plug,
  Receipt,
  Scissors,
  Shapes,
  Shield,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sofa,
  Stethoscope,
  Tv,
  Utensils,
  Wallet,
  CalendarArrowRight,
  Wifi,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { categoryColors, radius, sizes } from '@/theme';

import { colorKeyFor, iconKeyFor, type IconInput, type IconKey } from './iconKeys';

const ICONS: Record<IconKey, LucideIcon> = {
  house: House,
  'shopping-cart': ShoppingCart,
  utensils: Utensils,
  coffee: Coffee,
  fuel: Fuel,
  car: Car,
  bus: Bus,
  smartphone: Smartphone,
  wifi: Wifi,
  plug: Plug,
  droplet: Droplet,
  'paw-print': PawPrint,
  'graduation-cap': GraduationCap,
  baby: Baby,
  dumbbell: Dumbbell,
  stethoscope: Stethoscope,
  pill: Pill,
  shield: Shield,
  gift: Gift,
  church: Church,
  'hand-heart': HandHeart,
  'heart-handshake': HeartHandshake,
  shirt: Shirt,
  plane: Plane,
  film: Film,
  'gamepad-2': Gamepad2,
  music: Music,
  tv: Tv,
  'book-open': BookOpen,
  scissors: Scissors,
  wrench: Wrench,
  sofa: Sofa,
  briefcase: Briefcase,
  'hand-coins': HandCoins,
  banknote: Banknote,
  shapes: Shapes,
  'piggy-bank': PiggyBank,
  landmark: Landmark,
  'credit-card': CreditCard,
  receipt: Receipt,
  wallet: Wallet,
  'calendar-arrow': CalendarArrowRight,
};

export type CategoryIconProps = IconInput & {
  /** 'large': the round icon of Quick add's tiles. */
  size?: 'small' | 'large';
};

/**
 * The small rounded box with a category's icon, at the start of an entry row. Decorative.
 * Each category has its own color, so Food, Rent and Car are easy to tell apart.
 */
export function CategoryIcon(input: CategoryIconProps) {
  const Icon = ICONS[iconKeyFor(input)];
  const color = categoryColors[colorKeyFor(input)];
  return (
    <View
      style={[styles.box, input.size === 'large' && styles.large, { backgroundColor: color.bg }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon
        size={input.size === 'large' ? sizes.icon : sizes.iconSmall}
        color={color.fg}
        strokeWidth={sizes.iconStroke}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { width: 52, height: 52, borderRadius: radius.pill },
});
