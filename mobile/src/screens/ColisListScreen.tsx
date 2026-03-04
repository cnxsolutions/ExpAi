import React, { useEffect, useState, useCallback } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    ActivityIndicator, RefreshControl, Alert,
} from 'react-native';
import { Package, MapPin, Warning, Clock, Trash } from 'phosphor-react-native';
import { listColis, deleteColis } from '../services/api';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';

/**
 * ColisListScreen — Admin read-only view of all colis.
 * Auto-assignment is handled at scan time. This screen shows status, GPS, and
 * allows filtering. "Create tournée" is gone (YAGNI — handled by TourneeAdminScreen).
 * RGPD: admin can delete a colis (with storage erasure via DELETE /api/colis/{id}).
 */

const FILTER_LABELS: Record<string, string> = {
    pending: 'En attente',
    assigned: 'Assignés',
    delivered: 'Livrés',
    failed: 'Échoués',
};

const STATUS_COLORS: Record<string, string> = {
    pending: Colors.statusPending,
    assigned: Colors.statusAssigned,
    delivered: Colors.statusDelivered,
    failed: Colors.statusFailed,
};

export default function ColisListScreen() {
    const [colis, setColis] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState('pending');

    const load = useCallback(async () => {
        try {
            const data = await listColis(filter);
            setColis(data);
        } catch {
            Alert.alert('Erreur', 'Impossible de charger les colis.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [filter]);

    useEffect(() => {
        setLoading(true);
        load();
    }, [load]);

    const handleDelete = (item: any) => {
        Alert.alert(
            'Supprimer ce colis ?',
            `${item.nom} — ${item.code_postal} ${item.ville}\nL'image sera également supprimée (RGPD Art. 17).`,
            [
                { text: 'Annuler', style: 'cancel' },
                {
                    text: 'Supprimer',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteColis(item.id);
                            setColis(prev => prev.filter(c => c.id !== item.id));
                        } catch {
                            Alert.alert('Erreur', 'Suppression échouée.');
                        }
                    },
                },
            ]
        );
    };

    const counts = {
        total: colis.length,
        gpsOk: colis.filter(c => c.lat && c.lng).length,
    };

    if (loading) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={Colors.accent} />
                </View>
            </Screen>
        );
    }

    return (
        <Screen>
            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={Typography.h2}>Colis</Text>
                    <Text style={Typography.bodySmall}>
                        {counts.total} résultats · {counts.gpsOk} GPS OK
                    </Text>
                </View>
            </View>

            {/* Status filter tabs */}
            <View style={styles.filterRow}>
                {Object.keys(FILTER_LABELS).map(f => (
                    <TouchableOpacity
                        key={f}
                        onPress={() => setFilter(f)}
                        style={[styles.filterTab, filter === f && styles.filterTabActive]}
                    >
                        <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                            {FILTER_LABELS[f]}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* List */}
            <FlatList
                data={colis}
                keyExtractor={item => item.id}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => { setRefreshing(true); load(); }}
                        tintColor={Colors.accent}
                    />
                }
                contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm, paddingBottom: 100 }}
                ListEmptyComponent={
                    <View style={styles.empty}>
                        <Package size={48} color={Colors.accent} weight="duotone" style={{ marginBottom: 8 }} />
                        <Text style={Typography.h3}>Aucun colis {FILTER_LABELS[filter]?.toLowerCase()}</Text>
                        {filter === 'pending' && (
                            <Text style={[Typography.bodySmall, { textAlign: 'center', marginTop: 6, paddingHorizontal: 24 }]}>
                                Scannez des bordereaux pour voir les colis ici.
                            </Text>
                        )}
                    </View>
                }
                renderItem={({ item }) => (
                    <ColisCard
                        colis={item}
                        onDelete={() => handleDelete(item)}
                    />
                )}
            />
        </Screen>
    );
}

function ColisCard({ colis, onDelete }: { colis: any; onDelete: () => void }) {
    const color = STATUS_COLORS[colis.statut] || Colors.textMuted;
    return (
        <View style={cardStyles.card}>
            <View style={{ flex: 1, gap: 3 }}>
                <View style={cardStyles.topRow}>
                    <Text style={Typography.h3} numberOfLines={1}>{colis.nom}</Text>
                    <View style={[cardStyles.statusBadge, { backgroundColor: color + '22', borderColor: color }]}>
                        <Text style={[cardStyles.statusText, { color }]}>{colis.statut.toUpperCase()}</Text>
                    </View>
                </View>
                <Text style={Typography.bodySmall} numberOfLines={1}>
                    {colis.adresse_normalisee || colis.adresse}
                </Text>
                <Text style={Typography.caption}>{colis.code_postal} {colis.ville}</Text>
                <View style={cardStyles.metaRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        {colis.lat
                            ? <MapPin size={12} color={Colors.success} weight="fill" />
                            : <Warning size={12} color={Colors.error} weight="bold" />}
                        <Text style={[Typography.caption, { color: colis.lat ? Colors.success : Colors.error }]}>
                            {colis.lat ? 'GPS OK' : 'GPS —'}
                        </Text>
                    </View>
                    {colis.time_window_start && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                            <Clock size={12} color={Colors.warning} weight="bold" />
                            <Text style={[Typography.caption, { color: Colors.warning }]}>
                                {colis.time_window_start}–{colis.time_window_end}
                            </Text>
                        </View>
                    )}
                </View>
            </View>
            <TouchableOpacity onPress={onDelete} style={cardStyles.deleteBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Trash size={18} color={Colors.error} weight="bold" />
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.sm,
    },
    filterRow: {
        flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: Spacing.sm,
        marginBottom: Spacing.sm, flexWrap: 'wrap',
    },
    filterTab: {
        paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.full,
        backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.borderLight,
    },
    filterTabActive: { backgroundColor: Colors.accent + '22', borderColor: Colors.accent },
    filterText: { color: Colors.textSecondary, fontSize: 11, fontWeight: '600' },
    filterTextActive: { color: Colors.accentLight },
    empty: { alignItems: 'center', paddingTop: 60, gap: 8 },
});

const cardStyles = StyleSheet.create({
    card: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.md,
        flexDirection: 'row', gap: Spacing.sm, borderWidth: 1, borderColor: Colors.borderLight,
        alignItems: 'center',
    },
    topRow: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'center', gap: 4, flexWrap: 'wrap',
    },
    statusBadge: {
        paddingHorizontal: 7, paddingVertical: 2, borderRadius: Radius.full, borderWidth: 1,
    },
    statusText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
    metaRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    deleteBtn: { padding: 4 },
    deleteIcon: { fontSize: 18 },
});
