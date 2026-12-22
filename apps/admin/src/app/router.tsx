import { Fragment } from "react";
import { Navigate, Route, useLocation } from "react-router-dom";
import { adminRoutes, viewRedirects } from "./routes";

/** Strip a leading `/admin` so the old `/admin/*` mount collapses onto the canonical root tree. */
export function StripAdminPrefix() {
  const location = useLocation();
  const next = location.pathname.replace(/^\/admin/, "") || "/";
  return <Navigate to={`${next}${location.search}${location.hash}`} replace />;
}

/** The protected admin routes, plus a redirect for every older path. */
export function renderAdminRouteChildren() {
  return (
    <Fragment>
      {adminRoutes.map((def) => (
        <Fragment key={def.path}>
          {def.index && <Route index element={def.element} />}
          <Route path={def.path} element={def.element} />
          {def.redirectFrom?.map((from) => (
            <Route key={from} path={from} element={<Navigate to={`/${def.path}`} replace />} />
          ))}
        </Fragment>
      ))}
      {Object.entries(viewRedirects).map(([from, to]) => (
        <Route key={from} path={from} element={<Navigate to={to} replace />} />
      ))}
    </Fragment>
  );
}
