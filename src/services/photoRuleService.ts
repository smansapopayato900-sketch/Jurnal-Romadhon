import { env, isSupabaseConfigured } from '../lib/env';
import { PhotoRuleService } from './contracts';
import { mockPhotoRuleService } from './mock/prayerMock';
import { supabasePhotoRuleService } from './supabase/prayerSupabase';

export const photoRuleService: PhotoRuleService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabasePhotoRuleService
    : mockPhotoRuleService;
