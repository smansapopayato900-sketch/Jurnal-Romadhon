import { env, isSupabaseConfigured } from '../lib/env';
import { ReviewService } from './contracts';
import { mockReviewService } from './mock/reviewMock';
import { supabaseReviewService } from './supabase/reviewSupabase';

export const reviewService: ReviewService =
  env.dataMode === 'supabase' && isSupabaseConfigured()
    ? supabaseReviewService
    : mockReviewService;
