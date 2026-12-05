import { Navigate, Outlet, useLocation } from "react-router-dom";
import { WorkerAuthProvider } from "../context/WorkerAuthContext";
import { WorkerDataProvider } from "../context/WorkerDataContext";

export function WorkerPortalShell() {
  return (
    <WorkerAuthProvider>
      <WorkerDataProvider>
        <Outlet />
      </WorkerDataProvider>
    </WorkerAuthProvider>
  );
}

export function WorkerPathRedirect() {
  const { pathname, search } = useLocation();
  if (pathname === "/worker/login") {
    return <Navigate to="/staff" replace />;
  }
  const rest = pathname.replace(/^\/worker\/?/, "");
  const target = rest ? `/staff/worker/${rest}${search}` : `/staff/worker${search}`;
  return <Navigate to={target} replace />;
}
