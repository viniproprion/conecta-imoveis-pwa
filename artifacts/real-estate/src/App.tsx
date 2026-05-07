import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { useAuth } from "@/context/useAuth";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import PropertyList from "@/pages/PropertyList";
import PropertyDetail from "@/pages/PropertyDetail";
import AddProperty from "@/pages/AddProperty";
import EditProperty from "@/pages/EditProperty";
import AdminPanel from "@/pages/AdminPanel";
import ChangePassword from "@/pages/ChangePassword";
import About from "@/pages/About";
import AgioList from "@/pages/AgioList";
import AddAgio from "@/pages/AddAgio";
import EditAgio from "@/pages/EditAgio";
import CrmPage from "@/pages/CrmPage";
import Landing from "@/pages/Landing";
import VerifyEmail from "@/pages/VerifyEmail";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><p className="text-gray-500">Carregando...</p></div>;
  if (!user) return <Redirect to="/login" />;
  if (user.forcePasswordChange) return <Redirect to="/change-password" />;
  return <Component />;
}

function AdminRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><p className="text-gray-500">Carregando...</p></div>;
  if (!user) return <Redirect to="/login" />;
  if (user.role !== "admin") return <Redirect to="/properties" />;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/verify-email" component={VerifyEmail} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/change-password" component={() => <ChangePassword />} />
      <Route path="/admin" component={() => <AdminRoute component={AdminPanel} />} />
      <Route path="/properties" component={() => <ProtectedRoute component={PropertyList} />} />
      <Route path="/properties/new" component={() => <ProtectedRoute component={AddProperty} />} />
      <Route path="/properties/:id/edit" component={() => <ProtectedRoute component={EditProperty} />} />
      <Route path="/properties/:id" component={() => <ProtectedRoute component={PropertyDetail} />} />
      <Route path="/about" component={() => <ProtectedRoute component={About} />} />
      <Route path="/agios/new" component={() => <ProtectedRoute component={AddAgio} />} />
      <Route path="/agios/:id/edit" component={() => <ProtectedRoute component={EditAgio} />} />
      <Route path="/agios" component={() => <ProtectedRoute component={AgioList} />} />
      <Route path="/crm" component={() => <ProtectedRoute component={CrmPage} />} />
      <Route component={() => <Redirect to="/properties" />} />
    </Switch>
  );
}

function App() {
  return (
    <AuthProvider>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <Router />
      </WouterRouter>
      <Toaster position="top-center" richColors />
    </AuthProvider>
  );
}

export default App;
