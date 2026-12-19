import { env, isSupabaseConfigured } from '../lib/env';
import { ExportService } from './contracts';
import { mockExportService } from './mock/otherMocks';
import { supabaseExportService } from './supabase/otherSupabase';

export const exportService: ExportService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseExportService
    : mockExportService;
