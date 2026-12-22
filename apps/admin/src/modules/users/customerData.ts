import { rpc } from "@/core/data/resource";

export const PART_SIZE = 200;
const AT_ONCE = 4;

/** Everything saved about one customer, part by part so a large account does not time out. */
export async function collectCustomerData(userId: string, onProgress?: (done: number, total: number) => void) {
  const tables = await rpc<{ name: string; row_count: number }[]>("start_customer_download_admin", { p_user_id: userId });
  const parts = tables.flatMap((t) => Array.from({ length: Math.ceil(t.row_count / PART_SIZE) }, (_, i) => ({ name: t.name, offset: i * PART_SIZE })));
  const rows: unknown[][] = new Array(parts.length);
  let next = 0;
  let done = 0;
  const work = async () => {
    while (next < parts.length) {
      const i = next++;
      rows[i] = await rpc<unknown[]>("customer_download_part_admin", { p_user_id: userId, p_name: parts[i].name, p_offset: parts[i].offset, p_limit: PART_SIZE });
      onProgress?.(++done, parts.length);
    }
  };
  try {
    await Promise.all(Array.from({ length: AT_ONCE }, work));
  } catch (error) {
    next = parts.length; // The other workers stop too.
    throw error;
  }

  const data: Record<string, unknown[]> = Object.fromEntries(tables.map((t) => [t.name, []]));
  parts.forEach((p, i) => data[p.name].push(...rows[i]));
  // A sync during the download can move rows; a file with gaps must not look complete.
  const short = tables.find((t) => data[t.name].length < t.row_count);
  if (short) throw new Error("The data changed during the download. Try again.");
  return { created_at: new Date().toISOString(), customer_id: userId, data };
}

export function saveAsFile(name: string, content: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
