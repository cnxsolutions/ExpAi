import React, { useCallback, useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Alert,
    TextInput,
    Switch,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MapPin, Bell, FloppyDisk, ArrowClockwise } from 'phosphor-react-native';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';
import { getApiErrorMessage, getTenantSettings, updateTenantSettings } from '../services/api';
import { TenantSettings } from '../types/api';

interface Props {
    onBack?: () => void;
}

export default function TenantSettingsScreen({ onBack }: Props) {
    const [settings, setSettings] = useState<TenantSettings | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const loadData = useCallback(async () => {
        try {
            const data = await getTenantSettings();
            setSettings(data);
        } catch (e: any) {
            Alert.alert('Erreur', getApiErrorMessage(e, 'Impossible de charger les parametres.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleSave = async () => {
        if (!settings) return;

        if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(settings.default_time_window_start)) {
            Alert.alert('Validation', 'Le creneau de debut doit etre au format HH:MM.');
            return;
        }

        if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(settings.default_time_window_end)) {
            Alert.alert('Validation', 'Le creneau de fin doit etre au format HH:MM.');
            return;
        }

        if (!Number.isInteger(settings.max_colis_per_tournee) || settings.max_colis_per_tournee < 1) {
            Alert.alert('Validation', 'Le max colis par tournee doit etre un entier >= 1.');
            return;
        }

        setSaving(true);
        try {
            const saved = await updateTenantSettings(settings);
            setSettings(saved);
            Alert.alert('Succes', 'Parametres enregistres.');
        } catch (e: any) {
            Alert.alert('Erreur', getApiErrorMessage(e, 'Impossible de sauvegarder les parametres.'));
        } finally {
            setSaving(false);
        }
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

    if (!settings) {
        return (
            <Screen>
                <View style={styles.centered}>
                    <Text style={Typography.h3}>Impossible de charger les parametres</Text>
                    <TouchableOpacity onPress={loadData} style={styles.retryBtn}>
                        <ArrowClockwise size={16} color={Colors.accentLight} />
                        <Text style={styles.retryText}>Reessayer</Text>
                    </TouchableOpacity>
                </View>
            </Screen>
        );
    }

    return (
        <Screen>
            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.topRow}>
                    <Text style={Typography.h2}>Parametres du tenant</Text>
                    {onBack && (
                        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
                            <Text style={styles.backText}>Retour</Text>
                        </TouchableOpacity>
                    )}
                </View>

                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Bell size={20} color={Colors.accentLight} />
                        <Text style={styles.sectionTitle}>Notifications</Text>
                    </View>

                    <SettingRow
                        label="Notifications activees"
                        value={<Switch value={settings.notification_enabled} onValueChange={(v) => setSettings({ ...settings, notification_enabled: v })} />}
                    />
                    <SettingRow
                        label="Alertes echecs livraison"
                        value={<Switch value={settings.notification_failed_delivery} onValueChange={(v) => setSettings({ ...settings, notification_failed_delivery: v })} />}
                    />
                </View>

                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <MapPin size={20} color={Colors.accentLight} />
                        <Text style={styles.sectionTitle}>Livraison</Text>
                    </View>

                    <SettingRow
                        label="Auto-optimisation"
                        value={<Switch value={settings.auto_optimize} onValueChange={(v) => setSettings({ ...settings, auto_optimize: v })} />}
                    />

                    <View style={styles.inputGroup}>
                        <Text style={Typography.label}>Max colis par tournee</Text>
                        <TextInput
                            style={styles.input}
                            value={String(settings.max_colis_per_tournee)}
                            onChangeText={(v) => setSettings({ ...settings, max_colis_per_tournee: parseInt(v || '0', 10) || 1 })}
                            keyboardType="number-pad"
                        />
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={Typography.label}>Creneau debut (HH:MM)</Text>
                        <TextInput
                            style={styles.input}
                            value={settings.default_time_window_start}
                            onChangeText={(v) => setSettings({ ...settings, default_time_window_start: v })}
                            placeholder="08:00"
                        />
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={Typography.label}>Creneau fin (HH:MM)</Text>
                        <TextInput
                            style={styles.input}
                            value={settings.default_time_window_end}
                            onChangeText={(v) => setSettings({ ...settings, default_time_window_end: v })}
                            placeholder="20:00"
                        />
                    </View>
                </View>

                <TouchableOpacity
                    onPress={handleSave}
                    disabled={saving}
                    activeOpacity={0.85}
                    style={{ marginTop: Spacing.lg }}
                >
                    <LinearGradient colors={['#7C3AED', '#4F46E5']} style={[styles.saveBtn, saving && { opacity: 0.6 }]}>
                        {saving ? (
                            <ActivityIndicator color="#fff" />
                        ) : (
                            <>
                                <FloppyDisk size={18} color="#fff" weight="fill" />
                                <Text style={styles.saveBtnText}>Enregistrer</Text>
                            </>
                        )}
                    </LinearGradient>
                </TouchableOpacity>
            </ScrollView>
        </Screen>
    );
}

function SettingRow({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <View style={rowStyles.row}>
            <Text style={Typography.body}>{label}</Text>
            {value}
        </View>
    );
}

const styles = StyleSheet.create({
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
    retryBtn: {
        marginTop: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: Colors.accent + '22',
        borderRadius: Radius.md,
        paddingHorizontal: 20,
        paddingVertical: 12,
    },
    retryText: { color: Colors.accentLight, fontWeight: '700' },
    content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 80 },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    backBtn: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.borderLight,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    backText: { ...Typography.caption, color: Colors.accentLight, fontWeight: '700' },
    section: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.lg,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: Spacing.md,
    },
    sectionTitle: { ...Typography.h3 },
    inputGroup: { gap: 6, marginTop: Spacing.md },
    input: {
        backgroundColor: Colors.bgElevated,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.borderLight,
        paddingHorizontal: Spacing.md,
        paddingVertical: 12,
        color: Colors.text,
        fontSize: 15,
    },
    saveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 16,
        borderRadius: Radius.lg,
    },
    saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});

const rowStyles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: Spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: Colors.borderLight,
    },
});
