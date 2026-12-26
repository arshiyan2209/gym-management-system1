import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  PanelLeft,
  Menu as Bars,
  Bell,
  ChevronDown,
  ArrowLeft,
  Building2,
} from "lucide-react";
import { Brand, Menu, Button, Modal, Empty, PageHeader, Status } from "@/ui";
import { modules, primary, management } from "@/app/modules";
import Overview from "./Overview";
function Navigation({ compact = false }: { compact?: boolean }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Gym navigation">
      {[primary, management].map((group, i) => (
        <div key={i}>
          <small>{i ? "Manage" : "Workspace"}</small>
          {group.map(([path, name, Icon]) => (
            <Link
              title={compact ? name : undefined}
              aria-label={name}
              className={
                pathname.endsWith("/demo/" + path) ? "active" : undefined
              }
              aria-current={
                pathname.endsWith("/demo/" + path) ? "page" : undefined
              }
              key={path}
              to={"/demo/" + path}
            >
              <Icon />
              <span>{name}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
export default function Workspace({
  module: [path, name, Icon, description],
}: {
  module: (typeof modules)[number];
}) {
  const [compact, set] = useState(false);
  const { search, key } = useLocation();
  const title =
    search === "?filter=pending" && path === "payments" ? "Pending fees" : name;
  return (
    <div className={"workspace " + (compact ? "compact" : "")}>
      <title>{`${title} · GymOS demo`}</title>
      <aside>
        <Brand />
        <Navigation compact={compact} />
      </aside>
      <div className="desk">
        <header className="toolbar">
          <div className="wide-only">
            <Button
              aria-label="Toggle sidebar"
              aria-expanded={!compact}
              size="icon"
              variant="ghost"
              onClick={() => set(!compact)}
            >
              <PanelLeft />
            </Button>
          </div>
          <div className="narrow-only">
            <Modal
              key={key}
              trigger={
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Open navigation"
                >
                  <Bars />
                </Button>
              }
              title="GymOS"
              drawer
            >
              <Navigation />
            </Modal>
          </div>
          <Link className="gym" to="/demo/select">
            <Building2 />
            Pulse Fitness <ChevronDown size={14} />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="ghost" size="icon">
              <Link aria-label="Notifications" to="/demo/notifications">
                <Bell />
              </Link>
            </Button>
            <Menu
              trigger={
                <Button
                  variant="ghost"
                  aria-label="Profile menu for AS"
                  className="user"
                >
                  <span className="avatar">AS</span>
                  <ChevronDown size={14} />
                </Button>
              }
              items={{
                "Gym settings": "/demo/settings",
                "Choose a gym": "/demo/select",
                "Exit demo": "/",
              }}
            />
          </div>
        </header>
        <main id="content" tabIndex={-1} className="desk-content">
          <div className="notice">
            <Status>Demo</Status>Sample data only. Actions open previews.
          </div>
          {path === "dashboard" ? (
            <Overview />
          ) : (
            <>
              <PageHeader title={title} />
              <Empty title="Coming in a future release">
                <Icon size={36} className="mx-auto my-5" />
                <p>{description}</p>
                <Button asChild className="mt-6">
                  <Link to="/demo/dashboard">
                    <ArrowLeft />
                    Back to overview
                  </Link>
                </Button>
              </Empty>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
