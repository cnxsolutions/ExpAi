import React, { useEffect, useState, useCallback } from 'react';
import {
    View, Text, FlatList, TouchableOpacity,
    StyleSheet, ActivityIndicator, RefreshControl, Alert, Modal,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import {
    Truck, CheckCircle, Clock, ChatCircle, Warning,
    Play, ListBullets, ArrowClockwise, CheckFat, Camera, X,
} from 'phosphor-react-native';
import { getApiErrorMessage, getTournee, listTournees, markDelivered, startTournee, uploadProof } from '../services/api';
import offlineService from '../services/offlineService';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';
import { TourneeColis, TourneeDetail, TourneeSummary } from '../types/api';

interface Props {
    /** null = auto-fetch today's assigned tournée */
    tourneeId: string | null;
    onStopPress: (colis: TourneeColis) => void;
    /** Callback with resolved tournee UUID once fetched */
    onTourneeLoaded?: (id: string) => void;
}

export default function TourneeScreen({ tourneeId, onStopPress, onTourneeLoaded }: Props) {
    const [tournee, setTournee] = useState<TourneeDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [proofModalVisible, setProofModalVisible] = useState(false);
    const [selectedColis, setSelectedColis] = useState<Pick<TourneeColis, 'id' | 'nom'> | null>(null);
    const [capturingProof, setCapturingProof] = useState(false);

    const fetchTournee = useCallback(async () => {
        setError(null);
        try {
            let data: TourneeDetail;

            if (tourneeId) {
                // Direct fetch by ID
                data = await getTournee(tourneeId);
            } else {
                // Auto-resolve: fetch today's assigned tournée in priority order
                const today = new Date().toISOString().split('T')[0];
                const list = await listTournees(today);
                // Priority: in_progress > ready > optimized (most actionable first)
                const active =
                    list.find((t: TourneeSummary) => t.statut === 'in_progress') ||
                    list.find((t: TourneeSummary) => t.statut === 'ready') ||
                    list.find((t: TourneeSummary) => t.statut === 'optimized') ||
                    list.find((t: TourneeSummary) => t.statut === 'draft');
                if (!active) {
                    setTournee(null);
                    setLoading(false);
                    setRefreshing(false);
                    return;
                }
                data = await getTournee(active.id);
                onTourneeLoaded?.(active.id);
            }

            setTournee(data);
        } catch (e: any) {
            setTournee(prev => {
                if (!prev) {
                    setError(getApiErrorMessage(e, 'Impossible de charger la tournee. Verifiez votre connexion.'));
                } else if (e?.response) {
                    setError(getApiErrorMessage(e, 'Impossible de rafraîchir la tournee.'));
                }
                return prev;
            });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [tourneeId, onTourneeLoaded]);

    useEffect(() => { fetchTournee(); }, [fetchTournee]);

    const handleDeliver = async (colisId: string, colisNom: string) => {
        setSelectedColis({ id: colisId, nom: colisNom });
        setProofModalVisible(true);
    };

    const captureProof = async () => {
        if (!selectedColis) return;

        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert(
                    'Caméra indisponible',
                    'Voulez-vous continuer sans preuve photo ?',
                    [
                        { text: 'Annuler', style: 'cancel' },
                        {
                            text: 'Continuer',
                            onPress: async () => {
                                try {
                                    await markDelivered(selectedColis.id);
                                } catch {
                                    await offlineService.enqueue(`/api/colis/${selectedColis.id}/deliver`, 'PATCH');
                                }
                                setProofModalVisible(false);
                                setTournee(prev => {
                                    if (!prev) return prev;
                                    return {
                                        ...prev,
                                        colis: prev.colis.map(c => c.id === selectedColis.id ? { ...c, statut: 'delivered' } : c)
                                    };
                                });
                                setSelectedColis(null);
                            },
                        },
                    ]
                );
                return;
            }

            setCapturingProof(true);
            const result = await ImagePicker.launchCameraAsync({
                mediaTypes: 'images',
                quality: 0.85,
                allowsEditing: false,
            });

            if (!result.canceled && result.assets[0]) {
                let proofLat: number | undefined;
                let proofLng: number | undefined;
                try {
                    // Get current location
                    let location: Awaited<ReturnType<typeof Location.getCurrentPositionAsync>> | null = null;
                    try {
                        const { status } = await Location.requestForegroundPermissionsAsync();
                        if (status === 'granted') {
                            location = await Location.getCurrentPositionAsync({});
                            proofLat = location?.coords?.latitude;
                            proofLng = location?.coords?.longitude;
                        }
                    } catch (e) {
                        console.warn('Location not available for proof');
                    }

                    // Upload proof with location
                    await uploadProof(
                        selectedColis.id,
                        result.assets[0].uri,
                        proofLat,
                        proofLng
                    );

                    // Mark as delivered
                    await markDelivered(selectedColis.id);
                    setProofModalVisible(false);
                    setTournee(prev => {
                        if (!prev) return prev;
                        return {
                            ...prev,
                            colis: prev.colis.map(c => c.id === selectedColis?.id ? { ...c, statut: 'delivered' } : c)
                        };
                    });
                    setSelectedColis(null);
                } catch {
                    Alert.alert(
                        'Preuve non envoyée',
                        "Impossible d'envoyer la preuve. Continuer la livraison sans photo ?",
                        [
                            { text: 'Annuler', style: 'cancel' },
                            {
                                text: 'Continuer',
                                onPress: async () => {
                                    await offlineService.cache(`proof_missing_${selectedColis.id}_${Date.now()}`, {
                                        colis_id: selectedColis.id,
                                        image_uri: result.assets[0].uri,
                                        lat: proofLat,
                                        lng: proofLng,
                                        created_at: new Date().toISOString(),
                                    });
                                    try {
                                        await markDelivered(selectedColis.id);
                                    } catch {
                                        await offlineService.enqueue(`/api/colis/${selectedColis.id}/deliver`, 'PATCH');
                                    }
                                    setProofModalVisible(false);
                                    setTournee(prev => {
                                        if (!prev) return prev;
                                        return {
                                            ...prev,
                                            colis: prev.colis.map(c => c.id === selectedColis.id ? { ...c, statut: 'delivered' } : c)
                                        };
                                    });
                                    setSelectedColis(null);
                                },
                            },
                        ]
                    );
                }
            }
        } catch (e) {
            Alert.alert('Erreur', 'Impossible d\'accéder à la caméra.');
        } finally {
            setCapturingProof(false);
        }
    };

    const handleStart = async () => {
        if (!tournee?.id) return;
        Alert.alert(
            '▶ Démarrer la tournée ?',
            `${tournee.zone_name || 'Tournée'} · ${tournee.colis?.length ?? 0} arrêts`,
            [
                { text: 'Annuler', style: 'cancel' },
                {
                    text: 'Démarrer',
                    onPress: async () => {
                        try {
                            await startTournee(tournee.id);
                            fetchTournee(); // Reload with in_progress status
                        } catch (err) {
                            Alert.alert('Erreur', getApiErrorMessage(err, 'Demarrage impossible.'));
                        }
                    },
                },
            ]
        );
    };

    // ── States ────────────────────────────────────────────────────────────────
    if (loading) {
        return (
            <Screen>
                <View style={[styles.container, styles.centered]}>
                    <ActivityIndicator size="large" color={Colors.accent} />
                    <Text style={[Typography.bodySmall, { marginTop: 12 }]}>Chargement de la tournée…</Text>
                </View>
            </Screen>
        );
    }

    if (error) {
        return (
            <Screen>
                <View style={[styles.container, styles.centered]}>
                    <Warning size={48} color={Colors.warning} weight="duotone" style={{ marginBottom: 16 }} />
                    <Text style={Typography.h3}>{error}</Text>
                    <TouchableOpacity onPress={() => { setLoading(true); fetchTournee(); }} style={styles.retryBtn}>
                        <ArrowClockwise size={16} color={Colors.accentLight} weight="bold" style={{ marginRight: 6 }} />
                        <Text style={styles.retryText}>Réessayer</Text>
                    </TouchableOpacity>
                </View>
            </Screen>
        );
    }

    if (!tournee) {
        return (
            <Screen>
                <View style={[styles.container, styles.centered]}>
                    <ListBullets size={52} color={Colors.accent} weight="duotone" style={{ marginBottom: 16 }} />
                    <Text style={Typography.h3}>Aucune tournée aujourd'hui</Text>
                    <Text style={[Typography.bodySmall, { marginTop: 8, textAlign: 'center', paddingHorizontal: 32 }]}>
                        Votre responsable n'a pas encore assigné de tournée pour aujourd'hui.
                    </Text>
                    <TouchableOpacity
                        onPress={() => { setLoading(true); fetchTournee(); }}
                        style={styles.retryBtn}
                    >
                        <Text style={styles.retryText}>Rafraîchir</Text>
                    </TouchableOpacity>
                </View>
            </Screen>
        );
    }

    // ── Data ──────────────────────────────────────────────────────────────────
    const colis: TourneeColis[] = tournee?.colis || [];
    const delivered = colis.filter(c => c.statut === 'delivered').length;
    const progress = colis.length > 0 ? delivered / colis.length : 0;
    const allDone = delivered === colis.length && colis.length > 0;

    return (
        <Screen>
            <View style={styles.container}>
                {/* Header */}
                <View style={styles.header}>
                    <View>
                        <Text style={Typography.h2}>Ma tournée</Text>
                        <Text style={Typography.bodySmall}>{tournee?.date} · {colis.length} arrêts</Text>
                    </View>
                    <View style={[styles.progressBubble, allDone && styles.progressBubbleDone]}>
                        <Text style={[styles.progressText, allDone && { color: Colors.success }]}>
                            {delivered}/{colis.length}
                        </Text>
                        <Text style={[Typography.caption, { color: allDone ? Colors.success : Colors.textMuted }]}>
                            livrés
                        </Text>
                    </View>
                </View>

                {/* Progress bar */}
                <View style={styles.progressBar}>
                    <LinearGradient
                        colors={allDone ? ['#10B981', '#059669'] : ['#7C3AED', '#4F46E5']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={[styles.progressFill, { width: `${progress * 100}%` }]}
                    />
                </View>

                {/* Status-aware action strip */}
                {tournee?.statut === 'ready' && (
                    <TouchableOpacity onPress={handleStart} activeOpacity={0.85} style={styles.startBtn}>
                        <LinearGradient colors={['#10B981', '#059669']} style={styles.startGradient}>
                            <Play size={18} color="#fff" weight="fill" />
                            <Text style={styles.startText}>Démarrer la tournée</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                )}
                {tournee?.statut === 'in_progress' && !allDone && (
                    <View style={styles.inProgressBanner}>
                        <Truck size={16} color={Colors.accentLight} weight="fill" style={{ marginRight: 6 }} />
                        <Text style={styles.inProgressText}>Tournée en cours</Text>
                    </View>
                )}
                {allDone && (
                    <View style={[styles.inProgressBanner, { backgroundColor: Colors.success + '20', borderColor: Colors.success + '60' }]}>
                        <CheckFat size={16} color={Colors.success} weight="fill" style={{ marginRight: 6 }} />
                        <Text style={[styles.inProgressText, { color: Colors.success }]}>Toutes les livraisons effectuées !</Text>
                    </View>
                )}


                {/* Stop list */}
                <FlatList
                    data={colis}
                    keyExtractor={(item) => item.id}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => { setRefreshing(true); fetchTournee(); }}
                            tintColor={Colors.accent}
                        />
                    }
                    contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm, paddingBottom: 24 }}
                    renderItem={({ item, index }) => (
                        <StopCard
                            colis={item}
                            index={index + 1}
                            onPress={() => onStopPress(item)}
                            onDeliver={() => handleDeliver(item.id, item.nom)}
                        />
                    )}
                />
            </View>

            {/* Proof Photo Modal */}
            <Modal
                visible={proofModalVisible}
                animationType="slide"
                transparent
                onRequestClose={() => setProofModalVisible(false)}
            >
                <View style={proofStyles.modalOverlay}>
                    <View style={proofStyles.modalSheet}>
                        <View style={proofStyles.modalHeader}>
                            <Camera size={24} color={Colors.accentLight} weight="duotone" />
                            <Text style={Typography.h3}>Preuve de livraison</Text>
                            <TouchableOpacity onPress={() => setProofModalVisible(false)}>
                                <X size={20} color={Colors.textMuted} weight="bold" />
                            </TouchableOpacity>
                        </View>

                        <View style={proofStyles.modalContent}>
                            <View style={proofStyles.iconContainer}>
                                <Camera size={64} color={Colors.accent} weight="duotone" />
                            </View>

                            <Text style={[Typography.h3, { textAlign: 'center', marginTop: 16 }]}>
                                {selectedColis?.nom}
                            </Text>
                            <Text style={[Typography.bodySmall, { textAlign: 'center', color: Colors.textMuted }]}>
                                Prenez une photo du colis livré comme preuve
                            </Text>

                            <TouchableOpacity
                                onPress={captureProof}
                                disabled={capturingProof}
                                activeOpacity={0.85}
                                style={{ marginTop: 24 }}
                            >
                                <LinearGradient
                                    colors={['#7C3AED', '#4F46E5']}
                                    style={proofStyles.captureBtn}
                                >
                                    {capturingProof ? (
                                        <ActivityIndicator color="#fff" />
                                    ) : (
                                        <>
                                            <Camera size={20} color="#fff" weight="fill" style={{ marginRight: 8 }} />
                                            <Text style={proofStyles.captureBtnText}>Prendre la photo</Text>
                                        </>
                                    )}
                                </LinearGradient>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={() => setProofModalVisible(false)}
                                style={{ marginTop: 12 }}
                            >
                                <Text style={[Typography.bodySmall, { color: Colors.textMuted }]}>
                                    Annuler
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </Screen >
    );
}

