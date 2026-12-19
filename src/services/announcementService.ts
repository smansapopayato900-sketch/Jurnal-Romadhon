import { env, isSupabaseConfigured } from '../lib/env';
import { AnnouncementService } from './contracts';
import { mockAnnouncementService } from './mock/otherMocks';
import { supabaseAnnouncementService } from './supabase/otherSupabase';

export const announcementService: AnnouncementService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseAnnouncementService
    : mockAnnouncementService;
