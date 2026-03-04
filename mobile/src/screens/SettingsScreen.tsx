import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from 'expo-secure-store';
import { Trash, SignOut, XCircle, Gear, ArrowRight } from 'phosphor-react-native';
import { getMe, logout } from '../services/api';
import { Colors, Spacing, Radius, Typography } from '../theme';
import Screen from '../components/Screen';

interface Props {
    onLogout: () => void;
    onNavigateToFailed?: () => void;
    onNavigateToTenantSettings?: () => void;
}

export default function SettingsScreen({ onLogout, onNavigateToFailed, onNavigateToTenantSettings }: Props) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        getMe()
            .then(setUser)
            .catch(() => { })
            .finally(() => setLoading(false));
    }, []);

    const handleLogout = () => {
        Alert.alert(
            'Déconnexion',
            'Confirmer la déconnexion ?',
            [
                { text: 'Annuler', style: 'cancel' },
                {
                    text: 'Se déconnecter',
                    style: 'destructive',
                    onPress: async () => {
                        await logout();
                        onLogout();
                    },
                },
            ]
        );
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            'Supprimer mon compte',
            'Cette action est irréversible. Toutes vos données seront supprimées (RGPD Art. 17).',
            [
                { text: 'Annuler', style: 'cancel' },
                {
                    text: 'Supprimer',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const token = await SecureStore.getItemAsync('access_token');
                            await fetch('http://localhost:8000/api/auth/me', {
                                method: 'DELETE',
                                headers: { Authorization: `Bearer ${token}` },
                            });
                            await logout();
                            onLogout();
                        } catch {
                            Alert.alert('Erreur', 'Suppression échouée. Contactez le support.');
                        }
                    },
                },
            ]
        );
    };

    return (
        <Screen>
            <ScrollView contentContainerStyle={styles.content}>
                <Text style={[Typography.h2, { marginBottom: Spacing.lg }]}>Paramètres</Text>

                {/* User card */}
                <View style={styles.card}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{user?.nom?.[0] || user?.email?.[0] || '?'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                        {loading ? (
                            <ActivityIndicator color={Colors.accent} />
                        ) : (
                            <>
                                <Text style={Typography.h3}>{user?.nom || 'Utilisateur'}</Text>
                                <Text style={Typography.bodySmall}>{user?.email}</Text>
                                <View style={styles.roleBadge}>
                                    <Text style={styles.roleText}>{user?.role?.toUpperCase()}</Text>
                                </View>
                            </>
                        )}
                    </View>
                </View>

                {/* App info */}
                <View style={styles.section}>
                    <InfoRow label="Application" value="LivrAI v1.0" />
                    <InfoRow label="Mode" value="Multi-tenant SaaS" />
                    <InfoRow label="Algorithme" value="OR-Tools VRPTW" />
                    <InfoRow label="Données hébergées" value="Supabase (EU)" />
                </View>

                {/* Admin only sections */}
                {user?.role === 'admin' && (
                    <>
                        <View style={styles.section}>
                            <Text style={[Typography.label, { marginBottom: Spacing.md }]}>GESTION</Text>

                            {onNavigateToFailed && (
                                <TouchableOpacity
                                    onPress={onNavigateToFailed}
                                    style={styles.menuItem}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.menuItemLeft}>
                                        <XCircle size={20} color={Colors.error} weight="duotone" />
                                        <Text style={Typography.body}>Échecs de livraison</Text>
                                    </View>
                                    <ArrowRight size={16} color={Colors.textMuted} />
                                </TouchableOpacity>
                            )}

                            {onNavigateToTenantSettings && (
                                <TouchableOpacity
                                    onPress={onNavigateToTenantSettings}
                                    style={styles.menuItem}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.menuItemLeft}>
                                        <Gear size={20} color={Colors.accentLight} weight="duotone" />
                                        <Text style={Typography.body}>Paramètres du tenant</Text>
                                    </View>
                                    <ArrowRight size={16} color={Colors.textMuted} />
                                </TouchableOpacity>
                            )}
                        </View>
                    </>
                )}

                {/* RGPD */}
                <View style={styles.section}>
                    <Text style={[Typography.label, { marginBottom: Spacing.sm }]}>VOS DONNÉES (RGPD)</Text>
                    <Text style={[Typography.bodySmall, { marginBottom: Spacing.md, lineHeight: 20 }]}>
                        LivrAI traite vos données de livraison (nom, adresse, téléphone) pour l&apos;exécution du service.{'\n'}
                        Conservation : 365 jours. Hébergement : Union Européenne.{'\n'}
                        Droit d&apos;accès, rectification et effacement disponibles.
                    </Text>
                    <TouchableOpacity onPress={handleDeleteAccount} style={styles.dangerBtn}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Trash size={16} color={Colors.error} weight="bold" />
                            <Text style={styles.dangerBtnText}>Supprimer mon compte et mes données</Text>
                        </View>
                    </TouchableOpacity>
                </View>

                {/* Logout */}
                <TouchableOpacity onPress={handleLogout} activeOpacity={0.85} style={{ marginTop: Spacing.md }}>
                    <LinearGradient colors={['#EF4444', '#DC2626']} style={styles.logoutBtn}>
                        <Text style={styles.logoutText}>Se déconnecter</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </ScrollView>
        </Screen>
    );
}

function InfoRow({ label, value }: { label: string; value: string }) {
    return (
        <View style={rowStyles.row}>
            <Text style={rowStyles.label}>{label}</Text>
            <Text style={rowStyles.value}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 100 },
    card: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.lg,
        flexDirection: 'row', gap: Spacing.md, alignItems: 'center',
        borderWidth: 1, borderColor: Colors.borderLight,
    },
    avatar: {
        width: 56, height: 56, borderRadius: 28,
        backgroundColor: Colors.accent + '33', alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: Colors.accent,
    },
    avatarText: { fontSize: 24, fontWeight: '700', color: Colors.accentLight },
    roleBadge: {
        marginTop: 4, alignSelf: 'flex-start',
        backgroundColor: Colors.accent + '22', borderRadius: Radius.full,
        paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: Colors.accent,
    },
    roleText: { fontSize: 10, fontWeight: '700', color: Colors.accentLight, letterSpacing: 1 },
    menuItem: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingVertical: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.borderLight,
    },
    menuItemLeft: {
        flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    },
    section: {
        backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.lg,
        borderWidth: 1, borderColor: Colors.borderLight, gap: 4,
    },
    dangerBtn: {
        padding: Spacing.md, borderRadius: Radius.md,
        backgroundColor: Colors.error + '15', borderWidth: 1, borderColor: Colors.error + '40',
        alignItems: 'center',
    },
    dangerBtnText: { color: Colors.error, fontWeight: '600', fontSize: 14 },
    logoutBtn: { borderRadius: Radius.lg, paddingVertical: 18, alignItems: 'center' },
    logoutText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});

const rowStyles = StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
    label: { ...Typography.bodySmall, color: Colors.textSecondary },
    value: { ...Typography.bodySmall, fontWeight: '600' },
});
