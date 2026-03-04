import React, { useCallback, useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowClockwise, CheckCircle, Warning } from 'phosphor-react-native';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';
import { getApiErrorMessage, listFailed, retryColis } from '../services/api';
import { FailedColis } from '../types/api';

const REASON_LABELS: Record<string, string> = {
    absent: 'Absent',
    wrong_address: 'Mauvaise adresse',
    damaged: 'Endommage',
    refused: 'Refuse',
    other: 'Autre',
};

const REASON_ICONS: Record<string, string> = {
    absent: 'X',
    wrong_address: '!',
    damaged: '#',
    refused: 'R',
    other: '?',
};

interface Props {
    onBack?: () => void;
}

export default function FailedDeliveriesScreen({ onBack }: Props) {
    const [failed, setFailed] = useState<FailedColis[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        try {
            const data = await listFailed();
            setFailed(data);
        } catch (e: unknown) {
            Alert.alert('Erreur', getApiErrorMessage(e, 'Impossible de charger les echecs.'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleRetry = async (colisId: string, colisNom: string) => {
        Alert.alert('Replanifier ?', `Remettre "${colisNom}" en attente de livraison ?`, [
            { text: 'Annuler', style: 'cancel' },
            {
                text: 'Replanifier',
                onPress: async () => {
                    setActionLoading(colisId);
                    try {
                        await retryColis(colisId);
                        await loadData();
                        Alert.alert('Succes', 'Le colis a ete replanifie.');
                    } catch (err: unknown) {
                        Alert.alert('Erreur', getApiErrorMessage(err, 'Impossible de replanifier.'));
                    } finally {
                        setActionLoading(null);
                    }
                },
            },
        ]);
    };

    if (loading) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={Colors.accent} />
                    <Text style={[Typography.bodySmall, { marginTop: 12 }]}>Chargement des echecs...</Text>
                </View>
            </Screen>
        );
    }

    return (
        <Screen>
            <View style={styles.header}>
                <View>
                    <Text style={Typography.h2}>Echecs de livraison</Text>
                    <Text style={Typography.bodySmall}>{failed.length} colis a traiter</Text>
                </View>
                {onBack && (
                    <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
                        <Text style={styles.backText}>Retour</Text>
                    </TouchableOpacity>
                )}
            </View>

            {failed.length === 0 ? (
                <View style={styles.emptyState}>
                    <CheckCircle size={52} color={Colors.success} weight="duotone" style={{ marginBottom: 12 }} />
                    <Text style={Typography.h3}>Aucun echec</Text>
                    <Text style={[Typography.bodySmall, { marginTop: 8, textAlign: 'center', paddingHorizontal: 32 }]}>Tous les colis ont ete livres avec succes.</Text>
                </View>
            ) : (
                <FlatList
                    data={failed}
                    keyExtractor={(item) => item.id}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => {
                                setRefreshing(true);
                                loadData();
                            }}
                            tintColor={Colors.accent}
                        />
                    }
                    contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.md, paddingBottom: 80 }}
                    renderItem={({ item }) => (
                        <FailedCard
                            colis={item}
                            onRetry={() => handleRetry(item.id, item.nom)}
                            loading={actionLoading === item.id}
                        />
                    )}
                />
            )}
        </Screen>
    );
}

function FailedCard({
    colis,
    onRetry,
    loading,
}: {
    colis: FailedColis;
    onRetry: () => void;
    loading: boolean;
}) {
    const reasonIcon = REASON_ICONS[colis.reason] || '?';
    const reasonLabel = REASON_LABELS[colis.reason] || colis.reason;

    return (
        <View style={styles.card}>
            <View style={styles.cardHeader}>
                <View style={styles.iconContainer}>
                    <Text style={styles.icon}>{reasonIcon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={Typography.h3}>{colis.nom}</Text>
                    <Text style={Typography.bodySmall}>{colis.adresse}</Text>
                    <Text style={[Typography.caption, { color: Colors.textMuted }]}>
                        {colis.code_postal} {colis.ville}
                    </Text>
                </View>
                <View style={styles.attemptsBadge}>
                    <Text style={styles.attemptsText}>{colis.failure_attempts}</Text>
                    <Text style={styles.attemptsLabel}>tentative{colis.failure_attempts > 1 ? 's' : ''}</Text>
                </View>
            </View>

            <View style={styles.reasonSection}>
                <Text style={styles.reasonLabel}>Raison : {reasonLabel}</Text>
                {colis.failure_attempts >= 3 && (
                    <View style={styles.warningBanner}>
                        <Warning size={14} color={Colors.warning} weight="bold" />
                        <Text style={[Typography.caption, { color: Colors.warning, marginLeft: 4 }]}>Plusieurs echecs - appelez le client</Text>
                    </View>
                )}
            </View>

            <TouchableOpacity onPress={onRetry} disabled={loading} activeOpacity={0.85} style={styles.retryBtn}>
                <LinearGradient colors={['#10B981', '#059669']} style={styles.retryGradient}>
                    {loading ? (
                        <ActivityIndicator color="#fff" size="small" />
                    ) : (
                        <>
                            <ArrowClockwise size={16} color="#fff" weight="bold" />
                            <Text style={styles.retryText}>Replanifier</Text>
                        </>
                    )}
                </LinearGradient>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: Spacing.lg,
        paddingBottom: Spacing.sm,
    },
    backBtn: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.borderLight,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    backText: { ...Typography.caption, color: Colors.accentLight, fontWeight: '700' },
    emptyState: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: Spacing.xl,
    },
    card: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.lg,
        padding: Spacing.md,
        borderWidth: 1,
        borderColor: Colors.error + '40',
        gap: Spacing.md,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: Spacing.md,
    },
    iconContainer: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: Colors.error + '20',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: Colors.error + '40',
    },
    icon: { fontSize: 20 },
    attemptsBadge: {
        alignItems: 'center',
        backgroundColor: Colors.bgElevated,
        borderRadius: Radius.md,
        padding: 6,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    attemptsText: { ...Typography.h3, color: Colors.error, fontSize: 18 },
    attemptsLabel: { ...Typography.caption, color: Colors.textMuted },
    reasonSection: { gap: Spacing.sm },
    reasonLabel: { ...Typography.bodySmall, color: Colors.textSecondary },
    warningBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.warning + '15',
        borderRadius: Radius.md,
        padding: Spacing.sm,
        borderWidth: 1,
        borderColor: Colors.warning + '40',
    },
    retryBtn: { borderRadius: Radius.md, overflow: 'hidden' },
    retryGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
    },
    retryText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});

