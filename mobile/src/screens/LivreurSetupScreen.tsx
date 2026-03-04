import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TextInput,
    ScrollView,
    Alert,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { User, X } from 'phosphor-react-native';
import Screen from '../components/Screen';
import { Colors, Spacing, Radius, Typography } from '../theme';
import { createLivreur, getApiErrorMessage } from '../services/api';

interface Props {
    onCreated: () => void;
    onCancel: () => void;
}

export default function LivreurSetupScreen({ onCreated, onCancel }: Props) {
    const [nom, setNom] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const isValid = nom.trim().length > 0 && email.trim().length > 0 && password.trim().length > 0;

    const handleCreate = async () => {
        if (!isValid) {
            Alert.alert('Champs requis', 'Tous les champs sont obligatoires.');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase())) {
            Alert.alert('Validation', 'Email invalide.');
            return;
        }
        if (password.length < 8) {
            Alert.alert('Validation', 'Le mot de passe doit contenir au moins 8 caracteres.');
            return;
        }

        setLoading(true);
        try {
            await createLivreur({
                nom: nom.trim(),
                email: email.trim().toLowerCase(),
                password,
            });
            Alert.alert('Livreur cree', `${nom.trim()} a ete ajoute.`, [{ text: 'OK', onPress: onCreated }]);
        } catch (err: any) {
            Alert.alert('Erreur', getApiErrorMessage(err, 'Creation impossible.'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <Screen>
            <View style={styles.header}>
                <TouchableOpacity onPress={onCancel} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <View style={styles.cancelRow}>
                        <X size={16} color={Colors.error} weight="bold" />
                        <Text style={styles.cancelText}>Annuler</Text>
                    </View>
                </TouchableOpacity>
                <Text style={Typography.h3}>Nouveau livreur</Text>
                <View style={{ width: 72 }} />
            </View>

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 24 : 0}
            >
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <View style={styles.card}>
                        <View style={styles.titleRow}>
                            <User size={18} color={Colors.accentLight} weight="duotone" />
                            <Text style={Typography.h3}>Informations</Text>
                        </View>

                        <FormField
                            label="NOM COMPLET *"
                            value={nom}
                            onChangeText={setNom}
                            placeholder="Jean Dupont"
                            autoCapitalize="words"
                        />

                        <FormField
                            label="EMAIL *"
                            value={email}
                            onChangeText={setEmail}
                            placeholder="jean@livrai.fr"
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />

                        <FormField
                            label="MOT DE PASSE *"
                            value={password}
                            onChangeText={setPassword}
                            placeholder="********"
                            secureTextEntry
                            autoCapitalize="none"
                        />
                    </View>

                    <TouchableOpacity
                        onPress={handleCreate}
                        disabled={!isValid || loading}
                        style={[styles.submitBtn, (!isValid || loading) && { opacity: 0.5 }]}
                        activeOpacity={0.85}
                    >
                        <LinearGradient colors={['#7C3AED', '#4F46E5']} style={styles.submitGradient}>
                            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Creer le livreur</Text>}
                        </LinearGradient>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </Screen>
    );
}

function FormField({ label, ...props }: any) {
    return (
        <View style={styles.field}>
            <Text style={Typography.label}>{label}</Text>
            <TextInput
                style={styles.input}
                placeholderTextColor={Colors.textMuted}
                selectionColor={Colors.accentLight}
                cursorColor={Colors.accentLight}
                {...props}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: Spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: Colors.borderLight,
    },
    cancelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    cancelText: { color: Colors.error, fontSize: 15, fontWeight: '600' },
    content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 80 },
    card: {
        backgroundColor: Colors.bgCard,
        borderRadius: Radius.lg,
        borderWidth: 1,
        borderColor: Colors.borderLight,
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    field: { gap: 6 },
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
    submitBtn: { borderRadius: Radius.lg, overflow: 'hidden' },
    submitGradient: { paddingVertical: 18, alignItems: 'center' },
    submitText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
