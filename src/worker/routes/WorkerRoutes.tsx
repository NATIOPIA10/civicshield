import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getSession } from "../../api/client";
import { WorkerAuthProvider } from "../context/WorkerAuthContext";
import { WorkerDataProvider } from "../context/WorkerDataContext";

export function WorkerPathRedirect() {
  const { pathname, search, hash } = useLocation();
  const target = pathname.replace(/^\/worker(?=\/|$)/, "/staff/worker");
  return <Navigate to={`${target}${search}${hash}`} replace />;
}

export function WorkerPortalShell() {
  const session = getSession();

  if (session?.role !== "worker") {
    return <Navigate to="/staff" replace />;
  }

  return (
    <WorkerAuthProvider>
      <WorkerDataProvider>
        <Outlet />
      </WorkerDataProvider>
    </WorkerAuthProvider>
  );
}
