import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';

import { Colors } from './src/theme';
import { AdminTab, AdminTabBar, LivreurTab, LivreurTabBar } from './src/components/TabBar';

// ── Screens ───────────────────────────────────────────────────────────────────
import LoginScreen from './src/screens/LoginScreen';
import ScanScreen from './src/screens/ScanScreen';
import ColisListScreen from './src/screens/ColisListScreen';
import TourneeAdminScreen from './src/screens/TourneeAdminScreen';
import TourneeSetupScreen from './src/screens/TourneeSetupScreen';
import LivreurSetupScreen from './src/screens/LivreurSetupScreen';
import TourneeScreen from './src/screens/TourneeScreen';
import DeliveryDetailScreen from './src/screens/DeliveryDetailScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import LivreursScreen from './src/screens/LivreursScreen';
import LivreurHistoriqueScreen from './src/screens/LivreurHistoriqueScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import FailedDeliveriesScreen from './src/screens/FailedDeliveriesScreen';
import TenantSettingsScreen from './src/screens/TenantSettingsScreen';

// ── Modals pushed on top of the tab layout ────────────────────────────────────
type Modal =
    | { type: 'delivery_detail'; colis: any }
    | { type: 'tournee_setup' }
    | { type: 'livreur_setup' }
    | { type: 'failed_deliveries' }
    | { type: 'tenant_settings' };

export default function App() {
    const [role, setRole] = useState<string | null>(null);
    const [bootstrapping, setBootstrapping] = useState(true);

    const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
    const [livreurTab, setLivreurTab] = useState<LivreurTab>('scan');
    const [activeTourneeId, setActiveTourneeId] = useState<string | null>(null);
    const [modal, setModal] = useState<Modal | null>(null);

    // ── Bootstrap ──────────────────────────────────────────────────────────────
    useEffect(() => {
        (async () => {
            const token = await SecureStore.getItemAsync('access_token');
            const savedRole = token ? await SecureStore.getItemAsync('user_role') : null;
            setRole(savedRole);
            setBootstrapping(false);
        })();
    }, []);

    if (bootstrapping) {
        return (
            <View style={{ flex: 1, backgroundColor: Colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                <StatusBar style="light" />
                <ActivityIndicator color={Colors.accent} size="large" />
            </View>
        );
    }

    // ── Login ──────────────────────────────────────────────────────────────────
    if (!role) {
        return (
            <>
                <StatusBar style="light" />
                <LoginScreen onLoginSuccess={(userRole) => {
                    setRole(userRole);
                    setAdminTab('dashboard');
                    setLivreurTab('scan');
                }} />
            </>
        );
    }

    // ── Modal: Tournée setup (admin pre-configures a zone) ────────────────────
    if (modal?.type === 'tournee_setup') {
        return (
            <>
                <StatusBar style="light" />
                <TourneeSetupScreen
                    onCreated={() => { setModal(null); setAdminTab('tournees'); }}
                    onCancel={() => setModal(null)}
                />
            </>
        );
    }

    if (modal?.type === 'livreur_setup') {
        return (
            <>
                <StatusBar style="light" />
                <LivreurSetupScreen
                    onCreated={() => { setModal(null); setAdminTab('livreurs'); }}
                    onCancel={() => setModal(null)}
                />
            </>
        );
    }

    // ── Modal: Delivery detail (livreur drills into a colis) ──────────────────
    if (modal?.type === 'delivery_detail') {
        return (
            <>
                <StatusBar style="light" />
                <DeliveryDetailScreen
                    colis={modal.colis}
                    onBack={() => setModal(null)}
                    onRefresh={() => { /* refresh handled by screen */ }}
                />
            </>
        );
    }

    // ── Modal: Failed deliveries management (admin) ─────────────────────────
    if (modal?.type === 'failed_deliveries') {
        return (
            <>
                <StatusBar style="light" />
                <FailedDeliveriesScreen
                    onBack={() => setModal(null)}
                />
            </>
        );
    }

    // ── Modal: Tenant settings (admin) ─────────────────────────────────────
    if (modal?.type === 'tenant_settings') {
        return (
            <>
                <StatusBar style="light" />
                <TenantSettingsScreen
                    onBack={() => setModal(null)}
                />
            </>
        );
    }

    // ── LIVREUR layout — 4 tabs ────────────────────────────────────────────────
    if (role === 'livreur') {
        return (
            <View style={{ flex: 1, backgroundColor: Colors.bg }}>
                <StatusBar style="light" />

                {/* Scan */}
                {livreurTab === 'scan' && (
                    <ScanScreen
                        onScanComplete={() => { /* scan auto-assigns, no nav needed */ }}
                        onViewColis={() => setLivreurTab('historique')}
                    />
                )}

                {/* Ma tournée */}
                {livreurTab === 'tournee' && (
                    <TourneeScreen
                        tourneeId={activeTourneeId}
                        onStopPress={(colis) => setModal({ type: 'delivery_detail', colis })}
                        onTourneeLoaded={(id) => { if (!activeTourneeId) setActiveTourneeId(id); }}
                    />
                )}

                {/* Historique */}
                {livreurTab === 'historique' && (
                    <LivreurHistoriqueScreen />
                )}

                {/* Profil */}
                {livreurTab === 'settings' && (
                    <SettingsScreen onLogout={() => { setRole(null); setActiveTourneeId(null); }} />
                )}

                <LivreurTabBar active={livreurTab} onPress={setLivreurTab} />
            </View>
        );
    }

    // ── ADMIN layout — 5 tabs ──────────────────────────────────────────────────
    return (
        <View style={{ flex: 1, backgroundColor: Colors.bg }}>
            <StatusBar style="light" />

            {/* Dashboard */}
            {adminTab === 'dashboard' && <DashboardScreen />}

            {/* Colis */}
            {adminTab === 'colis' && (
                <ColisListScreen />
            )}

            {/* Tournées */}
            {adminTab === 'tournees' && (
                <TourneeAdminScreen
                    onSetupNew={() => setModal({ type: 'tournee_setup' })}
                />
            )}

            {/* Livreurs */}
            {adminTab === 'livreurs' && (
                <LivreursScreen
                    onSetupNew={() => setModal({ type: 'livreur_setup' })}
                />
            )}

            {/* Paramètres */}
            {adminTab === 'settings' && (
                <SettingsScreen
                    onLogout={() => setRole(null)}
                    onNavigateToFailed={() => setModal({ type: 'failed_deliveries' })}
                    onNavigateToTenantSettings={() => setModal({ type: 'tenant_settings' })}
                />
            )}

            <AdminTabBar active={adminTab} onPress={setAdminTab} />
        </View>
    );
}
