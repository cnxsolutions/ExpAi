import React, { useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, FlatList,
    ActivityIndicator, ScrollView, Alert, RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
    ListBullets, CheckCircle, SealCheck, Truck, FlagCheckered,
    Lightning, MapPin, User, UserPlus, Plus, ArrowsCounterClockwise,
} from 'phosphor-react-native';
import { listTournees, listLivreurs, assignLivreur, optimizeTournee, markTourneeReady } from '../services/api';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';

interface Props {
    onSetupNew: () => void;
}

const STATUS_META: Record<string, { color: string; label: string; Icon: any }> = {
    draft: { color: Colors.textMuted, label: 'En scan', Icon: ListBullets },
    optimized: { color: Colors.info, label: 'Optimisé', Icon: CheckCircle },
    ready: { color: Colors.success, label: 'Prête', Icon: SealCheck },
    in_progress: { color: Colors.accent, label: 'En cours', Icon: Truck },
    completed: { color: Colors.success, label: 'Terminée', Icon: FlagCheckered },
};

export default function TourneeAdminScreen({ onSetupNew }: Props) {
    const [tournees, setTournees] = useState<any[]>([]);
    const [livreurs, setLivreurs] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState<string | null>(null); // tournee_id being processed

    const today = new Date().toISOString().split('T')[0];

    const loadData = useCallback(async () => {
        try {
            const [t, l] = await Promise.all([listTournees(today), listLivreurs()]);
            setTournees(t);
            setLivreurs(l);
        } catch {
            Alert.alert('Erreur', 'Impossible de charger les tournées.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [today]);

    React.useEffect(() => { loadData(); }, [loadData]);

    // ── Actions ─────────────────────────────────────────────────────────────────

    const handleOptimize = async (tournee: any) => {
        setActionLoading(tournee.id);
        try {
            await optimizeTournee(tournee.id);
            await loadData();
        } catch (err: any) {
            Alert.alert('Erreur', err?.response?.data?.detail || 'Optimisation échouée.');
        } finally {
            setActionLoading(null);
        }
    };

    const handleAssign = (tournee: any) => {
        if (livreurs.length === 0) {
            Alert.alert('Aucun livreur', 'Créez d\'abord un compte livreur via Paramètres.');
            return;
        }
        Alert.alert(
            'Assigner un livreur',
            `Tournée : ${tournee.zone_name}`,
            [
                ...livreurs.map((l: any) => ({
                    text: `${l.nom} (${l.email})`,
                    onPress: async () => {
                        setActionLoading(tournee.id);
                        try {
                            await assignLivreur(tournee.id, l.id);
                            await loadData();
                        } catch (err: any) {
                            Alert.alert('Erreur', err?.response?.data?.detail || 'Assignation échouée.');
                        } finally {
                            setActionLoading(null);
                        }
                    },
                })),
                { text: 'Annuler', style: 'cancel' },
            ]
        );
    };

    const handleReady = async (tournee: any) => {
        setActionLoading(tournee.id);
        try {
            await markTourneeReady(tournee.id);
            await loadData();
        } catch (err: any) {
            Alert.alert('Erreur', err?.response?.data?.detail || 'Erreur.');
        } finally {
            setActionLoading(null);
        }
    };

    // ── Render ───────────────────────────────────────────────────────────────────

    if (loading) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={Colors.accent} />
                    <Text style={[Typography.bodySmall, { marginTop: 12 }]}>Chargement des tournées…</Text>
                </View>
            </Screen>
        );
    }

    const totalColis = tournees.reduce((acc, t) => acc + (t.colis_count || 0), 0);
    const totalCapacity = tournees.reduce((acc, t) => acc + (t.max_colis || 50), 0);

    return (
        <Screen>
            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={Typography.h2}>Tournées</Text>
                    <Text style={Typography.bodySmall}>{today} · {tournees.length} zones · {totalColis}/{totalCapacity} colis</Text>
                </View>
                <TouchableOpacity onPress={onSetupNew} style={styles.newBtn} activeOpacity={0.8}>
                    <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.newBtnGradient}>
                        <Text style={styles.newBtnText}>+ Zone</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>

            {/* Empty state */}
            {tournees.length === 0 && (
                <View style={styles.emptyState}>
                    <MapPin size={52} color={Colors.accent} weight="duotone" style={{ marginBottom: 12 }} />
                    <Text style={Typography.h3}>Aucune tournée configurée</Text>
                    <Text style={[Typography.bodySmall, { textAlign: 'center', marginTop: 8, paddingHorizontal: 32 }]}>
                        Créez des zones de livraison avant de commencer le scanning des colis.
                    </Text>
                    <TouchableOpacity onPress={onSetupNew} style={styles.emptyBtn} activeOpacity={0.85}>
                        <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.emptyBtnGradient}>
                            <Text style={styles.emptyBtnText}>Créer une première zone</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            )}

            <FlatList
                data={tournees}
                keyExtractor={t => t.id}
                contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md, paddingBottom: 100 }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => { setRefreshing(true); loadData(); }}
                        tintColor={Colors.accent}
                    />
                }
                renderItem={({ item: t }) => {
                    const meta = STATUS_META[t.statut] || STATUS_META.draft;
                    const fill = t.colis_count || 0;
                    const max = t.max_colis || 50;
                    const fillRatio = Math.min(fill / max, 1);
                    const isExpanded = expandedId === t.id;
                    const isBusy = actionLoading === t.id;

                    return (
                        <TouchableOpacity
                            onPress={() => setExpandedId(isExpanded ? null : t.id)}
                            activeOpacity={0.85}
                        >
                            <View style={styles.card}>
                                {/* Zone header */}
                                <View style={styles.cardHeader}>
                                    <meta.Icon size={22} color={meta.color} weight="duotone" />
                                    <View style={{ flex: 1 }}>
                                        <Text style={Typography.h3} numberOfLines={1}>{t.zone_name || 'Zone sans nom'}</Text>
                                        <View style={[styles.statusBadge, { borderColor: meta.color, backgroundColor: meta.color + '20' }]}>
                                            <Text style={[Typography.caption, { color: meta.color, fontWeight: '700' }]}>
                                                {meta.label}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <Text style={[Typography.h3, fill >= max ? { color: Colors.error } : {}]}>
                                            {fill}/{max}
                                        </Text>
                                        <Text style={Typography.caption}>colis</Text>
                                    </View>
                                </View>

                                {/* Fill bar */}
                                <View style={styles.fillBar}>
                                    <View style={[
                                        styles.fillFill,
                                        {
                                            width: `${fillRatio * 100}%` as any,
                                            backgroundColor: fill >= max ? Colors.error : fillRatio > 0.8 ? Colors.warning : Colors.success,
                                        }
                                    ]} />
                                </View>

                                {/* Livreur */}
                                {t.livreur_nom && (
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <User size={12} color={Colors.textSecondary} weight="bold" />
                                        <Text style={[Typography.caption, { color: Colors.textSecondary }]}>{t.livreur_nom}</Text>
                                    </View>
                                )}
                                {t.distance_totale_m && (
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <MapPin size={12} color={Colors.textMuted} weight="bold" />
                                        <Text style={[Typography.caption, { color: Colors.textMuted }]}>{(t.distance_totale_m / 1000).toFixed(1)} km optimisé</Text>
                                    </View>
                                )}

                                {/* Expanded actions */}
                                {isExpanded && (
                                    <View style={styles.actions}>
                                        {/* Optimize — available when in draft and has colis */}
                                        {['draft', 'optimized'].includes(t.statut) && fill >= 2 && (
                                            <ActionBtn
                                                label={t.statut === 'optimized' ? 'Re-optimiser' : 'Optimiser'}
                                                icon={<Lightning size={14} color="#fff" weight="bold" />}
                                                colors={['#7C3AED', '#4F46E5']}
                                                onPress={() => handleOptimize(t)}
                                                loading={isBusy}
                                            />
                                        )}

                                        {/* Assign livreur */}
                                        {['draft', 'optimized'].includes(t.statut) && (
                                            <ActionBtn
                                                label={t.livreur_nom ? 'Re-assigner livreur' : 'Assigner livreur'}
                                                icon={<UserPlus size={14} color="#fff" weight="bold" />}
                                                colors={['#0EA5E9', '#0284C7']}
                                                onPress={() => handleAssign(t)}
                                                loading={isBusy}
                                            />
                                        )}

                                        {/* Mark ready */}
                                        {t.statut === 'optimized' && t.livreur_nom && (
                                            <ActionBtn
                                                label="Marquer prête"
                                                icon={<CheckCircle size={14} color="#fff" weight="bold" />}
                                                colors={['#10B981', '#059669']}
                                                onPress={() => handleReady(t)}
                                                loading={isBusy}
                                            />
                                        )}

                                        {t.statut === 'draft' && fill < 2 && (
                                            <Text style={[Typography.caption, { textAlign: 'center', color: Colors.textMuted, marginTop: 4 }]}>
                                                Scannez au moins 2 colis pour optimiser
                                            </Text>
                                        )}
                                    </View>
                                )}
                            </View>
                        </TouchableOpacity>
                    );
                }}
            />
        </Screen>
    );
}

