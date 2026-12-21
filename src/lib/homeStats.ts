import { supabase } from "@/integrations/supabase/client";

export type HomeStats = {
  period_days: 30;
  discoverable_apps: number;
  app_page_views: number;
  searches: number;
  new_apps: number;
  new_members: number;
};

const fields = ["discoverable_apps", "app_page_views", "searches", "new_apps", "new_members"] as const;

export async function loadHomeStats(): Promise<HomeStats | null> {
  try {
    const client = supabase as unknown as {
      rpc: (name: string) => Promise<{ data: unknown; error: unknown }>;
    };
    const { data, error } = await client.rpc("rocket_public_homepage_stats");
    if (error || !data || typeof data !== "object") return null;
    const result = data as Record<string, unknown>;
    if (result.period_days !== 30 || fields.some((field) => {
      const value = result[field];
      return typeof value !== "number" || !Number.isSafeInteger(value) || value < 0;
    })) return null;
    return {
      period_days: 30,
      discoverable_apps: result.discoverable_apps as number,
      app_page_views: result.app_page_views as number,
      searches: result.searches as number,
      new_apps: result.new_apps as number,
      new_members: result.new_members as number,
    };
  } catch {
    return null;
  }
}
