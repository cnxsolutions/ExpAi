import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Spacing, Radius, Typography } from '../theme';

interface Props {
    title: string;
    value: string | number;
    subtitle?: string;
    gradient?: readonly [string, string, ...string[]];
    icon?: React.ReactNode;
}

const KPICard: React.FC<Props> = ({ title, value, subtitle, gradient = ['#7C3AED', '#4F46E5'] as const, icon }) => {
    return (
        <View style={styles.card}>
            <LinearGradient colors={gradient} style={styles.gradient}>
                {icon && <View style={styles.iconContainer}>{icon}</View>}
                <Text style={styles.value}>{typeof value === 'number' ? value.toLocaleString() : value}</Text>
                <Text style={styles.title}>{title}</Text>
                {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
            </LinearGradient>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        borderRadius: Radius.lg,
        overflow: 'hidden',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    gradient: {
        padding: Spacing.md,
        minHeight: 100,
        justifyContent: 'center',
    },
    iconContainer: {
        position: 'absolute',
        top: Spacing.sm,
        right: Spacing.sm,
        opacity: 0.3,
    },
    value: {
        fontSize: 32,
        fontWeight: '700',
        color: '#fff',
        marginBottom: 4,
    },
    title: {
        ...Typography.label,
        color: 'rgba(255,255,255,0.9)',
        marginBottom: 2,
    },
    subtitle: {
        ...Typography.caption,
        color: 'rgba(255,255,255,0.7)',
    },
});

export default KPICard;
