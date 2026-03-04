import React, { useEffect, useState } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity,
    ActivityIndicator, Alert, FlatList, ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Lightning, Warning, CheckCircle, X } from 'phosphor-react-native';
import { setupTournee, optimizeTournee, listColis } from '../services/api';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';

interface Props {
    preselectedColisIds: string[];
    onOptimized: (tourneeId: string) => void;
    onCancel: () => void;
}

type Step = 'confirm' | 'optimizing' | 'done';

// ── Date picker helper ──────────────────────────────────────────────────────
function formatDate(d: Date): string {
    return d.toISOString().split('T')[0];
}

function addDays(d: Date, n: number): Date {
    const copy = new Date(d);
    copy.setDate(copy.getDate() + n);
    return copy;
}

function displayDate(iso: string): string {
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

// ── Component ───────────────────────────────────────────────────────────────
export default function OptimizeScreen({ preselectedColisIds, onOptimized, onCancel }: Props) {
    const [step, setStep] = useState<Step>('confirm');
    const [colisDetails, setColisDetails] = useState<any[]>([]);
    const [loadingColis, setLoadingColis] = useState(true);
    const [tourneeId, setTourneeId] = useState<string | null>(null);
    const [optimizeResult, setOptimizeResult] = useState<any>(null);
    const [selectedDate, setSelectedDate] = useState<string>(formatDate(new Date()));

    // Load colis details for preview
    useEffect(() => {
        listColis()
            .then((all: any[]) => setColisDetails(all.filter(c => preselectedColisIds.includes(c.id))))
            .catch(() => setColisDetails([]))
            .finally(() => setLoadingColis(false));
    }, []);

    const missingGps = colisDetails.filter(c => !c.lat || !c.lng);

    const handleOptimize = () => {
        if (missingGps.length > 0) {
            Alert.alert(
                `${missingGps.length} colis sans GPS`,
                'Ces colis ne seront peut-être pas bien positionnés sur la route. Continuer ?',
                [
                    { text: 'Annuler', style: 'cancel' },
                    { text: 'Continuer quand même', onPress: _runOptimize },
                ]
            );
        } else {
            _runOptimize();
        }
    };

    const _runOptimize = async () => {
        setStep('optimizing');
        try {
            const tournee = await setupTournee({
                zone_name: `Tournée ${selectedDate}`,
                date: selectedDate,
                accepted_cp: [],   // Accept all CP
                max_colis: preselectedColisIds.length,
            });
            setTourneeId(tournee.id);
            const result = await optimizeTournee(tournee.id);
            setOptimizeResult(result);
            setStep('done');
        } catch (err: any) {
            const detail = err?.response?.data?.detail || "Erreur lors de l'optimisation.";
            Alert.alert('Erreur', String(detail));
            setStep('confirm');
        }
    };

    const isToday = selectedDate === formatDate(new Date());
    const isTomorrow = selectedDate === formatDate(addDays(new Date(), 1));

    return (
        <Screen>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={onCancel} disabled={step === 'optimizing'} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <X size={16} color={step === 'optimizing' ? Colors.textMuted : Colors.error} weight="bold" />
                        <Text style={[styles.cancelText, step === 'optimizing' && { opacity: 0.3 }]}>Annuler</Text>
                    </View>
                </TouchableOpacity>
                <Text style={Typography.h3}>Optimiser tournée</Text>
                <View style={{ width: 72 }} />
            </View>

            {/* ── CONFIRM STEP ─────────────────────────────── */}
            {step === 'confirm' && (
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

                    {/* Date picker */}
                    <View style={styles.card}>
                        <Text style={styles.sectionLabel}>DATE DE LA TOURNÉE</Text>
                        <View style={styles.datePicker}>
                            <TouchableOpacity
                                onPress={() => setSelectedDate(formatDate(addDays(new Date(selectedDate + 'T00:00:00'), -1)))}
                                style={styles.dateArrow}
                                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                                disabled={isToday}
                            >
                                <Text style={[styles.dateArrowText, isToday && { opacity: 0.3 }]}>‹</Text>
                            </TouchableOpacity>

                            <View style={{ flex: 1, alignItems: 'center' }}>
                                <Text style={[Typography.h3, { color: Colors.accentLight }]}>
                                    {isToday ? "Aujourd'hui" : isTomorrow ? 'Demain' : displayDate(selectedDate)}
                                </Text>
                                <Text style={Typography.caption}>{selectedDate}</Text>
                            </View>

                            <TouchableOpacity
                                onPress={() => setSelectedDate(formatDate(addDays(new Date(selectedDate + 'T00:00:00'), 1)))}
                                style={styles.dateArrow}
                                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            >
                                <Text style={styles.dateArrowText}>›</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Stats */}
                    <View style={styles.card}>
                        <Text style={styles.sectionLabel}>RÉCAPITULATIF</Text>
                        <View style={styles.statRow}>
                            <Stat label="Colis" value={preselectedColisIds.length} />
                            <Stat label="Avec GPS" value={preselectedColisIds.length - missingGps.length} color={Colors.success} />
                            {missingGps.length > 0 && (
                                <Stat label="Sans GPS" value={missingGps.length} color={Colors.error} />
                            )}
                        </View>
                    </View>

                    {/* Colis list */}
                    {loadingColis ? (
                        <ActivityIndicator color={Colors.accent} />
                    ) : (
                        <>
                            <Text style={styles.sectionLabel}>COLIS SÉLECTIONNÉS</Text>
                            {colisDetails.map((c, i) => (
                                <View key={c.id} style={styles.colisRow}>
                                    <View style={styles.indexDot}>
                                        <Text style={styles.indexDotText}>{i + 1}</Text>
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={Typography.body} numberOfLines={1}>{c.nom}</Text>
                                        <Text style={Typography.bodySmall} numberOfLines={1}>
                                            {c.adresse_normalisee || c.adresse}
                                        </Text>
                                        <Text style={Typography.caption}>{c.code_postal} {c.ville}</Text>
                                        {!c.lat && (
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                                <Warning size={11} color={Colors.error} weight="bold" />
                                                <Text style={[Typography.caption, { color: Colors.error }]}>GPS manquant</Text>
                                            </View>
                                        )}
                                    </View>
                                </View>
                            ))}
                        </>
                    )}

                    {/* CTA */}
                    <TouchableOpacity onPress={handleOptimize} style={styles.optimizeBtn} activeOpacity={0.85}>
                        <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.optimizeGradient}>
                            <Lightning size={20} color="#fff" weight="fill" />
                            <Text style={styles.optimizeText}>Lancer l'optimisation OR-Tools</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                </ScrollView>
            )}

            {/* ── OPTIMIZING STEP ──────────────────────────── */}
            {step === 'optimizing' && (
                <View style={[styles.content, styles.centered]}>
                    <ActivityIndicator size="large" color={Colors.accent} style={{ marginBottom: 24 }} />
                    <Text style={Typography.h3}>Calcul OR-Tools en cours…</Text>
                    <Text style={[Typography.bodySmall, { marginTop: 8, textAlign: 'center', paddingHorizontal: 32 }]}>
                        Optimisation VRPTW avec fenêtres horaires{'\n'}(quelques secondes maximum)
                    </Text>
                </View>
            )}

            {/* ── DONE STEP ────────────────────────────────── */}
            {step === 'done' && optimizeResult && (
                <ScrollView contentContainerStyle={styles.content}>
                    <View style={styles.successBanner}>
                        <CheckCircle size={56} color={Colors.success} weight="fill" />
                        <Text style={[Typography.h2, { color: Colors.success }]}>Tournée optimisée !</Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.sectionLabel}>RÉSULTAT</Text>
                        <View style={styles.statRow}>
                            <Stat label="Arrêts" value={optimizeResult.ordre?.length} />
                            <Stat
                                label="Distance"
                                value={`${((optimizeResult.distance_totale_m || 0) / 1000).toFixed(1)} km`}
                                color={Colors.accentLight}
                            />
                        </View>
                    </View>

                    <Text style={styles.sectionLabel}>ORDRE OPTIMISÉ</Text>
                    {optimizeResult.ordre?.map((colisId: string, i: number) => {
                        const c = colisDetails.find((x: any) => x.id === colisId);
                        return (
                            <View key={colisId} style={styles.colisRow}>
                                <View style={[styles.indexDot, { backgroundColor: Colors.accent }]}>
                                    <Text style={[styles.indexDotText, { color: '#fff' }]}>{i + 1}</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={Typography.body} numberOfLines={1}>{c?.nom || '—'}</Text>
                                    <Text style={Typography.bodySmall}>{c?.code_postal} {c?.ville}</Text>
                                </View>
                            </View>
                        );
                    })}

                    <TouchableOpacity
                        onPress={() => tourneeId && onOptimized(tourneeId)}
                        style={styles.optimizeBtn}
                        activeOpacity={0.85}
                    >
                        <LinearGradient colors={['#10B981', '#059669']} style={styles.optimizeGradient}>
                            <Text style={styles.optimizeText}>Voir la tournée →</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                </ScrollView>
            )}
        </Screen>
    );
}

