import { apps, appGroups } from "@/config/apps";
import { NavLink, NavGroup, AppConfig } from "@/types";
import { opens_in_new_tab } from "@/lib/app-theme";
import { getUserRolesByApp, getUserRole, getUsuarioDepartamento } from "@/actions/apps";
import { can_access_shell_app } from "@/lib/shell-app-access";
import { canAccessTedApp, isTedMember } from "@/actions/ted";
import {
  DashboardExplorer,
  type DashboardGroupItem,
} from "@/components/dashboard/DashboardExplorer";

function flattenNavLinks(navLinks: (NavLink | NavGroup)[]): NavLink[] {
  return navLinks.flatMap((item) =>
    "groupLabel" in item ? item.links : [item],
  );
}

export default async function DashboardPage() {
  const [userRolesByApp, globalRole, tedMember, canTedApp, userDept] = await Promise.all([
    getUserRolesByApp(),
    getUserRole(),
    isTedMember(),
    canAccessTedApp(),
    getUsuarioDepartamento(),
  ]);

  const canAccessApp = (app: AppConfig) =>
    can_access_shell_app(app, userRolesByApp, globalRole, userDept);

  const allowedApps = apps.filter(
    (app) => !app.hiddenFromDashboard && canAccessApp(app),
  );

  // Serialize RBAC-filtered groups & shortcuts for the client explorer.
  const activeGroups: DashboardGroupItem[] = appGroups
    .map((group) => ({
      id: group.id,
      label: group.label,
      description: group.description,
      apps: allowedApps
        .filter((app) => app.groupId === group.id)
        .map((app) => {
          const isPlaceholder = app.basePath === "#";
          const isTedLocked = app.id === "ted" && !canTedApp;
          const external = opens_in_new_tab(app);
          const href = external
            ? app.upstreamUrl ?? "#"
            : app.id === "ted" && !tedMember && canTedApp
              ? "/ted/planificacion/objetivos"
              : app.basePath;

          return {
            id: app.id,
            href,
            external,
            isLocked: isPlaceholder || isTedLocked,
            shortcuts: flattenNavLinks(app.navLinks).map((link) => link.label),
          };
        }),
    }))
    .filter((group) => group.apps.length > 0)
    .sort((a, b) => {
      const orderA = appGroups.find((g) => g.id === a.id)?.dashboardOrder ?? 999;
      const orderB = appGroups.find((g) => g.id === b.id)?.dashboardOrder ?? 999;
      return orderA - orderB;
    });

  return (
    <div className="px-6 sm:px-10 py-6 sm:py-8 w-full max-w-[1260px] mx-auto">
      <DashboardExplorer groups={activeGroups} />
    </div>
  );
}
