import { env, isSupabaseConfigured } from '../lib/env';
import { AdminService } from './contracts';
import { mockAdminService } from './mock/otherMocks';
import { supabaseAdminService } from './supabase/otherSupabase';

export const adminService: AdminService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseAdminService
    : mockAdminService;
