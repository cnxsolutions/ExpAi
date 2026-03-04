import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import {
    Barcode, Package, MapTrifold, Gear, User,
    Truck, ClockCounterClockwise, UsersThree, ChartLine,
} from 'phosphor-react-native';
import { Colors, Radius, Spacing, Typography } from '../theme';

// ── Admin tabs ────────────────────────────────────────────────────────────────
export type AdminTab = 'dashboard' | 'colis' | 'tournees' | 'livreurs' | 'settings';

// ── Livreur tabs ──────────────────────────────────────────────────────────────
export type LivreurTab = 'scan' | 'tournee' | 'historique' | 'settings';

interface AdminTabBarProps {
    active: AdminTab;
    onPress: (tab: AdminTab) => void;
}

interface LivreurTabBarProps {
    active: LivreurTab;
    onPress: (tab: LivreurTab) => void;
}

const ADMIN_TABS: { id: AdminTab; Icon: any; label: string }[] = [
    { id: 'dashboard', Icon: ChartLine, label: 'Dashboard' },
    { id: 'colis', Icon: Package, label: 'Colis' },
    { id: 'tournees', Icon: MapTrifold, label: 'Tournées' },
    { id: 'livreurs', Icon: UsersThree, label: 'Livreurs' },
    { id: 'settings', Icon: Gear, label: 'Paramètres' },
];

const LIVREUR_TABS: { id: LivreurTab; Icon: any; label: string }[] = [
    { id: 'scan', Icon: Barcode, label: 'Scanner' },
    { id: 'tournee', Icon: Truck, label: 'Tournée' },
    { id: 'historique', Icon: ClockCounterClockwise, label: 'Historique' },
    { id: 'settings', Icon: User, label: 'Profil' },
];

export function AdminTabBar({ active, onPress }: AdminTabBarProps) {
    return (
        <View style={styles.bar}>
            {ADMIN_TABS.map(tab => (
                <TabItem
                    key={tab.id}
                    Icon={tab.Icon}
                    label={tab.label}
                    active={active === tab.id}
                    onPress={() => onPress(tab.id)}
                />
            ))}
        </View>
    );
}

export function LivreurTabBar({ active, onPress }: LivreurTabBarProps) {
    return (
        <View style={styles.bar}>
            {LIVREUR_TABS.map(tab => (
                <TabItem
                    key={tab.id}
                    Icon={tab.Icon}
                    label={tab.label}
                    active={active === tab.id}
                    onPress={() => onPress(tab.id)}
                />
            ))}
        </View>
    );
}

function TabItem({ Icon, label, active, onPress }: {
    Icon: any; label: string; active: boolean; onPress: () => void;
}) {
    const color = active ? Colors.accentLight : Colors.textMuted;
    return (
        <TouchableOpacity style={styles.tab} onPress={onPress} activeOpacity={0.7}>
            <Icon size={22} color={color} weight={active ? 'fill' : 'regular'} />
            <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
            {active && <View style={styles.activeDot} />}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        backgroundColor: Colors.bgCard,
        borderTopWidth: 1,
        borderTopColor: Colors.borderLight,
        paddingBottom: 4,
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: Spacing.sm,
        gap: 2,
    },
    label: {
        fontSize: 10,
        fontWeight: '600',
        color: Colors.textMuted,
        letterSpacing: 0.3,
    },
    labelActive: { color: Colors.accentLight },
    activeDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: Colors.accent,
        marginTop: 2,
    },
});
