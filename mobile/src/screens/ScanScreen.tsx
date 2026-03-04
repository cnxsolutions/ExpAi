import React, { useState } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet,
    ActivityIndicator, ScrollView, Alert, Modal,
    TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import {
    Barcode, Images, Package, CheckCircle, Warning,
    MapPin, ListBullets, XCircle, PencilSimple, Clock, X,
} from 'phosphor-react-native';
import { scanBordereau, updateColisNotes } from '../services/api';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';

interface Props {
    onScanComplete: (colis: any) => void;
    onViewColis?: () => void;
}

type ScanResult = {
    colis: any;
    assigned: boolean;
    tournee_name: string | null;
    tournee_id: string | null;
    tournee_fill: number | null;
    tournee_max: number | null;
    warning: string | null;
};

// ── Time slot options ─────────────────────────────────────────────────────────
const TIME_SLOTS = [
    { label: 'Aucune contrainte', start: '', end: '' },
    { label: 'Matin (avant 12h)', start: '08:00:00', end: '12:00:00' },
    { label: 'Après-midi (13h–18h)', start: '13:00:00', end: '18:00:00' },
    { label: 'Avant 15h', start: '08:00:00', end: '15:00:00' },
    { label: 'Après 18h', start: '18:00:00', end: '21:00:00' },
    { label: 'Soir (18h–21h)', start: '18:00:00', end: '21:00:00' },
    { label: 'Journée complète', start: '08:00:00', end: '19:00:00' },
];

