import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
    RefreshControl,
    TouchableOpacity,
    useWindowDimensions,
    Alert,
} from 'react-native';
import { Package, CheckCircle, XCircle, Truck, TrendUp, TrendDown, ArrowClockwise } from 'phosphor-react-native';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';
import KPICard from '../components/KPICard';
import Sparkline from '../components/Sparkline';
import { getApiErrorMessage, getDashboardStats, getHistoricalStats } from '../services/api';
import { DashboardData, HistoricalPoint } from '../types/api';

export default function DashboardScreen() {
    const [stats, setStats] = useState<DashboardData | null>(null);
    const [historical, setHistorical] = useState<HistoricalPoint[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const { width } = useWindowDimensions();

    const loadData = useCallback(async () => {
        try {
            const [todayData, historyData] = await Promise.all([getDashboardStats(), getHistoricalStats(7)]);
            setStats(todayData);
            setHistorical(historyData);
        } catch (e: unknown) {
            console.error('Dashboard loading error:', e);
            Alert.alert('Erreur', getApiErrorMessage(e, 'Impossible de charger le dashboard.'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const deliveredSeries = useMemo(
        () => historical.map((d) => d.colis_delivered || 0),
        [historical]
    );

    if (loading) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={Colors.accent} />
                    <Text style={[Typography.bodySmall, { marginTop: 12 }]}>Chargement du dashboard...</Text>
                </View>
            </Screen>
        );
    }

    if (!stats) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <Text style={Typography.h3}>Impossible de charger les donnees</Text>
                    <TouchableOpacity onPress={loadData} style={styles.retryBtn}>
                        <ArrowClockwise size={16} color={Colors.accentLight} weight="bold" />
                        <Text style={styles.retryText}>Reessayer</Text>
                    </TouchableOpacity>
                </View>
            </Screen>
        );
    }

    const yesterdayDelivered = deliveredSeries.length > 1 ? deliveredSeries[deliveredSeries.length - 2] : 0;
    const deliveryTrend = stats.colis_delivered >= yesterdayDelivered ? 'up' : 'down';
    const sparkWidth = Math.max(200, width - Spacing.lg * 4);

    return (
        <Screen>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}
            >
                <View style={styles.header}>
                    <View>
                        <Text style={Typography.h2}>Dashboard</Text>
                        <Text style={Typography.bodySmall}>{stats.date}</Text>
                    </View>
                    <View style={[styles.trendBadge, deliveryTrend === 'up' ? styles.trendUp : styles.trendDown]}>
                        {deliveryTrend === 'up' ? (
                            <TrendUp size={16} color={Colors.success} weight="fill" />
                        ) : (
                            <TrendDown size={16} color={Colors.error} weight="fill" />
                        )}
                        <Text style={[styles.trendText, deliveryTrend === 'up' ? { color: Colors.success } : { color: Colors.error }]}>
                            {deliveryTrend === 'up' ? '+' : ''}
                            {stats.colis_delivered - yesterdayDelivered}
                        </Text>
                    </View>
                </View>

                <View style={styles.kpiGrid}>
                    <KPICard
                        title="Colis scannes"
                        value={stats.colis_scanned}
                        gradient={['#7C3AED', '#4F46E5']}
                        icon={<Package size={32} color="#fff" weight="duotone" />}
                    />
                    <KPICard
                        title="Taux de reussite"
                        value={`${stats.success_rate}%`}
                        gradient={['#10B981', '#059669']}
                        icon={<CheckCircle size={32} color="#fff" weight="duotone" />}
                    />
                    <KPICard
                        title="Livreurs actifs"
                        value={stats.active_livreurs}
                        gradient={['#F59E0B', '#D97706']}
                        icon={<Truck size={32} color="#fff" weight="duotone" />}
                    />
                    <KPICard
                        title="Echecs"
                        value={stats.colis_failed}
                        gradient={['#EF4444', '#DC2626']}
                        icon={<XCircle size={32} color="#fff" weight="duotone" />}
                    />
                </View>

                {deliveredSeries.length > 0 && (
                    <View style={styles.chartSection}>
                        <Text style={styles.sectionLabel}>Livraisons - 7 derniers jours</Text>
                        <View style={styles.chartContainer}>
                            <Sparkline data={deliveredSeries} width={sparkWidth} height={100} />
                        </View>
                        <View style={styles.chartLabels}>
                            <Text style={Typography.caption}>Il y a 7j</Text>
                            <Text style={Typography.caption}>Aujourd'hui</Text>
                        </View>
                    </View>
                )}

                <View style={styles.summarySection}>
                    <Text style={styles.sectionLabel}>Resume du jour</Text>
                    <View style={styles.summaryRow}>
                        <View style={styles.summaryItem}>
                            <Text style={styles.summaryValue}>{stats.tournees_completed}</Text>
                            <Text style={styles.summaryLabel}>Tournees terminees</Text>
                        </View>
                        <View style={styles.summaryDivider} />
                        <View style={styles.summaryItem}>
                            <Text style={styles.summaryValue}>{stats.colis_delivered}</Text>
                            <Text style={styles.summaryLabel}>Colis livres</Text>
                        </View>
                        <View style={styles.summaryDivider} />
                        <View style={styles.summaryItem}>
                            <Text style={styles.summaryValue}>{(stats.total_distance_m / 1000).toFixed(1)} km</Text>
                            <Text style={styles.summaryLabel}>Distance totale</Text>
                        </View>
                    </View>
                </View>
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
    retryBtn: {
        marginTop: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: Colors.accent + '22',
        borderRadius: Radius.md,
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: Colors.accent,
    },
    retryText: { color: Colors.accentLight, fontWeight: '700' },
    content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 80 },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingBottom: Spacing.sm,
    },
    trendBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: Radius.full,
        backgroundColor: Colors.bgCard,
        borderWidth: 1,
    },
    trendUp: { borderColor: Colors.success + '60', backgroundColor: Colors.success + '15' },
    trendDown: { borderColor: Colors.error + '60', backgroundColor: Colors.error + '15' },
    trendText: { fontWeight: '700', fontSize: 13 },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.md,
        justifyContent: 'space-between',
    },
    chartSection: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.lg,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    sectionLabel: { ...Typography.label, marginBottom: Spacing.md },
    chartContainer: { alignItems: 'center', marginVertical: Spacing.md },
    chartLabels: { flexDirection: 'row', justifyContent: 'space-between' },
    summarySection: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.lg,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
    summaryItem: { alignItems: 'center', flex: 1 },
    summaryValue: { ...Typography.h3, color: Colors.accentLight },
    summaryLabel: { ...Typography.caption, color: Colors.textMuted, marginTop: 4 },
    summaryDivider: { width: 1, height: 40, backgroundColor: Colors.borderLight },
});