function ActionBtn({ label, icon, colors, onPress, loading }: any) {
    return (
        <TouchableOpacity onPress={onPress} disabled={loading} activeOpacity={0.85} style={{ borderRadius: Radius.md, overflow: 'hidden' }}>
            <LinearGradient colors={colors} style={styles.actionGradient}>
                {loading
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {icon}
                        <Text style={styles.actionText}>{label}</Text>
                    </View>
                }
            </LinearGradient>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.borderLight,
    },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    newBtn: { borderRadius: Radius.md, overflow: 'hidden' },
    newBtnGradient: { paddingHorizontal: 16, paddingVertical: 10 },
    newBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
    emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
    emptyBtn: { marginTop: 24, borderRadius: Radius.lg, overflow: 'hidden' },
    emptyBtnGradient: { paddingHorizontal: 28, paddingVertical: 16 },
    emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
    card: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.md,
        borderWidth: 1, borderColor: Colors.borderLight, gap: 8,
    },
    cardHeader: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start' },
    statusBadge: {
        alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2,
        borderRadius: Radius.full, borderWidth: 1, marginTop: 3,
    },
    fillBar: {
        height: 6, backgroundColor: Colors.bgElevated, borderRadius: Radius.full, overflow: 'hidden',
    },
    fillFill: { height: '100%', borderRadius: Radius.full },
    actions: { gap: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: Colors.borderLight, paddingTop: 12 },
    actionGradient: { paddingVertical: 12, alignItems: 'center', borderRadius: Radius.md },
    actionText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
