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
  Wifi,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, radius, sizes } from '@/theme';

import { iconKeyFor, type IconInput, type IconKey } from './iconKeys';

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
};

export interface CategoryIconProps extends IconInput {
  /** Money coming in gets a green box; money going out a warm one. */
  moneyIn: boolean;
}

/** The small rounded box with a category's icon, at the start of an entry row. Decorative. */
export function CategoryIcon({ moneyIn, ...input }: CategoryIconProps) {
  const Icon = ICONS[iconKeyFor(input)];
  return (
    <View
      style={[styles.box, moneyIn ? styles.in : styles.out]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon
        size={sizes.iconSmall}
        color={moneyIn ? colors.evergreen : colors.amberInk}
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
  in: { backgroundColor: colors.mintWash },
  out: { backgroundColor: colors.amberWash },
});
