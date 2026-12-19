import { env, isSupabaseConfigured } from '../lib/env';
import { PrayerReportService } from './contracts';
import { mockPrayerReportService } from './mock/prayerMock';
import { supabasePrayerReportService } from './supabase/prayerSupabase';

export const prayerReportService: PrayerReportService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabasePrayerReportService
    : mockPrayerReportService;
