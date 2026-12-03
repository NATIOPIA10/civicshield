import { Route, Routes } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PublicLayout, { Contained } from "./components/PublicLayout";
import StaffLayout from "./components/StaffLayout";
import StaffPortalEntry from "./components/StaffPortalEntry";
import AboutPage from "./pages/AboutPage";
import AnnouncementsAdminPage from "./pages/AnnouncementsAdminPage";
import AccountSettings from "./pages/AccountSettings";
import AuditLogsPage from "./pages/AuditLogsPage";
import ContactPage from "./pages/ContactPage";
import Dashboard from "./pages/Dashboard";
import FeedbackPage from "./pages/FeedbackPage";
import HelpPage from "./pages/HelpPage";
import Home from "./pages/Home";
import InstitutionDashboard from "./pages/InstitutionDashboard";
import OrganizationsPage from "./pages/OrganizationsPage";
import PrivacyPage from "./pages/PrivacyPage";
import PublicAnnouncements from "./pages/PublicAnnouncements";
import PublicIssues from "./pages/PublicIssues";
import ReportForm from "./pages/ReportForm";
import StaffArea from "./pages/StaffArea";
import StaffReport from "./pages/StaffReport";
import TrackReport from "./pages/TrackReport";
import UsersPage from "./pages/UsersPage";

export default function App() {
  const { t } = useTranslation();

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route element={<Contained />}>
          <Route path="about" element={<AboutPage />} />
          <Route path="announcements" element={<PublicAnnouncements />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="issues" element={<PublicIssues />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="report" element={<ReportForm />} />
          <Route path="track" element={<TrackReport />} />
        </Route>
        <Route path="*" element={<p className="py-16">{t("pages.notFound")}</p>} />
      </Route>

      <Route path="staff/*" element={<StaffPortalEntry />} />

      <Route path="city-admin" element={<StaffLayout portal="admin" />}>
        <Route index element={<Dashboard />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="reports" element={<StaffArea />} />
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="announcements" element={<AnnouncementsAdminPage />} />
        <Route path="audit" element={<AuditLogsPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="reports/:id" element={<StaffReport />} />
        <Route path="report/:id" element={<StaffReport />} />
      </Route>

      <Route path="institution" element={<StaffLayout portal="institution" />}>
        <Route index element={<InstitutionDashboard />} />
        <Route path="dashboard" element={<InstitutionDashboard />} />
        <Route path="reports" element={<StaffArea />} />
        <Route path="reports/:id" element={<StaffReport />} />
        <Route path="report/:id" element={<StaffReport />} />
        <Route path="account" element={<AccountSettings />} />
      </Route>

    </Routes>
  );
}
