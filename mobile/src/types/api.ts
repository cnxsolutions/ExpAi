export interface LivreurStats {
    tournees: number;
    tournees_done: number;
    colis_livres: number;
    en_cours: boolean;
}

export interface Livreur {
    id: string;
    nom: string | null;
    email: string;
    role: 'livreur';
    created_at?: string;
    stats?: LivreurStats;
}

export interface CreateLivreurPayload {
    nom: string;
    email: string;
    password: string;
}

export interface TenantSettings {
    notification_enabled: boolean;
    notification_low_stock?: boolean;
    notification_failed_delivery: boolean;
    auto_optimize: boolean;
    max_colis_per_tournee: number;
    default_time_window_start: string;
    default_time_window_end: string;
}

export interface FailedColis {
    id: string;
    nom: string;
    adresse: string;
    code_postal: string;
    ville: string;
    telephone?: string;
    failure_attempts: number;
    last_failed_at: string | null;
    reason: 'absent' | 'wrong_address' | 'damaged' | 'refused' | 'other' | string;
    details?: string | null;
    photo_url?: string | null;
}

export interface DashboardData {
    date: string;
    colis_scanned: number;
    colis_delivered: number;
    colis_failed: number;
    tournees_completed: number;
    active_livreurs: number;
    success_rate: number;
    total_distance_m: number;
}

export interface HistoricalPoint {
    date: string;
    colis_delivered: number;
}

export interface ColisSummary {
    id: string;
    nom: string;
    adresse?: string;
    adresse_normalisee?: string;
    code_postal?: string;
    ville?: string;
    statut?: string;
    updated_at?: string;
}

export interface TourneeSummary {
    id: string;
    zone_name: string;
    date?: string;
    statut?: string;
    nb_colis?: number;
    distance_km?: number;
}

export interface LivreurPersonalStats {
    total_tournees: number;
    delivered_colis: number;
    success_rate: number;
    total_distance_m: number;
}

export interface DeliveryColisDetail {
    id: string;
    nom: string;
    adresse: string;
    adresse_normalisee?: string;
    code_postal: string;
    ville: string;
    instructions?: string;
    telephone?: string;
    lat?: number;
    lng?: number;
    statut: string;
    image_url?: string;
    time_window_start?: string;
    time_window_end?: string;
}

export interface TourneeColis extends DeliveryColisDetail {
    updated_at?: string;
}

export interface TourneeDetail {
    id: string;
    zone_name: string;
    date: string;
    statut: string;
    colis: TourneeColis[];
}
