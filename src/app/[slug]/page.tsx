
'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { createClient } from '../../../../lib/supabase/client';
import MediaPicker from '../../../../components/MediaPicker';
import OfferSessions from '../../../../components/OfferSessions';

type Category = {
  id: string;
  name: string;
  active: boolean;
};

type OfferStatus =
  'draft' | 'published' | 'archived';

type OfferForm = {
  category_id: string;
  title: string;
  slug: string;
  subtitle: string;
  short_description: string;
  description: string;
  image_url: string;
  location: string;
  location_type: string;
  price: number;
  duration_minutes: number;
  min_participants: number;
  max_participants: number;
  booking_enabled: boolean;
  waitlist_enabled: boolean;
  booking_notice_hours: number;
  cancellation_notice_hours: number;
  booking_type: string;
  requirements: string;
  included_services: string;
  what_to_bring: string;
  seo_title: string;
  seo_description: string;
  featured: boolean;
  sort_order: number;
  status: OfferStatus;
};

const initialForm: OfferForm = {
  category_id: '',
  title: '',
  slug: '',
  subtitle: '',
  short_description: '',
  description: '',
  image_url: '',
  location: '',
  location_type: 'onsite',
  price: 0,
  duration_minutes: 60,
  min_participants: 1,
  max_participants: 1,
  booking_enabled: false,
  waitlist_enabled: false,
  booking_notice_hours: 24,
  cancellation_notice_hours: 48,
  booking_type: 'fixed_date',
  requirements: '',
  included_services: '',
  what_to_bring: '',
  seo_title: '',
  seo_description: '',
  featured: false,
  sort_order: 0,
  status: 'draft'
};

const colors = {
  green: '#293C20',
  olive: '#536B32',
  cream: '#F6F4E7',
  sage: '#B6C0A1',
  light: '#E5E9D8',
  brown: '#98603C'
};

const panel: CSSProperties = {
  background: 'rgba(255,255,255,0.75)',
  border: '1px solid #B6C0A1',
  borderRadius: '22px',
  padding: '22px',
  marginBottom: '22px',
  minWidth: 0
};
