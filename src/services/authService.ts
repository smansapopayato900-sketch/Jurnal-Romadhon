import { env, isSupabaseConfigured } from '../lib/env';
import { AuthService } from './contracts';
import { mockAuthService } from './mock/authMock';
import { supabaseAuthService } from './supabase/authSupabase';

export const authService: AuthService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseAuthService
    : mockAuthService;
