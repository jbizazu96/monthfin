import { StyleSheet } from 'react-native';

import { formatMoney } from '@/lib/money';
import { tabularNums } from '@/theme';
import type { Cents } from '@/types';

import { AppText, type AppTextProps } from './AppText';

export interface MoneyProps extends Omit<AppTextProps, 'children'> {
  cents: Cents;
  whole?: boolean;
  signed?: boolean;
}

/** A money amount in Space Grotesk with tabular figures, so columns of amounts line up. */
export function Money({ cents, whole, signed, variant = 'money', style, ...rest }: MoneyProps) {
  const text = formatMoney(cents, { whole, signed });
  const isHero = variant === 'display';
  return (
    <AppText
      variant={variant}
      numberOfLines={1}
      adjustsFontSizeToFit={isHero}
      minimumFontScale={0.6}
      accessibilityLabel={text}
      {...rest}
      style={[styles.money, style]}
    >
      {text}
    </AppText>
  );
}

const styles = StyleSheet.create({
  money: { ...tabularNums, flexShrink: 0 },
});