function StopCard({ colis, index, onPress, onDeliver }: {
    colis: TourneeColis; index: number; onPress: () => void; onDeliver: () => void;
}) {
    const delivered = colis.statut === 'delivered';
    return (
        <TouchableOpacity onPress={onPress} activeOpacity={0.85} disabled={delivered}>
            <View style={[cardStyles.card, delivered && cardStyles.cardDelivered]}>
                {/* Index / done indicator */}
                <View style={[cardStyles.indexCircle, delivered && cardStyles.indexCircleDone]}>
                    {delivered
                        ? <CheckCircle size={20} color={Colors.success} weight="fill" />
                        : <Text style={cardStyles.indexText}>{index}</Text>
                    }
                </View>

                {/* Info */}
                <View style={{ flex: 1 }}>
                    <Text style={[Typography.h3, delivered && { color: Colors.textMuted }]} numberOfLines={1}>
                        {colis.nom}
                    </Text>
                    <Text style={Typography.bodySmall} numberOfLines={1}>
                        {colis.adresse_normalisee || colis.adresse}
                    </Text>
                    <Text style={[Typography.caption, { color: Colors.textMuted }]}>
                        {colis.code_postal} {colis.ville}
                    </Text>
                    {colis.time_window_start && !delivered && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                            <Clock size={12} color={Colors.warning} weight="bold" />
                            <Text style={[Typography.caption, { color: Colors.warning }]}>
                                {colis.time_window_start} – {colis.time_window_end}
                            </Text>
                        </View>
                    )}
                    {colis.instructions && !delivered && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                            <ChatCircle size={12} color={Colors.textSecondary} weight="bold" />
                            <Text style={[Typography.caption, { color: Colors.textSecondary }]} numberOfLines={1}>
                                {colis.instructions}
                            </Text>
                        </View>
                    )}
                </View>

                {/* Deliver button — only when not delivered */}
                {!delivered && (
                    <TouchableOpacity onPress={onDeliver} style={cardStyles.deliverBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <LinearGradient colors={['#10B981', '#059669']} style={cardStyles.deliverGrad}>
                            <CheckFat size={20} color="#fff" weight="bold" />
                        </LinearGradient>
                    </TouchableOpacity>
                )}
            </View>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    centered: { justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        padding: Spacing.lg, paddingBottom: Spacing.sm,
    },
    progressBubble: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: 10,
        alignItems: 'center', minWidth: 60, borderWidth: 1, borderColor: Colors.borderLight,
    },
    progressBubbleDone: { borderColor: Colors.success + '60' },
    progressText: { ...Typography.h3, color: Colors.accent },
    progressBar: {
        height: 4, flexDirection: 'row', marginHorizontal: Spacing.lg,
        borderRadius: Radius.full, overflow: 'hidden', backgroundColor: Colors.bgElevated,
        marginBottom: Spacing.sm,
    },
    progressFill: { borderRadius: Radius.full },
    doneBanner: {
        marginHorizontal: Spacing.lg, marginBottom: Spacing.sm,
        backgroundColor: Colors.success + '15', borderRadius: Radius.md,
        padding: Spacing.sm, alignItems: 'center', borderWidth: 1, borderColor: Colors.success + '40',
    },
    doneBannerText: { color: Colors.success, fontWeight: '700', fontSize: 14 },
    startBtn: { marginHorizontal: Spacing.lg, marginBottom: Spacing.sm, borderRadius: Radius.lg, overflow: 'hidden' },
    startGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
    startIcon: { fontSize: 16, color: '#fff' },
    startText: { color: '#fff', fontSize: 16, fontWeight: '700' },
    inProgressBanner: {
        marginHorizontal: Spacing.lg, marginBottom: Spacing.sm,
        backgroundColor: Colors.accent + '15', borderRadius: Radius.md,
        padding: Spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: Colors.accent + '40',
    },
    inProgressText: { color: Colors.accentLight, fontWeight: '700', fontSize: 14 },
    retryBtn: {
        marginTop: 20, backgroundColor: Colors.accent + '22', borderRadius: Radius.md,
        paddingHorizontal: 24, paddingVertical: 12, borderWidth: 1, borderColor: Colors.accent,
        flexDirection: 'row', alignItems: 'center',
    },
    retryText: { color: Colors.accentLight, fontWeight: '700' },
});

