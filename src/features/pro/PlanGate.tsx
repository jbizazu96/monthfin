import { X } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton, Screen } from '@/components';
import { t, useT } from '@/lib/i18n';
import { goBack } from '@/lib/navigation';
import { useWriteLocked } from '@/lib/paywall';
import { colors, sizes } from '@/theme';

import { ProPlans } from './ProSheet';

/**
 * The plans as a page of their own (route /paywall, and in place of a page that adds or
 * changes things while there's no plan). Close goes back; buying a plan goes back too, so the
 * person carries on where they were.
 */
export function PaywallScreen() {
  useT();
  return (
    <Screen>
      <View style={styles.top}>
        <IconButton
          bordered
          accessibilityLabel={t('components.close')}
          onPress={() => goBack('/')}
          icon={<X size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />}
        />
      </View>
      <ProPlans reason={{ kind: 'locked' }} onBought={() => goBack('/')} />
    </Screen>
  );
}

/**
 * A page that adds or changes budget data: with no plan (read only, Josue's rule) it shows the
 * plans instead. Used in the route files (`export default needsPlan(AddScreen)`).
 */
export function needsPlan<P extends object>(Page: ComponentType<P>): ComponentType<P> {
  function Gated(props: P) {
    const locked = useWriteLocked();
    return locked ? <PaywallScreen /> : <Page {...props} />;
  }
  Gated.displayName = `needsPlan(${Page.displayName ?? Page.name ?? 'Page'})`;
  return Gated;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end' },
});
