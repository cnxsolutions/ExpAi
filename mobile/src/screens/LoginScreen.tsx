import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from 'expo-secure-store';
import { Truck } from 'phosphor-react-native';
import { login } from '../services/api';
import { Colors, Spacing, Radius, Typography } from '../theme';

interface Props {
    onLoginSuccess: (role: string) => void;
}

export default function LoginScreen({ onLoginSuccess }: Props) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async () => {
        if (!email || !password) {
            Alert.alert('Champs manquants', 'Veuillez remplir tous les champs.');
            return;
        }
        setLoading(true);
        try {
            const data = await login(email.toLowerCase().trim(), password);
            onLoginSuccess(data.role);
        } catch (err: any) {
            let msg = 'Identifiants invalides.';
            if (!err?.response) {
                msg = "Serveur API injoignable. Verifiez EXPO_PUBLIC_API_URL et le reseau Wi-Fi.";
            } else if (err?.code === 'ECONNABORTED') {
                msg = "Timeout API. Le serveur ne repond pas a temps.";
            } else if (err?.response?.data?.detail) {
                msg = err.response.data.detail;
            }
            Alert.alert('Connexion echouee', msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <LinearGradient colors={['#0A0A1A', '#12063A', '#0A0A1A']} style={styles.container}>
            <SafeAreaView style={{ flex: 1 }}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.inner}>
                    {/* Logo */}
                    <View style={styles.logoBlock}>
                        <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.logoGradient}>
                            <Truck size={36} color="#fff" weight="duotone" />
                        </LinearGradient>
                        <Text style={styles.logoText}>LivrAI</Text>
                        <Text style={styles.tagline}>Optimisation de tournées intelligente</Text>
                    </View>

                    {/* Form */}
                    <View style={styles.form}>
                        <Text style={styles.inputLabel}>Adresse email</Text>
                        <TextInput
                            style={styles.input}
                            value={email}
                            onChangeText={setEmail}
                            placeholder="admin@example.com"
                            placeholderTextColor={Colors.textMuted}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="next"
                        />

                        <Text style={[styles.inputLabel, { marginTop: Spacing.md }]}>Mot de passe</Text>
                        <TextInput
                            style={styles.input}
                            value={password}
                            onChangeText={setPassword}
                            placeholder="••••••••"
                            placeholderTextColor={Colors.textMuted}
                            secureTextEntry
                            returnKeyType="done"
                            onSubmitEditing={handleLogin}
                        />

                        <TouchableOpacity
                            style={[styles.loginBtn, (!email || !password) && { opacity: 0.5 }]}
                            onPress={handleLogin}
                            disabled={loading || !email || !password}
                            activeOpacity={0.85}
                        >
                            <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.loginGradient}>
                                {loading ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <Text style={styles.loginText}>Se connecter</Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.footer}>LivrAI v1.0 • Multi-tenant SaaS</Text>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    inner: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.xl },
    logoBlock: { alignItems: 'center', marginBottom: Spacing.xxl },
    logoGradient: {
        width: 72, height: 72, borderRadius: Radius.xl,
        alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md,
    },
    logoIcon: { fontSize: 36 },
    logoText: { ...Typography.h1, fontSize: 36, letterSpacing: -0.5 },
    tagline: { ...Typography.bodySmall, marginTop: 4, textAlign: 'center' },
    form: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.xl,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    inputLabel: { ...Typography.label, marginBottom: Spacing.xs, textTransform: 'uppercase' },
    input: {
        backgroundColor: Colors.bgElevated,
        borderRadius: Radius.md,
        paddingHorizontal: Spacing.md,
        paddingVertical: 14,
        color: Colors.text,
        fontSize: 15,
        borderWidth: 1,
        borderColor: Colors.borderLight,
    },
    loginBtn: { marginTop: Spacing.lg, borderRadius: Radius.md, overflow: 'hidden' },
    loginGradient: { paddingVertical: 16, alignItems: 'center' },
    loginText: { ...Typography.h3, fontWeight: '700' },
    footer: { ...Typography.caption, textAlign: 'center', marginTop: Spacing.xl },
});

