import React, { useState } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity,
    Linking, ScrollView, Image, Alert, Modal, TextInput, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
    Hourglass, Truck, CheckCircle, XCircle, Phone,
    FileText, Package, MapPin, Warning, Clock, NavigationArrow, ArrowLeft,
    ChatCircleText, Camera, X, AppleLogo, MapTrifold,
} from 'phosphor-react-native';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';
import { getApiErrorMessage, markFailed } from '../services/api';
import { DeliveryColisDetail } from '../types/api';
import offlineService from '../services/offlineService';

interface Props {
    colis: DeliveryColisDetail;
    onBack: () => void;
    onRefresh?: () => void;
}

export default function DeliveryDetailScreen({ colis, onBack, onRefresh }: Props) {
    const [failureModalVisible, setFailureModalVisible] = useState(false);
    const [selectedReason, setSelectedReason] = useState<string>('');
    const [failureDetails, setFailureDetails] = useState('');
    const [submittingFailure, setSubmittingFailure] = useState(false);

    const failureReasons = [
        { value: 'absent', label: 'Destinataire absent', icon: '🏠' },
        { value: 'wrong_address', label: 'Adresse incorrecte', icon: '📍' },
        { value: 'damaged', label: 'Colis endommagé', icon: '📦' },
        { value: 'refused', label: 'Refus du destinataire', icon: '🚫' },
        { value: 'other', label: 'Autre raison', icon: '❓' },
    ];

    const openMaps = (app: 'google' | 'waze' | 'apple' = 'google') => {
        if (!colis.lat || !colis.lng) {
            Alert.alert('Navigation impossible', 'Coordonnées GPS manquantes pour ce colis.');
            return;
        }

        const dest = `${colis.lat},${colis.lng}`;
        let url: string;

        switch (app) {
            case 'waze':
                url = `https://waze.com/ul?ll=${colis.lat},${colis.lng}&navigate=yes`;
                break;
            case 'apple':
                url = `http://maps.apple.com/?daddr=${dest}`;
                break;
            default:
                url = `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
        }

        Linking.openURL(url).catch(() =>
            Alert.alert('Erreur', `Impossible d'ouvrir ${app === 'waze' ? 'Waze' : app === 'apple' ? 'Apple Maps' : 'Google Maps'}.`)
        );
    };

    const callPhone = () => {
        const tel = colis.telephone?.replace(/\s/g, '');
        if (!tel) {
            Alert.alert('Aucun numéro', 'Ce destinataire n\'a pas de numéro de téléphone enregistré.');
            return;
        }
        Linking.openURL(`tel:${tel}`).catch(() =>
            Alert.alert('Erreur', "Impossible de lancer l'appel.")
        );
    };

    const sendSMS = () => {
        const tel = colis.telephone?.replace(/\s/g, '');
        if (!tel) {
            Alert.alert('Aucun numéro', 'Ce destinataire n\'a pas de numéro de téléphone enregistré.');
            return;
        }
        const message = encodeURIComponent("Bonjour, votre livreur LivrAI arrive devant chez vous. Merci de votre disponibilité.");
        Linking.openURL(`sms:${tel}?body=${message}`).catch(() =>
            Alert.alert('Erreur', "Impossible d'envoyer le SMS.")
        );
    };

    const submitFailure = async () => {
        if (!selectedReason) {
            Alert.alert('Raison requise', 'Veuillez sélectionner une raison de l\'échec.');
            return;
        }

        setSubmittingFailure(true);
        try {
            await markFailed(colis.id, selectedReason, failureDetails || undefined);
            setFailureModalVisible(false);
            setSelectedReason('');
            setFailureDetails('');
            Alert.alert('Échec signalé', 'Le colis a été marqué comme échoué.');
            onRefresh?.();
        } catch (err: any) {
            if (!err?.response || err.message === 'Network Error') {
                await offlineService.enqueue(`/api/colis/${colis.id}/fail`, 'PATCH', {
                    reason: selectedReason,
                    details: failureDetails || undefined
                });
                setFailureModalVisible(false);
                setSelectedReason('');
                setFailureDetails('');
                Alert.alert('Hors ligne', 'Le colis a été marqué comme échoué localement. Il sera synchronisé dès le retour de la connexion.');
                onRefresh?.();
            } else {
                Alert.alert('Erreur', getApiErrorMessage(err, 'Impossible de signaler l\'echec.'));
            }
        } finally {
            setSubmittingFailure(false);
        }
    };

    const addressDisplay = colis.adresse_normalisee || colis.adresse;
    const hasPhone = Boolean(colis.telephone?.trim());
    const hasGps = Boolean(colis.lat && colis.lng);

    const statusConfig: Record<string, { color: string; label: string; Icon: React.ComponentType<{ size: number; color: string; weight?: 'fill' }> }> = {
        pending: { color: Colors.warning, label: 'En attente', Icon: Hourglass },
        assigned: { color: Colors.info, label: 'En cours', Icon: Truck },
        delivered: { color: Colors.success, label: 'Livré', Icon: CheckCircle },
        failed: { color: Colors.error, label: 'Échec', Icon: XCircle },
    };
    const status = statusConfig[colis.statut] || { color: Colors.textMuted, label: colis.statut, Icon: Package };

    return (
        <Screen>
            <ScrollView contentContainerStyle={styles.content}>
                {/* Back */}
                <TouchableOpacity
                    onPress={onBack}
                    style={styles.backBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <ArrowLeft size={16} color={Colors.accentLight} weight="bold" />
                        <Text style={styles.backText}>Retour à la tournée</Text>
                    </View>
                </TouchableOpacity>

                {/* Status badge */}
                <View style={[styles.statusBadge, { borderColor: status.color, backgroundColor: status.color + '20' }]}>
                    <status.Icon size={14} color={status.color} weight="fill" />
                    <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
                </View>

                {/* Bordereau image */}
                {colis.image_url ? (
                    <View style={styles.imageContainer}>
                        <Image
                            source={{ uri: colis.image_url }}
                            style={styles.bordereauImage}
                            resizeMode="cover"
                        />
                        <View style={styles.imageOverlay}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <FileText size={12} color="#fff" weight="bold" />
                                <Text style={Typography.caption}>Bordereau original</Text>
                            </View>
                        </View>
                    </View>
                ) : (
                    <View style={[styles.imageContainer, styles.imagePlaceholder]}>
                        <Package size={44} color={Colors.textMuted} weight="duotone" />
                        <Text style={Typography.bodySmall}>Pas d'image disponible</Text>
                    </View>
                )}

                {/* Recipient */}
                <View style={styles.card}>
                    <Text style={styles.sectionLabel}>DESTINATAIRE</Text>
                    <Text style={Typography.h2}>{colis.nom}</Text>
                    {hasPhone && (
                        <TouchableOpacity onPress={callPhone} style={styles.phoneBtn} activeOpacity={0.8}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Phone size={16} color={Colors.accentLight} weight="fill" />
                                <Text style={styles.phoneText}>{colis.telephone}</Text>
                            </View>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Address */}
                <View style={styles.card}>
                    <Text style={styles.sectionLabel}>ADRESSE</Text>
                    <Text style={Typography.body}>{addressDisplay}</Text>
                    <Text style={Typography.bodySmall}>{colis.code_postal} {colis.ville}</Text>
                    {colis.time_window_start && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                            <Clock size={13} color={Colors.warning} weight="bold" />
                            <Text style={[Typography.caption, { color: Colors.warning }]}>
                                Créneau : {colis.time_window_start} – {colis.time_window_end}
                            </Text>
                        </View>
                    )}
                    {!hasGps && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                            <Warning size={13} color={Colors.error} weight="bold" />
                            <Text style={[Typography.caption, { color: Colors.error }]}>
                                Coordonnées GPS non disponibles
                            </Text>
                        </View>
                    )}
                </View>

                {/* Instructions — only if non-empty */}
                {Boolean(colis.instructions?.trim()) && (
                    <View style={[styles.card, styles.instructionsCard]}>
                        <Text style={styles.sectionLabel}>INSTRUCTIONS</Text>
                        <Text style={[Typography.body, { color: Colors.warning }]}>
                            {colis.instructions}
                        </Text>
                    </View>
                )}

                {/* Maps & Navigation — Module 10 Enhanced */}
                {hasGps && (
                    <View style={styles.navigationSection}>
                        <Text style={styles.sectionLabel}>NAVIGATION GPS</Text>
                        <View style={styles.navButtonsRow}>
                            <TouchableOpacity
                                onPress={() => openMaps('google')}
                                style={[styles.navBtn, styles.googleBtn]}
                                activeOpacity={0.8}
                            >
                                <MapTrifold size={20} color="#fff" weight="fill" />
                                <Text style={styles.navBtnText}>Google</Text>
                            </TouchableOpacity>
                            {Platform.OS === 'ios' && (
                                <TouchableOpacity
                                    onPress={() => openMaps('apple')}
                                    style={[styles.navBtn, styles.appleBtn]}
                                    activeOpacity={0.8}
                                >
                                    <AppleLogo size={20} color="#fff" weight="fill" />
                                    <Text style={styles.navBtnText}>Apple</Text>
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity
                                onPress={() => openMaps('waze')}
                                style={[styles.navBtn, styles.wazeBtn]}
                                activeOpacity={0.8}
                            >
                                <NavigationArrow size={20} color="#fff" weight="fill" />
                                <Text style={styles.navBtnText}>Waze</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}

                {/* Communication Actions */}
                <View style={styles.communicationSection}>
                    <Text style={styles.sectionLabel}>COMMUNICATION</Text>
                    <View style={styles.commButtonsRow}>
                        {hasPhone && (
                            <>
                                <TouchableOpacity
                                    onPress={callPhone}
                                    style={[styles.commBtn, styles.callBtn]}
                                    activeOpacity={0.8}
                                >
                                    <Phone size={18} color="#fff" weight="fill" />
                                    <Text style={styles.commBtnText}>Appeler</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={sendSMS}
                                    style={[styles.commBtn, styles.smsBtn]}
                                    activeOpacity={0.8}
                                >
                                    <ChatCircleText size={18} color="#fff" weight="fill" />
                                    <Text style={styles.commBtnText}>SMS Préavis</Text>
                                </TouchableOpacity>
                            </>
                        )}
                        {colis.statut !== 'delivered' && colis.statut !== 'failed' && (
                            <TouchableOpacity
                                onPress={() => setFailureModalVisible(true)}
                                style={[styles.commBtn, styles.failBtn]}
                                activeOpacity={0.8}
                            >
                                <XCircle size={18} color="#fff" weight="fill" />
                                <Text style={styles.commBtnText}>Signaler Problème</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </ScrollView>

            {/* Failure Report Modal */}
            <Modal
                visible={failureModalVisible}
                animationType="slide"
                transparent
                onRequestClose={() => setFailureModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalSheet}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalHandle} />
                            <View style={styles.modalTitleRow}>
                                <XCircle size={20} color={Colors.error} weight="fill" />
                                <Text style={Typography.h3}>Signaler un problème</Text>
                                <TouchableOpacity onPress={() => setFailureModalVisible(false)}>
                                    <X size={20} color={Colors.textMuted} weight="bold" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.md }}>
                            <Text style={Typography.bodySmall}>Sélectionnez la raison de l'échec de livraison :</Text>

                            {failureReasons.map(reason => (
                                <TouchableOpacity
                                    key={reason.value}
                                    onPress={() => setSelectedReason(reason.value)}
                                    style={[
                                        styles.reasonOption,
                                        selectedReason === reason.value && styles.reasonOptionSelected,
                                    ]}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.reasonIcon}>{reason.icon}</Text>
                                    <Text style={Typography.body}>{reason.label}</Text>
                                    {selectedReason === reason.value && (
                                        <View style={styles.checkCircle}>
                                            <CheckCircle size={16} color={Colors.success} weight="fill" />
                                        </View>
                                    )}
                                </TouchableOpacity>
                            ))}

                            <View style={{ gap: 6 }}>
                                <Text style={Typography.label}>Détails (optionnel)</Text>
                                <TextInput
                                    style={styles.detailsInput}
                                    placeholder="Décrivez le problème..."
                                    placeholderTextColor={Colors.textMuted}
                                    value={failureDetails}
                                    onChangeText={setFailureDetails}
                                    multiline
                                    numberOfLines={3}
                                />
                            </View>

                            <TouchableOpacity
                                onPress={submitFailure}
                                disabled={submittingFailure || !selectedReason}
                                activeOpacity={0.85}
                                style={{ marginTop: Spacing.sm }}
                            >
                                <LinearGradient
                                    colors={selectedReason ? ['#EF4444', '#DC2626'] : ['#6B7280', '#4B5563']}
                                    style={styles.submitBtn}
                                >
                                    {submittingFailure ? (
                                        <Text style={styles.submitBtnText}>Signalement...</Text>
                                    ) : (
                                        <Text style={styles.submitBtnText}>Confirmer l'échec</Text>
                                    )}
                                </LinearGradient>
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 80 },
    backBtn: { marginBottom: Spacing.xs },
    backText: { color: Colors.accentLight, fontSize: 16, fontWeight: '600' },
    statusBadge: {
        alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6,
        borderRadius: Radius.full, borderWidth: 1,
        flexDirection: 'row', alignItems: 'center', gap: 6,
    },
    statusText: { fontWeight: '700', fontSize: 13 },
    imageContainer: {
        borderRadius: Radius.lg, overflow: 'hidden', height: 180,
        backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.borderLight,
    },
    bordereauImage: { width: '100%', height: '100%' },
    imageOverlay: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        backgroundColor: 'rgba(0,0,0,0.55)', padding: Spacing.sm,
    },
    imagePlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 8 },
    card: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.lg,
        borderWidth: 1, borderColor: Colors.borderLight, gap: 6,
    },
    instructionsCard: { borderColor: Colors.warning + '40', backgroundColor: Colors.warning + '08' },
    sectionLabel: { ...Typography.label },
    phoneBtn: { marginTop: 4 },
    phoneText: { color: Colors.accentLight, fontSize: 16, fontWeight: '600' },
    navigationSection: { gap: Spacing.sm },
    navButtonsRow: { flexDirection: 'row', gap: Spacing.sm },
    navBtn: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 6, paddingVertical: 14, borderRadius: Radius.md,
    },
    navBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
    googleBtn: { backgroundColor: '#4285F4' },
    appleBtn: { backgroundColor: '#000' },
    wazeBtn: { backgroundColor: '#33CCFF' },
    communicationSection: { gap: Spacing.sm },
    commButtonsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
    commBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 6, paddingHorizontal: 16, paddingVertical: 12, borderRadius: Radius.md,
        minWidth: '30%',
    },
    commBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
    callBtn: { backgroundColor: Colors.success },
    smsBtn: { backgroundColor: Colors.info },
    failBtn: { backgroundColor: Colors.error },
    modalOverlay: {
        flex: 1, justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalSheet: {
        backgroundColor: Colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
        maxHeight: '85%', borderWidth: 1, borderColor: Colors.borderLight,
    },
    modalHeader: { padding: Spacing.lg, paddingBottom: Spacing.sm, gap: 12 },
    modalHandle: {
        width: 40, height: 4, borderRadius: 2,
        backgroundColor: Colors.borderLight, alignSelf: 'center',
    },
    modalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    reasonOption: {
        flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
        padding: Spacing.md, borderRadius: Radius.md,
        backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.borderLight,
    },
    reasonOptionSelected: {
        borderColor: Colors.error, backgroundColor: Colors.error + '15',
    },
    reasonIcon: { fontSize: 24 },
    checkCircle: { marginLeft: 'auto' },
    detailsInput: {
        backgroundColor: Colors.bgElevated, borderRadius: Radius.md,
        borderWidth: 1, borderColor: Colors.borderLight,
        paddingHorizontal: Spacing.md, paddingVertical: 12,
        color: Colors.text, fontSize: 15, minHeight: 80,
        textAlignVertical: 'top',
    },
    submitBtn: { borderRadius: Radius.lg, paddingVertical: 16, alignItems: 'center' },
    submitBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