export default function ScanScreen({ onScanComplete, onViewColis }: Props) {
    const [loading, setLoading] = useState(false);
    const [scanCount, setScanCount] = useState(0);
    const [lastResult, setLastResult] = useState<ScanResult | null>(null);
    const [notesVisible, setNotesVisible] = useState(false);
    const [notesText, setNotesText] = useState('');
    const [selectedSlot, setSelectedSlot] = useState(0);
    const [savingNotes, setSavingNotes] = useState(false);

    const requestCameraPermission = async () => {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
            Alert.alert(
                'Permission requise',
                "L'accès à la caméra est nécessaire pour scanner les bordereaux.",
                [{ text: 'OK' }]
            );
            return false;
        }
        return true;
    };

    const pickImage = async () => {
        const granted = await requestCameraPermission();
        if (!granted) return;
        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: 'images',
            quality: 0.85,
        });
        if (!result.canceled && result.assets[0]) {
            await processImage(result.assets[0].uri, result.assets[0].fileName || 'bordereau.jpg');
        }
    };

    const pickFromGallery = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: 'images',
            quality: 0.85,
        });
        if (!result.canceled && result.assets[0]) {
            await processImage(result.assets[0].uri, result.assets[0].fileName || 'bordereau.jpg');
        }
    };

    const processImage = async (uri: string, fileName: string) => {
        setLoading(true);
        setLastResult(null);
        try {
            const data: ScanResult = await scanBordereau(uri, fileName);
            setLastResult(data);
            setScanCount(n => n + 1);
            // Pre-fill notes from OCR if extracted
            setNotesText(data.colis?.instructions || '');
            setSelectedSlot(0);
            onScanComplete(data.colis);
        } catch (err: any) {
            const detail = err?.response?.data?.detail || 'Erreur lors du scan.';
            const isDuplicate = detail.toLowerCase().includes('doublon') || detail.toLowerCase().includes('already exists');
            setLastResult({
                colis: null,
                assigned: false,
                tournee_name: null,
                tournee_id: null,
                tournee_fill: null,
                tournee_max: null,
                warning: isDuplicate ? 'Doublon — ce colis existe déjà' : detail,
            });
        } finally {
            setLoading(false);
        }
    };

    const saveNotes = async () => {
        if (!lastResult?.colis?.id) return;
        setSavingNotes(true);
        try {
            const slot = TIME_SLOTS[selectedSlot];
            await updateColisNotes(lastResult.colis.id, {
                instructions: notesText || undefined,
                time_window_start: slot.start || undefined,
                time_window_end: slot.end || undefined,
            });
            setNotesVisible(false);
            Alert.alert('Enregistré', 'Instructions et créneau mis à jour.');
        } catch {
            Alert.alert('Erreur', 'Impossible de sauvegarder les notes.');
        } finally {
            setSavingNotes(false);
        }
    };

    const fillLabel = lastResult?.tournee_fill != null && lastResult?.tournee_max
        ? ` (${lastResult.tournee_fill}/${lastResult.tournee_max})`
        : '';

    return (
        <Screen>
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

                {/* Header */}
                <View style={styles.header}>
                    <View>
                        <Text style={Typography.h2}>Scan arrivage</Text>
                        <Text style={Typography.bodySmall}>
                            {scanCount > 0 ? `${scanCount} colis scannés cette session` : 'Prêt à scanner'}
                        </Text>
                    </View>
                    {onViewColis && (
                        <TouchableOpacity onPress={onViewColis} style={styles.colisListBtn} activeOpacity={0.8}>
                            <ListBullets size={14} color={Colors.accentLight} weight="bold" />
                            <Text style={styles.colisListText}>Colis</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* ── HERO BUTTON ───────────────────────── */}
                <TouchableOpacity onPress={pickImage} disabled={loading} activeOpacity={0.88} style={styles.heroWrapper}>
                    <LinearGradient
                        colors={loading ? ['#3B1F7A', '#2B1B6B'] : ['#7C3AED', '#4F46E5']}
                        style={styles.heroGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                    >
                        {loading ? (
                            <>
                                <ActivityIndicator size="large" color="#fff" style={{ marginBottom: 16 }} />
                                <Text style={styles.heroTitle}>Analyse OCR…</Text>
                                <Text style={styles.heroSub}>Extraction + assignation automatique</Text>
                            </>
                        ) : (
                            <>
                                <View style={styles.heroIconRing}>
                                    <Barcode size={52} color="#fff" weight="duotone" />
                                </View>
                                <Text style={styles.heroTitle}>Commencer scan arrivage</Text>
                                <Text style={styles.heroSub}>Appuyez pour ouvrir l'appareil photo</Text>
                            </>
                        )}
                    </LinearGradient>
                </TouchableOpacity>

                {/* ── Gallery fallback ──────────────────── */}
                <TouchableOpacity onPress={pickFromGallery} disabled={loading} activeOpacity={0.8} style={styles.galleryBtn}>
                    <Images size={18} color={Colors.accentLight} weight="duotone" />
                    <Text style={styles.galleryText}>Importer depuis la galerie</Text>
                </TouchableOpacity>

                {/* ── Scan result ───────────────────────── */}
                {lastResult && !loading && (
                    <View style={[styles.resultCard, lastResult.assigned ? styles.resultOk : styles.resultWarn]}>
                        {lastResult.assigned ? (
                            <>
                                <View style={styles.resultRow}>
                                    <CheckCircle size={20} color={Colors.success} weight="fill" />
                                    <Text style={[styles.resultTitle, { color: Colors.success }]}>Assigné automatiquement</Text>
                                </View>
                                <View style={styles.tourneeTag}>
                                    <MapPin size={12} color={Colors.accentLight} weight="fill" />
                                    <Text style={styles.tourneeName}>{lastResult.tournee_name}{fillLabel}</Text>
                                </View>
                            </>
                        ) : (
                            <View style={styles.resultRow}>
                                <XCircle size={20} color={Colors.warning} weight="fill" />
                                <Text style={[styles.resultTitle, { color: Colors.warning, flex: 1 }]}>
                                    {lastResult.warning || 'Aucune tournée compatible'}
                                </Text>
                            </View>
                        )}

                        {lastResult.colis && (
                            <>
                                <View style={styles.divider} />
                                <ColisField label="Destinataire" value={lastResult.colis.nom} />
                                <ColisField label="Adresse" value={lastResult.colis.adresse} />
                                <ColisField label="CP / Ville" value={`${lastResult.colis.code_postal} ${lastResult.colis.ville}`} />
                                <View style={styles.gpsRow}>
                                    {lastResult.colis.lat
                                        ? <MapPin size={12} color={Colors.success} weight="fill" />
                                        : <Warning size={12} color={Colors.error} weight="bold" />}
                                    <Text style={[Typography.caption, { color: lastResult.colis.lat ? Colors.success : Colors.error, marginLeft: 4 }]}>
                                        {lastResult.colis.lat ? 'GPS OK' : 'GPS manquant'}
                                    </Text>
                                </View>

                                {/* Add notes button */}
                                <TouchableOpacity
                                    onPress={() => setNotesVisible(true)}
                                    style={styles.notesBtn}
                                    activeOpacity={0.8}
                                >
                                    <PencilSimple size={14} color={Colors.accentLight} weight="bold" />
                                    <Text style={styles.notesBtnText}>
                                        {notesText || selectedSlot > 0 ? 'Modifier le créneau / notes' : 'Ajouter créneau & notes'}
                                    </Text>
                                    {(notesText || selectedSlot > 0) && (
                                        <View style={styles.notesDot} />
                                    )}
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                )}

                {/* ── Tip (idle state) ─────────────────── */}
                {!loading && !lastResult && (
                    <View style={styles.tipCard}>
                        <Package size={36} color={Colors.textMuted} weight="duotone" style={{ marginBottom: 10 }} />
                        <Text style={[Typography.bodySmall, { textAlign: 'center', paddingHorizontal: 16 }]}>
                            Chaque bordereau est analysé par IA et assigné automatiquement à la bonne zone de tournée.
                        </Text>
                    </View>
                )}
            </ScrollView>

            {/* ── Notes Modal ───────────────────────────── */}
            <Modal visible={notesVisible} animationType="slide" transparent presentationStyle="overFullScreen">
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
                    <View style={styles.modalSheet}>
                        {/* Header */}
                        <View style={styles.modalHeader}>
                            <View style={styles.modalHandleBar} />
                            <View style={styles.modalTitleRow}>
                                <Clock size={18} color={Colors.accentLight} weight="duotone" />
                                <Text style={Typography.h3}>Créneau & notes de livraison</Text>
                                <TouchableOpacity onPress={() => setNotesVisible(false)}>
                                    <X size={20} color={Colors.textMuted} weight="bold" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        <ScrollView contentContainerStyle={{ padding: Spacing.lg, gap: Spacing.md }}>
                            {/* Time slots */}
                            <Text style={Typography.label}>CRÉNEAU HORAIRE</Text>
                            <View style={styles.slotsGrid}>
                                {TIME_SLOTS.map((slot, i) => (
                                    <TouchableOpacity
                                        key={i}
                                        onPress={() => setSelectedSlot(i)}
                                        style={[styles.slotChip, selectedSlot === i && styles.slotChipActive]}
                                        activeOpacity={0.75}
                                    >
                                        <Text style={[styles.slotChipText, selectedSlot === i && styles.slotChipTextActive]}>
                                            {slot.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Free-text notes */}
                            <Text style={[Typography.label, { marginTop: Spacing.sm }]}>NOTES DE LIVRAISON</Text>
                            <TextInput
                                style={styles.notesInput}
                                value={notesText}
                                onChangeText={setNotesText}
                                placeholder="Ex: Laisser au gardien, code porte 1234…"
                                placeholderTextColor={Colors.textMuted}
                                multiline
                                numberOfLines={3}
                                textAlignVertical="top"
                            />

                            {/* Save */}
                            <TouchableOpacity onPress={saveNotes} disabled={savingNotes} activeOpacity={0.85} style={{ marginTop: Spacing.sm }}>
                                <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.saveGradient}>
                                    {savingNotes
                                        ? <ActivityIndicator color="#fff" />
                                        : <Text style={styles.saveText}>Enregistrer</Text>}
                                </LinearGradient>
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </Screen>
    );
}

function ColisField({ label, value }: { label: string; value: string }) {
    return (
        <View style={{ gap: 1 }}>
            <Text style={[Typography.label, { fontSize: 10 }]}>{label.toUpperCase()}</Text>
            <Text style={Typography.body} numberOfLines={1}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 80 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    colisListBtn: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.md,
        borderWidth: 1, borderColor: Colors.borderLight,
        paddingHorizontal: 14, paddingVertical: 8,
        flexDirection: 'row', alignItems: 'center', gap: 6,
    },
    colisListText: { color: Colors.accentLight, fontWeight: '700', fontSize: 13 },

    heroWrapper: {
        borderRadius: Radius.xl, overflow: 'hidden',
        shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.45, shadowRadius: 24, elevation: 12,
    },
    heroGradient: { paddingVertical: 48, alignItems: 'center', gap: 12 },
    heroIconRing: {
        width: 100, height: 100, borderRadius: 50,
        backgroundColor: 'rgba(255,255,255,0.15)',
        alignItems: 'center', justifyContent: 'center',
        marginBottom: 8, borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)',
    },
    heroTitle: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center' },
    heroSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13, textAlign: 'center' },

    galleryBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 8, paddingVertical: 14,
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg,
        borderWidth: 1, borderColor: Colors.borderLight,
    },
    galleryText: { color: Colors.accentLight, fontWeight: '600', fontSize: 14 },

    resultCard: { borderRadius: Radius.lg, padding: Spacing.lg, borderWidth: 1, gap: 10 },
    resultOk: { backgroundColor: Colors.success + '10', borderColor: Colors.success + '50' },
    resultWarn: { backgroundColor: Colors.warning + '10', borderColor: Colors.warning + '50' },
    resultRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    resultTitle: { ...Typography.h3, flex: 1 },
    tourneeTag: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: Colors.accent + '22', borderRadius: Radius.full,
        alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5,
        borderWidth: 1, borderColor: Colors.accent,
    },
    tourneeName: { color: Colors.accentLight, fontWeight: '700', fontSize: 13 },
    divider: { height: 1, backgroundColor: Colors.borderLight, marginVertical: 2 },
    gpsRow: { flexDirection: 'row', alignItems: 'center' },

    notesBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: Colors.accent + '15', borderRadius: Radius.md,
        borderWidth: 1, borderColor: Colors.accent + '40',
        paddingHorizontal: 12, paddingVertical: 10, marginTop: 4,
    },
    notesBtnText: { color: Colors.accentLight, fontWeight: '600', fontSize: 13, flex: 1 },
    notesDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.accent },

    tipCard: {
        backgroundColor: Colors.bgCard + '80', borderRadius: Radius.xl,
        padding: Spacing.lg, alignItems: 'center',
        borderWidth: 1, borderColor: Colors.borderLight,
    },

    // ── Modal
    modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalSheet: {
        backgroundColor: Colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
        maxHeight: '85%', borderWidth: 1, borderColor: Colors.borderLight,
    },
    modalHeader: { padding: Spacing.lg, paddingBottom: Spacing.sm, gap: 12 },
    modalHandleBar: {
        width: 40, height: 4, borderRadius: 2,
        backgroundColor: Colors.borderLight, alignSelf: 'center',
    },
    modalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    slotsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    slotChip: {
        paddingHorizontal: 14, paddingVertical: 8,
        borderRadius: Radius.full, borderWidth: 1,
        borderColor: Colors.borderLight, backgroundColor: Colors.bgCard,
    },
    slotChipActive: { borderColor: Colors.accent, backgroundColor: Colors.accent + '22' },
    slotChipText: { fontSize: 13, fontWeight: '500', color: Colors.textSecondary },
    slotChipTextActive: { color: Colors.accentLight, fontWeight: '700' },
    notesInput: {
        backgroundColor: Colors.bgElevated, borderRadius: Radius.md,
        borderWidth: 1, borderColor: Colors.borderLight,
        padding: Spacing.md, color: Colors.text, fontSize: 14,
        minHeight: 90,
    },
    saveGradient: { borderRadius: Radius.lg, paddingVertical: 16, alignItems: 'center' },
    saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
