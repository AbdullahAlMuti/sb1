/** Settings the admin keeps in public.app_config. */
export interface ConfigClient {
  // deno-lint-ignore no-explicit-any
  from(table: string): any;
}

/** The saved value on top of the built-in one; the built-in one alone when it can't be read. */
export async function readConfig<T extends object>(supabase: ConfigClient, key: string, builtIn: T): Promise<T> {
  try {
    const { data, error } = await supabase.from("app_config").select("value").eq("key", key).maybeSingle();
    if (error) throw new Error(error.message);
    return { ...builtIn, ...(data?.value ?? {}) };
  } catch (error) {
    console.error(`[app-config] could not read ${key}: ${error instanceof Error ? error.message : error}`);
    return builtIn;
  }
}

export interface ExtensionControl {
  minimumVersion: string;
  pausedSuppliers: string[];
}
export const EXTENSION_OPEN: ExtensionControl = { minimumVersion: "1.0.0", pausedSuppliers: [] };

/** Is version `a` older than `b`? "1.10.0" is newer than "1.9.0". */
export function isOlder(a: string, b: string): boolean {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}
