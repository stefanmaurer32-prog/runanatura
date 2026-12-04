export type OfferCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image_url: string | null;
  active: boolean;
  sort_order: number;
  updated_at: string;
};

export type OfferCategoryResult = { category: OfferCategory } | { error: string };
