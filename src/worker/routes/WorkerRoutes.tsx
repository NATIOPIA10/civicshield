import { Navigate, Outlet, useLocation } from "react-router-dom";
<<<<<<< HEAD
import { WorkerAuthProvider } from "../context/WorkerAuthContext";
import { WorkerDataProvider } from "../context/WorkerDataContext";

export function WorkerPortalShell() {
=======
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

>>>>>>> main
  return (
    <WorkerAuthProvider>
      <WorkerDataProvider>
        <Outlet />
      </WorkerDataProvider>
    </WorkerAuthProvider>
  );
}
<<<<<<< HEAD

export function WorkerPathRedirect() {
  const { pathname, search } = useLocation();
  if (pathname === "/worker/login") {
    return <Navigate to="/staff" replace />;
  }
  const rest = pathname.replace(/^\/worker\/?/, "");
  const target = rest ? `/staff/worker/${rest}${search}` : `/staff/worker${search}`;
  return <Navigate to={target} replace />;
}
=======
>>>>>>> main
