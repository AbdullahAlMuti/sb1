import { cardClass, linkClass, Note } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";

export default function InboxPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Messages" description="What customers write to you" />
      <section className={cardClass}>
        <Note title="No messages here yet">
          Customers write to <a className={linkClass} href="mailto:support@sellersuit.com">support@sellersuit.com</a> today.
          Messages show here once the Help form is connected.
        </Note>
      </section>
    </div>
  );
}
