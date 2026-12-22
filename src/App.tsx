import { Navigate, Route, Routes } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PublicLayout, { Contained } from "./components/PublicLayout";
import StaffLayout from "./components/StaffLayout";
import AdminWorkersPage from "./pages/AdminWorkersPage";
import CitizenAccountPage from "./pages/CitizenAccountPage";
import Dashboard from "./pages/Dashboard";
import AdminProfilePage from "./pages/AdminProfilePage";
import Home from "./pages/Home";
import OrganizationsPage from "./pages/OrganizationsPage";
import ProviderWorkersPage from "./pages/ProviderWorkersPage";
import PublicIssues from "./pages/PublicIssues";
import ReportForm from "./pages/ReportForm";
import StaffArea from "./pages/StaffArea";
import StaffReport from "./pages/StaffReport";
import TrackReport from "./pages/TrackReport";
import UsersPage from "./pages/UsersPage";
import WorkerDashboard from "./pages/WorkerDashboard";
import { ProviderNotificationsPage } from "./provider/pages/ProviderNotificationsPage";
import { ProviderAdminReportsPage } from "./provider/pages/ProviderAdminReportsPage";
import { ProviderOverviewPage } from "./provider/pages/ProviderOverviewPage";
import { ProviderProfilePage } from "./provider/pages/ProviderProfilePage";
import { ProviderTasksPage } from "./provider/pages/ProviderTasksPage";
import { ProviderWorkerReportDetailPage } from "./provider/pages/ProviderWorkerReportDetailPage";
import { ProviderWorkerReportsPage } from "./provider/pages/ProviderWorkerReportsPage";
import { WorkerDashboardPage } from "./worker/pages/WorkerDashboardPage";
import { WorkerMapPage } from "./worker/pages/WorkerMapPage";
import { WorkerNotificationsPage } from "./worker/pages/WorkerNotificationsPage";
import { WorkerProfilePage } from "./worker/pages/WorkerProfilePage";
import { WorkerReportDetailPage } from "./worker/pages/WorkerReportDetailPage";
import { WorkerReportsPage } from "./worker/pages/WorkerReportsPage";
import { WorkerSubmitReportPage } from "./worker/pages/WorkerSubmitReportPage";
import { WorkerTaskDetailPage } from "./worker/pages/WorkerTaskDetailPage";
import { WorkerTasksPage } from "./worker/pages/WorkerTasksPage";
import { WorkerPathRedirect, WorkerPortalShell } from "./worker/routes/WorkerRoutes";

export default function App() {
  const { t } = useTranslation();

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route element={<Contained />}>
          <Route path="issues" element={<PublicIssues />} />
          <Route path="report" element={<ReportForm />} />
          <Route path="track" element={<TrackReport />} />
          <Route path="citizen" element={<CitizenAccountPage />} />
          <Route path="*" element={<p className="py-16">{t("pages.notFound")}</p>} />
        </Route>
      </Route>

      <Route path="signup" element={<Navigate to="/staff?mode=signup" replace />} />
      <Route path="worker/login" element={<Navigate to="/staff" replace />} />
      <Route path="worker/*" element={<WorkerPathRedirect />} />

      <Route path="staff" element={<StaffLayout />}>
        <Route index element={<StaffArea />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="workers" element={<AdminWorkersPage />} />
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="profile" element={<AdminProfilePage />} />
        <Route path="provider/workers" element={<ProviderWorkersPage />} />
        <Route path="provider/overview" element={<ProviderOverviewPage />} />
        <Route path="provider/tasks" element={<ProviderTasksPage />} />
        <Route path="provider/worker-reports" element={<ProviderWorkerReportsPage />} />
        <Route path="provider/worker-reports/:id" element={<ProviderWorkerReportDetailPage />} />
        <Route path="provider/admin-reports" element={<ProviderAdminReportsPage />} />
        <Route path="provider/notifications" element={<ProviderNotificationsPage />} />
        <Route path="provider/profile" element={<ProviderProfilePage />} />
        <Route path="worker" element={<WorkerPortalShell />}>
          <Route index element={<WorkerDashboard />} />
          <Route path="dashboard" element={<WorkerDashboardPage />} />
          <Route path="tasks" element={<WorkerTasksPage />} />
          <Route path="tasks/:id" element={<WorkerTaskDetailPage />} />
          <Route path="map" element={<WorkerMapPage />} />
          <Route path="submit-report" element={<WorkerSubmitReportPage />} />
          <Route path="submit-report/:taskId" element={<WorkerSubmitReportPage />} />
          <Route path="reports" element={<WorkerReportsPage />} />
          <Route path="reports/:id" element={<WorkerReportDetailPage />} />
          <Route path="notifications" element={<WorkerNotificationsPage />} />
          <Route path="profile" element={<WorkerProfilePage />} />
        </Route>
        <Route path="report/:id" element={<StaffReport />} />
      </Route>
    </Routes>
  );
}
