import { env, isSupabaseConfigured } from '../lib/env';
import { StorageService } from './contracts';
import { mockStorageService } from './mock/prayerMock';
import { supabaseStorageService } from './supabase/prayerSupabase';

export const storageService: StorageService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseStorageService
    : mockStorageService;
