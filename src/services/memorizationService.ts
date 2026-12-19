import { env, isSupabaseConfigured } from '../lib/env';
import { MemorizationService } from './contracts';
import { mockMemorizationService } from './mock/otherMocks';
import { supabaseMemorizationService } from './supabase/otherSupabase';

export const memorizationService: MemorizationService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseMemorizationService
    : mockMemorizationService;
