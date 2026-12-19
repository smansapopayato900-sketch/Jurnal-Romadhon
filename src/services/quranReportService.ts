import { env, isSupabaseConfigured } from '../lib/env';
import { QuranReportService } from './contracts';
import { mockQuranReportService } from './mock/otherMocks';
import { supabaseQuranReportService } from './supabase/otherSupabase';

export const quranReportService: QuranReportService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseQuranReportService
    : mockQuranReportService;
