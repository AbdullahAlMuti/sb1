import * as React from "react";

import { cn } from "@repo/ui/lib/utils";

export function SectionShell(props: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-t border-border py-4", props.className)}>
      <div className="text-[13px] font-semibold">{props.title}</div>
      <div className="mt-2">{props.children}</div>
    </section>
  );
}
