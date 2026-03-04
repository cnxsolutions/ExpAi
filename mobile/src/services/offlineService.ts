/**
 * Offline Service - Gère le cache local et la synchronisation
 * KISS: Simple queue + AsyncStorage, pas de framework complexe
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

interface QueueItem {
    id: string;
    endpoint: string;
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: any;
    timestamp: number;
    retry_count: number;
}

class OfflineService {
    private queueKey = '@livrai_offline_queue';
    private cacheKey = '@livrai_cache_';
    private isOnline: boolean = true;
    private syncInProgress: boolean = false;

    constructor() {
        this.init();
    }

    private async init() {
        // Listen to network changes
        NetInfo.addEventListener(state => {
            this.isOnline = state.isConnected ?? false;
            if (this.isOnline && !this.syncInProgress) {
                this.sync();
            }
        });
    }

    /** Check if device is online */
    async checkConnection(): Promise<boolean> {
        const state = await NetInfo.fetch();
        this.isOnline = state.isConnected ?? false;
        return this.isOnline;
    }

    /** Add item to sync queue */
    async enqueue(endpoint: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', body?: any): Promise<void> {
        const item: QueueItem = {
            id: Date.now().toString(36) + Math.random().toString(36).substr(2),
            endpoint,
            method,
            body,
            timestamp: Date.now(),
            retry_count: 0,
        };

        try {
            const queue = await this.getQueue();
            queue.push(item);
            await AsyncStorage.setItem(this.queueKey, JSON.stringify(queue));
        } catch (e) {
            console.error('Offline enqueue error:', e);
        }
    }

    /** Get current queue */
    private async getQueue(): Promise<QueueItem[]> {
        try {
            const data = await AsyncStorage.getItem(this.queueKey);
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    }

    /** Sync queued requests */
    async sync(): Promise<{ success: number; failed: number }> {
        if (this.syncInProgress || !this.isOnline) {
            return { success: 0, failed: 0 };
        }

        this.syncInProgress = true;
        let success = 0;
        let failed = 0;

        try {
            const queue = await this.getQueue();
            const remaining: QueueItem[] = [];

            for (const item of queue) {
                try {
                    // Import api dynamically to avoid circular deps
                    const api = (await import('./api')).default;

                    let response;
                    switch (item.method) {
                        case 'GET':
                            response = await api.get(item.endpoint);
                            break;
                        case 'POST':
                            response = await api.post(item.endpoint, item.body);
                            break;
                        case 'PATCH':
                            response = await api.patch(item.endpoint, item.body);
                            break;
                        case 'DELETE':
                            response = await api.delete(item.endpoint);
                            break;
                    }

                    success++;
                } catch (e) {
                    item.retry_count++;
                    if (item.retry_count < 5) {
                        remaining.push(item);
                    }
                    failed++;
                }
            }

            // Update queue with remaining items
            await AsyncStorage.setItem(this.queueKey, JSON.stringify(remaining));
        } finally {
            this.syncInProgress = false;
        }

        return { success, failed };
    }

    /** Cache data locally */
    async cache(key: string, data: any): Promise<void> {
        try {
            await AsyncStorage.setItem(this.cacheKey + key, JSON.stringify({
                data,
                timestamp: Date.now(),
            }));
        } catch (e) {
            console.error('Cache error:', e);
        }
    }

    /** Get cached data */
    async getCached(key: string, maxAge: number = 5 * 60 * 1000): Promise<any | null> {
        try {
            const raw = await AsyncStorage.getItem(this.cacheKey + key);
            if (!raw) return null;

            const cached = JSON.parse(raw);
            const age = Date.now() - cached.timestamp;

            if (age > maxAge) {
                await AsyncStorage.removeItem(this.cacheKey + key);
                return null;
            }

            return cached.data;
        } catch {
            return null;
        }
    }

    /** Clear cache */
    async clearCache(): Promise<void> {
        try {
            const keys = await AsyncStorage.getAllKeys();
            const cacheKeys = keys.filter(k => k.startsWith(this.cacheKey));
            await AsyncStorage.multiRemove(cacheKeys);
        } catch (e) {
            console.error('Clear cache error:', e);
        }
    }

    /** Get queue status */
    async getQueueStatus(): Promise<{ pending: number; syncing: boolean }> {
        const queue = await this.getQueue();
        return {
            pending: queue.length,
            syncing: this.syncInProgress,
        };
    }
}

export default new OfflineService();
