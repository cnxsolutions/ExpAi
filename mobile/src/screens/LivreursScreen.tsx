import React, { useEffect, useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, FlatList, TouchableOpacity,
    ActivityIndicator, RefreshControl,
} from 'react-native';
import {
    User, Plus, Truck, Package, CheckCircle,
} from 'phosphor-react-native';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';
import { listLivreurs } from '../services/api';
import { Livreur, LivreurStats } from '../types/api';

/**
 * Admin screen: manage livreurs (view stats).
 */
interface Props {
    onSetupNew?: () => void;
}

export default function LivreursScreen({ onSetupNew }: Props) {
    const [livreurs, setLivreurs] = useState<Livreur[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await listLivreurs();
            setLivreurs(data);
        } catch {
            setLivreurs([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const onRefresh = () => {
        setRefreshing(true);
        load();
    };

    return (
        <Screen>
            <View style={styles.header}>
                <Text style={Typography.h2}>Livreurs</Text>
                <TouchableOpacity onPress={onSetupNew} style={styles.addBtn} activeOpacity={0.8}>
                    <Plus size={16} color="#fff" weight="bold" />
                    <Text style={styles.addBtnText}>Nouveau</Text>
                </TouchableOpacity>
            </View>

            {loading ? (
                <ActivityIndicator color={Colors.accent} style={{ marginTop: 40 }} />
            ) : (
                <FlatList
                    data={livreurs}
                    keyExtractor={(i) => i.id}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <User size={44} color={Colors.textMuted} weight="duotone" />
                            <Text style={[Typography.bodySmall, { textAlign: 'center', marginTop: 12 }]}>
                                Aucun livreur encore.{'\n'}Creez votre premier livreur.
                            </Text>
                        </View>
                    }
                    renderItem={({ item: l }) => <LivreurCard livreur={l} />}
                />
            )}
        </Screen>
    );
}

function LivreurCard({ livreur }: { livreur: Livreur }) {
    const stats: LivreurStats = {
        tournees: livreur.stats?.tournees ?? 0,
        tournees_done: livreur.stats?.tournees_done ?? 0,
        colis_livres: livreur.stats?.colis_livres ?? 0,
        en_cours: livreur.stats?.en_cours ?? false,
    };
    return (
        <View style={styles.card}>
            <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(livreur.nom || livreur.email || '?')[0].toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
                <Text style={Typography.body}>{livreur.nom || livreur.email}</Text>
                <Text style={Typography.caption} numberOfLines={1}>{livreur.email}</Text>
                <View style={styles.statsRow}>
                    <StatChip icon={<Truck size={10} color={Colors.accent} weight="fill" />} label={`${stats.tournees ?? 0} tournees`} />
                    <StatChip icon={<Package size={10} color={Colors.success} weight="fill" />} label={`${stats.colis_livres ?? 0} colis`} />
                    {stats.en_cours && <StatChip icon={<CheckCircle size={10} color={Colors.warning} weight="fill" />} label="En cours" />}
                </View>
            </View>
        </View>
    );
}

function StatChip({ icon, label }: { icon: React.ReactNode; label: string }) {
    return (
        <View style={styles.chip}>
            {icon}
            <Text style={styles.chipText}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        padding: Spacing.lg, paddingBottom: Spacing.sm,
    },
    addBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: Colors.accent, borderRadius: Radius.md,
        paddingHorizontal: 16, paddingVertical: 10,
    },
    addBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
    list: { padding: Spacing.lg, gap: Spacing.sm, paddingBottom: 80 },
    card: {
        flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg,
        padding: Spacing.md, borderWidth: 1, borderColor: Colors.borderLight,
    },
    avatar: {
        width: 44, height: 44, borderRadius: 22,
        backgroundColor: Colors.accent + '30', alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: Colors.accent,
    },
    avatarText: { fontSize: 18, fontWeight: '700', color: Colors.accentLight },
    statsRow: { flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' },
    chip: {
        flexDirection: 'row', alignItems: 'center', gap: 4,
        backgroundColor: Colors.bgElevated, borderRadius: Radius.full,
        paddingHorizontal: 8, paddingVertical: 3,
        borderWidth: 1, borderColor: Colors.borderLight,
    },
    chipText: { fontSize: 10, color: Colors.textSecondary, fontWeight: '600' },
    empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
});