const cardStyles = StyleSheet.create({
    card: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.md,
        flexDirection: 'row', gap: Spacing.md, alignItems: 'center',
        borderWidth: 1, borderColor: Colors.borderLight,
    },
    cardDelivered: { opacity: 0.45, borderColor: Colors.borderLight },
    indexCircle: {
        width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.accent + '22',
        alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: Colors.accent,
    },
    indexCircleDone: { backgroundColor: Colors.success + '22', borderColor: Colors.success },
    indexText: { color: Colors.accent, fontWeight: '700', fontSize: 14 },
    deliverBtn: { borderRadius: Radius.md, overflow: 'hidden' },
    deliverGrad: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    deliverText: { fontSize: 20, color: '#fff' },
});

const proofStyles = StyleSheet.create({
    modalOverlay: {
        flex: 1, justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalSheet: {
        backgroundColor: Colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
        borderWidth: 1, borderColor: Colors.borderLight,
    },
    modalHeader: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.borderLight,
    },
    modalContent: {
        padding: Spacing.xl, alignItems: 'center',
    },
    iconContainer: {
        width: 120, height: 120, borderRadius: 60,
        backgroundColor: Colors.accent + '20', alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: Colors.accent,
    },
    captureBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: 32, paddingVertical: 16, borderRadius: Radius.lg,
        width: '100%',
    },
    captureBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
