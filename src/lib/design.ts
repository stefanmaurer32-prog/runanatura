
import { createClient } from '@supabase/supabase-js';

export const defaultDesign = {
  site_name: 'RUNA NATURA',
  site_claim: 'Zurück zu dir.',

  logo_url: '/images/logo.png',
  logo_width_desktop: 27.5,
  logo_width_mobile: 44,
  logo_max_width: 370,

  background_url: '/images/background.webp',
  background_enabled: true,
  background_color: '#F6F4E7',

  branch_url: '/images/branch.png',
  branch_top_left: true,
  branch_top_right: true,
  branch_bottom_left: false,
  branch_bottom_right: false,

  branch_opacity: 0.75,
  branch_saturation: 0.65,
  branch_width_desktop: 22,
  branch_width_mobile: 27,
  branch_max_width_desktop: 340,
  branch_max_width_mobile: 150,

  color_cream: '#F6F4E7',
  color_green: '#293C20',
  color_olive: '#536B32',
  color_brown: '#98603C',
  color_gold: '#B88E4C',
  color_sage: '#B6C0A1',

  heading_color: '#293C20',
  text_color: '#293C20',

  font_family: 'Comfortaa',
  font_size_desktop: 17,
  font_size_mobile: 16,
  font_weight: 400,
  line_height: 1.7,

  button_color_start: '#647545',
  button_color_end: '#344B25',
  button_text_color: '#FFFFFF',
  button_radius: 40,
  button_font_size: 15,

  newsletter_radius_desktop: 100,
  newsletter_radius_mobile: 30,
};

export type DesignSettings = typeof defaultDesign;

export const designFonts: Record<string, string> = {
  Comfortaa: "'Comfortaa', sans-serif",
  Arial: 'Arial, sans-serif',
  Georgia: 'Georgia, serif',
  Verdana: 'Verdana, sans-serif',
  Tahoma: 'Tahoma, sans-serif',
  'Trebuchet MS': "'Trebuchet MS', sans-serif",
};

const numberRanges: Record<string, [number, number]> = {
  logo_width_desktop: [10, 70],
  logo_width_mobile: [10, 90],
  logo_max_width: [100, 700],

  branch_opacity: [0, 1],
  branch_saturation: [0, 2],

  branch_width_desktop: [5, 45],
  branch_width_mobile: [5, 45],

  branch_max_width_desktop: [50, 600],
  branch_max_width_mobile: [50, 300],

  font_size_desktop: [12, 25],
  font_size_mobile: [12, 24],
  font_weight: [400, 700],
  line_height: [1.2, 2.5],

  button_radius: [0, 60],
  button_font_size: [10, 22],

  newsletter_radius_desktop: [0, 120],
  newsletter_radius_mobile: [0, 60],
};

function safeColor(
  value: unknown,
  fallback: string
): string {
  return (
    typeof value === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(value)
  )
    ? value
    : fallback;
}