function Stat({ label, value, color }: { label: string; value: any; color?: string }) {
    return (
        <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={[Typography.h2, color ? { color } : {}]}>{value}</Text>
            <Text style={Typography.caption}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        padding: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.borderLight,
    },
    cancelText: { color: Colors.error, fontSize: 15, fontWeight: '600' },
    content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 80 },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    card: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.lg,
        borderWidth: 1, borderColor: Colors.borderLight, gap: Spacing.sm,
    },
    sectionLabel: { ...Typography.label, marginTop: 4 },
    statRow: { flexDirection: 'row', paddingTop: 4 },
    datePicker: { flexDirection: 'row', alignItems: 'center', paddingTop: 4 },
    dateArrow: { padding: 8 },
    dateArrowText: { fontSize: 32, color: Colors.accentLight, fontWeight: '300' },
    colisRow: {
        flexDirection: 'row', gap: Spacing.md, alignItems: 'center',
        backgroundColor: Colors.bgCard, borderRadius: Radius.md, padding: Spacing.md,
        borderWidth: 1, borderColor: Colors.borderLight,
    },
    indexDot: {
        width: 28, height: 28, borderRadius: 14,
        backgroundColor: Colors.accent + '22', alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: Colors.accent,
    },
    indexDotText: { color: Colors.accent, fontWeight: '700', fontSize: 12 },
    optimizeBtn: { borderRadius: Radius.lg, overflow: 'hidden', marginTop: Spacing.sm },
    optimizeGradient: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 10, paddingVertical: 18,
    },
    optimizeIcon: { fontSize: 20 },
    optimizeText: { color: '#fff', fontSize: 17, fontWeight: '700' },
    successBanner: { alignItems: 'center', gap: 8, paddingVertical: Spacing.md },
});
