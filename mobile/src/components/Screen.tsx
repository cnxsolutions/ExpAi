import React from 'react';
import { StyleSheet, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing } from '../theme';

interface Props {
    children: React.ReactNode;
    edges?: ('top' | 'bottom')[];
}

/**
 * Shared safe area wrapper — respects notch and home indicator on all devices.
 * Use on every screen root.
 */
export default function Screen({ children, edges = ['top', 'bottom'] }: Props) {
    return (
        <SafeAreaView style={styles.root} edges={edges}>
            <StatusBar barStyle="light-content" backgroundColor={Colors.bg} />
            {children}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: Colors.bg,
        marginTop: Spacing.sm,
    },
});
