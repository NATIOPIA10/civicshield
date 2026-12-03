import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { getSession, setSession } from "../api/client";
import StaffLogin from "../pages/StaffLogin";
import { portalRoot } from "../portalRoutes";

export default function StaffPortalEntry() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const session = getSession();
  const legacySuffix = pathname.replace(/^\/staff\/?/, "").replace(/^report\//, "reports/");
  const targetFor = (role: "admin" | "provider") => {
    const root = portalRoot(role === "admin" ? "admin" : "institution");
    const adminOnly = ["organizations", "users", "audit", "feedback"];
    const defaultSuffix = search ? "reports" : "dashboard";
    const suffix = role === "provider" && adminOnly.some((path) => legacySuffix === path || legacySuffix.startsWith(`${path}/`))
      ? "reports"
      : legacySuffix || defaultSuffix;
    return `${root}/${suffix}${search}`;
  };
  if (session) return <Navigate to={targetFor(session.role)} replace />;
  return <StaffLogin onLogin={(nextSession) => {
    setSession(nextSession);
    navigate(targetFor(nextSession.role), { replace: true });
  }} />;
}
