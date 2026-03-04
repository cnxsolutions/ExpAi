import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { Package, CheckCircle, Truck, CalendarBlank, ArrowClockwise, TrendUp } from 'phosphor-react-native';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';
import KPICard from '../components/KPICard';
import {
    getApiErrorMessage,
    getLivreurStats,
    getMe,
    listColis,
    listTournees,
} from '../services/api';
import { ColisSummary, LivreurPersonalStats, TourneeSummary } from '../types/api';

type TabKey = 'stats' | 'colis' | 'tournees';

const EMPTY_STATS: LivreurPersonalStats = {
    total_tournees: 0,
    delivered_colis: 0,
    success_rate: 0,
    total_distance_m: 0,
};

export default function LivreurHistoriqueScreen() {
    const [colis, setColis] = useState<ColisSummary[]>([]);
    const [tournees, setTournees] = useState<TourneeSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [tab, setTab] = useState<TabKey>('stats');
    const [userId, setUserId] = useState<string | null>(null);
    const [stats, setStats] = useState<LivreurPersonalStats>(EMPTY_STATS);

    const load = useCallback(async () => {
        try {
            const resolvedUserId = userId || (await getMe()).id;
            if (!userId) setUserId(resolvedUserId);

            const [deliveredColis, allTournees, personalStats] = await Promise.all([
                listColis('delivered'),
                listTournees(),
                getLivreurStats(resolvedUserId, 7),
            ]);

            setColis(deliveredColis);
            setTournees((allTournees || []).filter((t) => t.statut === 'done' || t.statut === 'completed'));
            setStats(personalStats || EMPTY_STATS);
        } catch (e: unknown) {
            console.warn('Livreur history loading error:', getApiErrorMessage(e, 'Erreur chargement historique'));
            setColis([]);
            setTournees([]);
            setStats(EMPTY_STATS);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [userId]);

    useEffect(() => {
        load();
    }, [load]);

    const onRefresh = () => {
        setRefreshing(true);
        load();
    };

    const statsCards = useMemo(
        () => [
            { title: 'Tournees', value: stats.total_tournees || 0, gradient: ['#7C3AED', '#4F46E5'] as [string, string] },
            { title: 'Colis livres', value: stats.delivered_colis || 0, gradient: ['#10B981', '#059669'] as [string, string] },
            { title: 'Succes', value: `${stats.success_rate || 0}%`, gradient: ['#F59E0B', '#D97706'] as [string, string] },
            { title: 'Distance', value: `${((stats.total_distance_m || 0) / 1000).toFixed(1)} km`, gradient: ['#3B82F6', '#2563EB'] as [string, string] },
        ],
        [stats]
    );

    return (
        <Screen>
            <View style={styles.header}>
                <Text style={Typography.h2}>Historique</Text>
                <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn}>
                    <ArrowClockwise size={18} color={Colors.accentLight} weight="bold" />
                </TouchableOpacity>
            </View>

            <View style={styles.tabRow}>
                <TabButton tab={tab} target="stats" icon={<TrendUp size={14} color={tab === 'stats' ? Colors.accentLight : Colors.textMuted} weight="bold" />} label="Stats" onPress={setTab} />
                <TabButton tab={tab} target="colis" icon={<Package size={14} color={tab === 'colis' ? Colors.accentLight : Colors.textMuted} weight="bold" />} label={`Colis${colis.length > 0 ? ` (${colis.length})` : ''}`} onPress={setTab} />
                <TabButton tab={tab} target="tournees" icon={<Truck size={14} color={tab === 'tournees' ? Colors.accentLight : Colors.textMuted} weight="bold" />} label={`Tournees${tournees.length > 0 ? ` (${tournees.length})` : ''}`} onPress={setTab} />
            </View>

            {loading ? (
                <ActivityIndicator color={Colors.accent} style={{ marginTop: 40 }} />
            ) : tab === 'stats' ? (
                <View style={styles.statsContainer}>
                    <Text style={styles.statsPeriod}>Derniers 7 jours</Text>
                    <View style={styles.kpiGrid}>
                        {statsCards.map((card) => (
                            <KPICard key={card.title} title={card.title} value={card.value} gradient={card.gradient} />
                        ))}
                    </View>
                </View>
            ) : tab === 'colis' ? (
                <FlatList
                    data={colis}
                    keyExtractor={(i) => i.id}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={<EmptyState icon={<Package size={40} color={Colors.textMuted} weight="duotone" />} text="Aucun colis livre encore" />}
                    renderItem={({ item: c }) => (
                        <View style={styles.card}>
                            <View style={styles.cardIcon}>
                                <CheckCircle size={18} color={Colors.success} weight="fill" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={Typography.body} numberOfLines={1}>{c.nom}</Text>
                                <Text style={Typography.bodySmall} numberOfLines={1}>{c.adresse_normalisee || c.adresse}</Text>
                                <Text style={Typography.caption}>{c.code_postal} {c.ville}</Text>
                            </View>
                            {c.updated_at && (
                                <Text style={styles.dateText}>
                                    {new Date(c.updated_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                                </Text>
                            )}
                        </View>
                    )}
                />
            ) : (
                <FlatList
                    data={tournees}
                    keyExtractor={(i) => i.id}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={<EmptyState icon={<Truck size={40} color={Colors.textMuted} weight="duotone" />} text="Aucune tournee terminee" />}
                    renderItem={({ item: t }) => (
                        <View style={styles.card}>
                            <View style={styles.cardIcon}>
                                <Truck size={18} color={Colors.accent} weight="fill" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={Typography.body} numberOfLines={1}>{t.zone_name}</Text>
                                <Text style={Typography.caption}>{t.nb_colis ?? '?'} colis · {t.distance_km ? `${t.distance_km} km` : '-'}</Text>
                            </View>
                            <View style={styles.dateRow}>
                                <CalendarBlank size={11} color={Colors.textMuted} weight="bold" />
                                <Text style={styles.dateText}>{t.date}</Text>
                            </View>
                        </View>
                    )}
                />
            )}
        </Screen>
    );
}

function TabButton({
    tab,
    target,
    icon,
    label,
    onPress,
}: {
    tab: TabKey;
    target: TabKey;
    icon: React.ReactNode;
    label: string;
    onPress: (tab: TabKey) => void;
}) {
    const active = tab === target;
    return (
        <TouchableOpacity onPress={() => onPress(target)} style={[styles.tabBtn, active && styles.tabBtnActive]}>
            {icon}
            <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
        </TouchableOpacity>
    );
}

function EmptyState({ icon, text }: { icon: React.ReactNode; text: string }) {
    return (
        <View style={styles.empty}>
            {icon}
            <Text style={[Typography.bodySmall, { textAlign: 'center', marginTop: 12 }]}>{text}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: Spacing.lg,
        paddingBottom: Spacing.sm,
    },
    refreshBtn: {
        padding: 8,
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    tabRow: {
        flexDirection: 'row',
        gap: 8,
        paddingHorizontal: Spacing.lg,
        paddingBottom: Spacing.sm,
    },
    tabBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: Radius.md,
        backgroundColor: Colors.bgCard,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    tabBtnActive: { borderColor: Colors.accent, backgroundColor: Colors.accent + '20' },
    tabText: { fontSize: 11, fontWeight: '600', color: Colors.textMuted },
    tabTextActive: { color: Colors.accentLight },
    statsContainer: { padding: Spacing.lg, gap: Spacing.lg },
    statsPeriod: {
        ...Typography.bodySmall,
        color: Colors.textMuted,
        textAlign: 'center',
        marginBottom: Spacing.md,
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.md,
        justifyContent: 'space-between',
    },
    list: { padding: Spacing.lg, gap: Spacing.sm, paddingBottom: 80 },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.lg,
        padding: Spacing.md,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    cardIcon: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.bgElevated,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dateRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    dateText: { fontSize: 11, color: Colors.textMuted, fontWeight: '600' },
    empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
});

