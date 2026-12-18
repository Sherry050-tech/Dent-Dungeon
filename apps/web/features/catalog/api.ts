
import { api } from "@/lib/api";
import type {
  CatalogItem,
  CatalogInput,
  UpdateCatalogInput,
  StarterPackResult,
} from "@/types/api";

export interface CatalogFilters {
  search?: string;
  category?: string;
  is_active?: boolean;
  page?: number;
  limit?: number;
}

export interface CatalogListResponse {
  items: CatalogItem[];
  total: number;
  page: number;
  limit: number;
}

export function listCatalog(
  filters: CatalogFilters = {}
): Promise<CatalogListResponse> {
  const params = new URLSearchParams();

  if (filters.search) params.set("search", filters.search);
  if (filters.category) params.set("category", filters.category);
  if (filters.is_active !== undefined) {
    params.set("is_active", String(filters.is_active));
  }
  if (filters.page !== undefined) params.set("page", String(filters.page));
  if (filters.limit !== undefined) params.set("limit", String(filters.limit));

  const query = params.toString();

  return api<CatalogListResponse>(
    `/treatment-catalog${query ? `?${query}` : ""}`
  );
}

export function createCatalogItem(
  input: CatalogInput
): Promise<CatalogItem> {
  return api<CatalogItem>("/treatment-catalog", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCatalogItem(
  id: string,
  input: UpdateCatalogInput
): Promise<CatalogItem> {
  return api<CatalogItem>(`/treatment-catalog/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function addStarterPack(): Promise<StarterPackResult> {
  return api<StarterPackResult>("/treatment-catalog/starter-pack", {
    method: "POST",
  });
}
