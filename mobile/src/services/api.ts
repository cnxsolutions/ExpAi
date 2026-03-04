import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import {
    ColisSummary,
    CreateLivreurPayload,
    DashboardData,
    FailedColis,
    HistoricalPoint,
    DeliveryColisDetail,
    Livreur,
    LivreurPersonalStats,
    TenantSettings,
    TourneeDetail,
    TourneeSummary,
} from '../types/api';

// Use env override for device builds; fallback to local IP.
const API_URL =
    process.env.EXPO_PUBLIC_API_URL ||
    'http://192.168.1.35:8000';

// Supabase client — anon key only (safe to expose in mobile)
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Axios instance
const api = axios.create({ baseURL: API_URL, timeout: 30000 });

export function getApiErrorMessage(err: any, fallback: string): string {
    return err?.response?.data?.detail || fallback;
}

// Attach Supabase JWT on every request
api.interceptors.request.use(async (config) => {
    const token = await SecureStore.getItemAsync('access_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

// ── Auth ──────────────────────────────────────────────────────────────────────

export const login = async (email: string, password: string) => {
    const { data } = await api.post('/api/auth/login', { email, password });
    await SecureStore.setItemAsync('access_token', data.access_token);
    await SecureStore.setItemAsync('user_role', data.role);
    await SecureStore.setItemAsync('user_id', String(data.user_id));
    return data;
};

export const logout = async () => {
    await supabase.auth.signOut();
    await SecureStore.deleteItemAsync('access_token');
    await SecureStore.deleteItemAsync('user_role');
    await SecureStore.deleteItemAsync('user_id');
};

export const getMe = async () => {
    const { data } = await api.get('/api/auth/me');
    return data;
};

// ── Colis ─────────────────────────────────────────────────────────────────────

/** Returns ScanResult: { colis, assigned, tournee_name, tournee_fill, tournee_max, warning } */
export const scanBordereau = async (imageUri: string, fileName: string) => {
    const formData = new FormData();
    formData.append('file', { uri: imageUri, name: fileName, type: 'image/jpeg' } as any);
    const { data } = await api.post('/api/colis/scan', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
};

export const listColis = async (statut?: string) => {
    const { data } = await api.get('/api/colis', { params: statut ? { statut } : {} });
    return (data || []) as ColisSummary[];
};

export const updateColisNotes = async (
    colisId: string,
    notes: { instructions?: string; time_window_start?: string; time_window_end?: string }
) => {
    const { data } = await api.patch(`/api/colis/${colisId}/notes`, notes);
    return data;
};

export const markDelivered = async (id: string) => {
    const { data } = await api.patch(`/api/colis/${id}/deliver`);
    return data as DeliveryColisDetail;
};

export const deleteColis = async (id: string) => {
    await api.delete(`/api/colis/${id}`);
};

// ── Delivery Failures & Proofs ───────────────────────────────────────────────────

export const markFailed = async (colisId: string, reason: string, details?: string, photo?: string) => {
    const { data } = await api.patch(`/api/colis/${colisId}/fail`, { reason, details, photo });
    return data as { status: string; attempts: number };
};

export const listFailed = async () => {
    const { data } = await api.get('/api/colis/failed');
    return (data || []) as FailedColis[];
};

export const retryColis = async (colisId: string) => {
    const { data } = await api.post(`/api/colis/${colisId}/retry`);
    return data;
};

export const uploadProof = async (colisId: string, imageUri: string, lat?: number, lng?: number) => {
    const formData = new FormData();
    formData.append('file', { uri: imageUri, name: 'proof.jpg', type: 'image/jpeg' } as any);
    if (lat !== undefined) formData.append('lat', String(lat));
    if (lng !== undefined) formData.append('lng', String(lng));
    const { data } = await api.post(`/api/colis/${colisId}/proof`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data as { photo_url: string };
};

export const getProof = async (colisId: string) => {
    const { data } = await api.get(`/api/colis/${colisId}/proof`);
    return data;
};

// ── Analytics ─────────────────────────────────────────────────────────────────────

export const getDashboardStats = async () => {
    const { data } = await api.get('/api/analytics/dashboard');
    return data as DashboardData;
};

export const getTourneeStats = async (tourneeId: string) => {
    const { data } = await api.get(`/api/analytics/tournee/${tourneeId}`);
    return data;
};

export const getLivreurStats = async (livreurId: string, days: number = 7) => {
    const { data } = await api.get(`/api/analytics/livreur/${livreurId}`, { params: { days } });
    return data as LivreurPersonalStats;
};

export const getHistoricalStats = async (days: number = 7) => {
    const { data } = await api.get('/api/analytics/historical', { params: { days } });
    return (data || []) as HistoricalPoint[];
};

// ── Tournées ──────────────────────────────────────────────────────────────────

/** Phase 1: Admin pre-configures a zone before scanning */
export const setupTournee = async (payload: {
    zone_name: string;
    date: string;
    accepted_cp: string[];
    max_colis: number;
}) => {
    const { data } = await api.post('/api/tournees/setup', payload);
    return data;
};

/** Phase 3: Run OR-Tools on a tournée */
export const optimizeTournee = async (tourneeId: string) => {
    const { data } = await api.post(`/api/tournees/${tourneeId}/optimize`);
    return data;
};

/** Phase 3: Assign a livreur to a tournée */
export const assignLivreur = async (tourneeId: string, livreurId: string) => {
    const { data } = await api.patch(`/api/tournees/${tourneeId}/assign`, { livreur_id: livreurId });
    return data;
};

/** Phase 3: Admin manually marks tournée as ready */
export const markTourneeReady = async (tourneeId: string) => {
    const { data } = await api.patch(`/api/tournees/${tourneeId}/ready`);
    return data;
};

/** Phase 4: Livreur starts their tournée */
export const startTournee = async (tourneeId: string) => {
    const { data } = await api.patch(`/api/tournees/${tourneeId}/start`);
    return data;
};

/** Get full tournée with ordered colis */
export const getTournee = async (id: string) => {
    const { data } = await api.get(`/api/tournees/${id}`);
    return data as TourneeDetail;
};

/** List tournées (summaries) — filtered by date */
export const listTournees = async (date?: string) => {
    const { data } = await api.get('/api/tournees', { params: date ? { date_filter: date } : {} });
    return (data || []) as TourneeSummary[];
};

/** List available livreurs for assignment (admin only) */
export const listLivreurs = async () => {
    const { data } = await api.get('/api/admin/livreurs');
    return (data || []) as Livreur[];
};

export const createLivreur = async (payload: CreateLivreurPayload) => {
    const { data } = await api.post('/api/admin/livreurs', payload);
    return data as Livreur;
};

export const getTenantSettings = async () => {
    const { data } = await api.get('/api/settings/tenant');
    return data as TenantSettings;
};

export const updateTenantSettings = async (payload: TenantSettings) => {
    const { data } = await api.patch('/api/settings/tenant', payload);
    return data as TenantSettings;
};

export default api;
