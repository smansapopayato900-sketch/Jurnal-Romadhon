import { env, isSupabaseConfigured } from '../lib/env';
import { FastingService } from './contracts';
import { mockFastingService } from './mock/otherMocks';
import { supabaseFastingService } from './supabase/otherSupabase';

export const fastingService: FastingService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseFastingService
    : mockFastingService;
