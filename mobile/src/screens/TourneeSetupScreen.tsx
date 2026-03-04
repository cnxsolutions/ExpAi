import React, { useState } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, TextInput,
    ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { X, Warning } from 'phosphor-react-native';
import { setupTournee } from '../services/api';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';

interface Props {
    onCreated: () => void;
    onCancel: () => void;
}

export default function TourneeSetupScreen({ onCreated, onCancel }: Props) {
    const [zoneName, setZoneName] = useState('');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [maxColis, setMaxColis] = useState('50');
    const [cpInput, setCpInput] = useState('');
    const [acceptedCp, setAcceptedCp] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);

    // ── Date navigation (same arrow pattern as OptimizeScreen) ──────────────────
    const addDay = (n: number) => {
        const d = new Date(date + 'T00:00:00');
        d.setDate(d.getDate() + n);
        setDate(d.toISOString().split('T')[0]);
    };
    const today = new Date().toISOString().split('T')[0];

    // ── CP tag management ───────────────────────────────────────────────────────
    const addCp = () => {
        const codes = cpInput
            .split(/[\s,;]+/)
            .map(c => c.trim().replace(/\D/g, ''))
            .filter(c => c.length === 5);

        const unique = codes.filter(c => !acceptedCp.includes(c));
        if (unique.length) {
            setAcceptedCp(prev => [...prev, ...unique]);
            setCpInput('');
        } else {
            Alert.alert('Format invalide', 'Entrez un ou plusieurs codes postaux à 5 chiffres (ex: 75001, 75002)');
        }
    };

    const removeCp = (cp: string) => setAcceptedCp(prev => prev.filter(c => c !== cp));

    // ── Validation ──────────────────────────────────────────────────────────────
    const isValid = zoneName.trim().length > 0 && parseInt(maxColis, 10) > 0;

    const handleCreate = async () => {
        if (!isValid) return;
        setLoading(true);
        try {
            await setupTournee({
                zone_name: zoneName.trim(),
                date,
                accepted_cp: acceptedCp,   // empty = accepts all
                max_colis: parseInt(maxColis, 10),
            });
            Alert.alert('Tournée créée', `Zone "${zoneName.trim()}" prête pour le scanning.`, [
                { text: 'OK', onPress: onCreated },
            ]);
        } catch (err: any) {
            Alert.alert('Erreur', err?.response?.data?.detail || 'Création échouée.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Screen>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={onCancel} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <X size={16} color={Colors.error} weight="bold" />
                        <Text style={styles.cancelText}>Annuler</Text>
                    </View>
                </TouchableOpacity>
                <Text style={Typography.h3}>Nouvelle tournée</Text>
                <View style={{ width: 72 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

                {/* Zone name */}
                <View style={styles.card}>
                    <Text style={styles.label}>NOM DE LA ZONE *</Text>
                    <TextInput
                        style={styles.input}
                        value={zoneName}
                        onChangeText={setZoneName}
                        placeholder="Ex: Zone Nord, Zone Centre…"
                        placeholderTextColor={Colors.textMuted}
                        maxLength={50}
                    />
                </View>

                {/* Date */}
                <View style={styles.card}>
                    <Text style={styles.label}>DATE DE LIVRAISON *</Text>
                    <View style={styles.dateRow}>
                        <TouchableOpacity onPress={() => addDay(-1)} disabled={date === today} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            <Text style={[styles.dateArrow, date === today && { opacity: 0.3 }]}>‹</Text>
                        </TouchableOpacity>
                        <Text style={[Typography.h3, { flex: 1, textAlign: 'center', color: Colors.accentLight }]}>{date}</Text>
                        <TouchableOpacity onPress={() => addDay(1)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            <Text style={styles.dateArrow}>›</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Max colis */}
                <View style={styles.card}>
                    <Text style={styles.label}>CAPACITÉ MAX (COLIS) *</Text>
                    <TextInput
                        style={styles.input}
                        value={maxColis}
                        onChangeText={v => setMaxColis(v.replace(/\D/g, ''))}
                        keyboardType="number-pad"
                        placeholder="50"
                        placeholderTextColor={Colors.textMuted}
                        maxLength={3}
                    />
                    <Text style={[Typography.caption, { marginTop: 4 }]}>
                        La tournée n'acceptera plus de colis au-delà de cette limite.
                    </Text>
                </View>

                {/* Accepted CP */}
                <View style={styles.card}>
                    <Text style={styles.label}>CODES POSTAUX AUTORISÉS</Text>
                    <Text style={[Typography.caption, { marginBottom: Spacing.sm }]}>
                        Laissez vide pour accepter tous les codes postaux.
                    </Text>

                    {/* CP input */}
                    <View style={styles.cpInputRow}>
                        <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={cpInput}
                            onChangeText={setCpInput}
                            placeholder="75001, 75002, 75003…"
                            placeholderTextColor={Colors.textMuted}
                            keyboardType="number-pad"
                            onSubmitEditing={addCp}
                            returnKeyType="done"
                        />
                        <TouchableOpacity onPress={addCp} style={styles.addCpButton}>
                            <Text style={styles.addCpText}>+ Ajouter</Text>
                        </TouchableOpacity>
                    </View>

                    {/* CP tags */}
                    {acceptedCp.length > 0 && (
                        <View style={styles.cpTags}>
                            {acceptedCp.map(cp => (
                                <TouchableOpacity key={cp} onPress={() => removeCp(cp)} style={styles.cpTag}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <Text style={styles.cpTagText}>{cp}</Text>
                                        <X size={10} color={Colors.accentLight} weight="bold" />
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}

                    {acceptedCp.length === 0 && (
                        <View style={styles.wildcardNotice}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Warning size={13} color={Colors.warning} weight="bold" />
                                <Text style={[Typography.caption, { color: Colors.warning, flex: 1 }]}>
                                    Aucun CP défini → tous les codes postaux seront acceptés
                                </Text>
                            </View>
                        </View>
                    )}
                </View>

                {/* Summary preview */}
                {zoneName.trim() && (
                    <View style={[styles.card, styles.previewCard]}>
                        <Text style={[Typography.label, { color: Colors.accentLight, marginBottom: 4 }]}>APERÇU</Text>
                        <Text style={Typography.h3}>{zoneName.trim()}</Text>
                        <Text style={Typography.bodySmall}>
                            {date} · max {maxColis} colis · {acceptedCp.length === 0 ? 'tous CP' : acceptedCp.join(', ')}
                        </Text>
                    </View>
                )}

                {/* CTA */}
                <TouchableOpacity
                    onPress={handleCreate}
                    disabled={!isValid || loading}
                    style={[styles.submitBtn, (!isValid || loading) && { opacity: 0.5 }]}
                    activeOpacity={0.85}
                >
                    <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.submitGradient}>
                        {loading
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={styles.submitText}>Créer la tournée</Text>
                        }
                    </LinearGradient>
                </TouchableOpacity>

            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.borderLight,
    },
    cancelText: { color: Colors.error, fontSize: 15, fontWeight: '600' },
    content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 80 },
    card: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.lg,
        borderWidth: 1, borderColor: Colors.borderLight, gap: 8,
    },
    previewCard: { borderColor: Colors.accent + '60' },
    label: { ...Typography.label },
    input: {
        backgroundColor: Colors.bgElevated, borderRadius: Radius.md,
        borderWidth: 1, borderColor: Colors.borderLight,
        paddingHorizontal: Spacing.md, paddingVertical: 12,
        color: Colors.text, fontSize: 15,
    },
    dateRow: { flexDirection: 'row', alignItems: 'center' },
    dateArrow: { fontSize: 32, color: Colors.accentLight, fontWeight: '300', paddingHorizontal: 8 },
    cpInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    addCpButton: {
        backgroundColor: Colors.accent + '22', borderRadius: Radius.md, borderWidth: 1,
        borderColor: Colors.accent, paddingHorizontal: 14, paddingVertical: 12,
    },
    addCpText: { color: Colors.accentLight, fontWeight: '700', fontSize: 13 },
    cpTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    cpTag: {
        backgroundColor: Colors.accent + '30', borderRadius: Radius.full,
        borderWidth: 1, borderColor: Colors.accent, paddingHorizontal: 10, paddingVertical: 4,
    },
    cpTagText: { color: Colors.accentLight, fontWeight: '600', fontSize: 12 },
    wildcardNotice: {
        backgroundColor: Colors.warning + '10', borderRadius: Radius.md,
        padding: Spacing.sm, borderWidth: 1, borderColor: Colors.warning + '30',
    },
    submitBtn: { borderRadius: Radius.lg, overflow: 'hidden', marginTop: Spacing.sm },
    submitGradient: { paddingVertical: 18, alignItems: 'center' },
    submitText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