function safeImage(
  value: unknown,
  fallback: string
): string {
  if (typeof value !== 'string') {
    return fallback;
  }

  if (
    !value ||
    value !== value.trim() ||
    /[\u0000-\u001f\u007f\\"'<>]/.test(value)
  ) {
    return fallback;
  }

  if (
    value.startsWith('/') &&
    !value.startsWith('//')
  ) {
    return value;
  }

  try {
    const url = new URL(value);

    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {}

  return fallback;
}

export function normalizeDesign(
  input: unknown
): DesignSettings {
  const source =
    input &&
    typeof input === 'object' &&
    !Array.isArray(input)
      ? input as Record<string, unknown>
      : {};

  const result: Record<
    string,
    string | number | boolean
  > = { ...defaultDesign };

  for (
    const [key, fallback]
    of Object.entries(defaultDesign)
  ) {
    const value = source[key];

    if (typeof fallback === 'boolean') {
      result[key] =
        typeof value === 'boolean'
          ? value
          : fallback;

      continue;
    }

    if (typeof fallback === 'number') {
      const range = numberRanges[key];

      result[key] =
        typeof value === 'number' &&
        Number.isFinite(value) &&
        range &&
        value >= range[0] &&
        value <= range[1]
          ? value
          : fallback;

      continue;
    }

    if (key.endsWith('_url')) {
      result[key] = safeImage(value, fallback);
      continue;
    }

    if (
      key.startsWith('color_') ||
      key.endsWith('_color') ||
      key.startsWith('button_color_')
    ) {
      result[key] = safeColor(value, fallback);
      continue;
    }

    if (key === 'font_family') {
      result[key] =
        typeof value === 'string' &&
        Object.prototype.hasOwnProperty.call(
          designFonts,
          value
        )
          ? value
          : fallback;

      continue;
    }

    if (typeof value === 'string') {
      const text = value.trim().slice(0, 150);

      result[key] =
        key === 'site_name' && !text
          ? fallback
          : text;
    }
  }

  return result as DesignSettings;
}

export async function getPublishedDesign():
  Promise<DesignSettings> {

  try {
    const url =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
      return { ...defaultDesign };
    }

    const supabase = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },

      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: 'no-store',
          }),
      },
    });

    const { data, error } = await supabase
      .from('cms_design')
      .select('settings')
      .eq('id', 'published')
      .maybeSingle();

    if (error || !data) {
      console.error(
        'Design konnte nicht geladen werden:',
        error
      );

      return { ...defaultDesign };
    }

    return normalizeDesign(data.settings);

  } catch (error) {
    console.error(
      'Fehler beim Laden des Designs:',
      error
    );

    return { ...defaultDesign };
  }
}

export function getDesignVariables(
  design: DesignSettings
): Record<string, string> {

  return {
    '--cream': design.color_cream,
    '--green': design.color_green,
    '--olive': design.color_olive,
    '--brown': design.color_brown,
    '--gold': design.color_gold,
    '--sage': design.color_sage,

    '--heading-color': design.heading_color,
    '--text-color': design.text_color,

    '--font':
      designFonts[design.font_family] ||
      designFonts.Comfortaa,

    '--font-size-desktop':
      `${design.font_size_desktop}px`,

    '--font-size-mobile':
      `${design.font_size_mobile}px`,

    '--font-weight':
      String(design.font_weight),

    '--line-height':
      String(design.line_height),

    '--logo-width-desktop':
      `${design.logo_width_desktop}%`,

    '--logo-width-mobile':
      `${design.logo_width_mobile}%`,

    '--logo-max-width':
      `${design.logo_max_width}px`,

    '--background-color':
      design.background_color,

    '--background-image':
      design.background_enabled
        ? `url(${JSON.stringify(
            design.background_url
          )})`
        : 'none',

    '--branch-image':
      `url(${JSON.stringify(
        design.branch_url
      )})`,

    '--branch-opacity':
      String(design.branch_opacity),

    '--branch-saturation':
      String(design.branch_saturation),

    '--branch-width-desktop':
      `${design.branch_width_desktop}vw`,

    '--branch-width-mobile':
      `${design.branch_width_mobile}vw`,

    '--branch-max-width-desktop':
      `${design.branch_max_width_desktop}px`,

    '--branch-max-width-mobile':
      `${design.branch_max_width_mobile}px`,

    '--branch-top-left':
      design.branch_top_left ? 'block' : 'none',

    '--branch-top-right':
      design.branch_top_right ? 'block' : 'none',

    '--branch-bottom-left':
      design.branch_bottom_left ? 'block' : 'none',

    '--branch-bottom-right':
      design.branch_bottom_right ? 'block' : 'none',

    '--button-color-start':
      design.button_color_start,

    '--button-color-end':
      design.button_color_end,

    '--button-text-color':
      design.button_text_color,

    '--button-radius':
      `${design.button_radius}px`,

    '--button-font-size':
      `${design.button_font_size}px`,

    '--newsletter-radius-desktop':
      `${design.newsletter_radius_desktop}px`,

    '--newsletter-radius-mobile':
      `${design.newsletter_radius_mobile}px`,
  };
}
