/** Placeholders the server swaps for product data. */
export function FieldList({ fields }: { fields: string[] }) {
  return (
    <span className="mt-2 block leading-6">
      Filled in for each product:{" "}
      {fields.map((f) => <code key={f} className="mr-1 whitespace-nowrap rounded bg-muted px-1 py-0.5 text-[11px] text-foreground">{f}</code>)}
    </span>
  );
}
