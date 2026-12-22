import { Link } from "react-router-dom";

/** Name over email, one line each, linking to the customer page. */
export function CustomerCell({ id, name, email }: { id: string | null; name: string | null; email: string | null }) {
  const title = name || email || "No name";
  const body = (
    <>
      <span className="block truncate font-medium" title={title}>{title}</span>
      {name && email && <span className="block truncate text-xs text-muted-foreground" title={email}>{email}</span>}
    </>
  );
  const box = "block max-w-[130px] sm:max-w-[280px]";
  return id ? (
    <Link to={`/users/${id}`} onClick={(e) => e.stopPropagation()} className={`${box} hover:underline`}>{body}</Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
