import { env, isSupabaseConfigured } from '../lib/env';
import { StatsService } from './contracts';
import { mockStatsService } from './mock/otherMocks';
import { supabaseStatsService } from './supabase/otherSupabase';

export const statsService: StatsService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseStatsService
    : mockStatsService;
