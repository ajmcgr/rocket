import {
  lazy,
  Suspense,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "@/lib/router-compat";
import {
  Bookmark,
  Compass,
  Zap,
  Layers3,
  Plus,
  Flame,
  TrendingUp,
  Wallet,
  Megaphone,
  ShieldCheck,
  Grid2X2,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Clock3,
  Star,
  MessageCircle,
  Handshake,
  CreditCard,
  Share2,
  Tag,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import GrowthAttribution from "./GrowthAttribution";
import Logo from "./Logo";
import sidebarIconWhite from "@/assets/rocket-sidebar-icon-white.png.asset.json";
import { useAuth } from "@/contexts/AuthContext";
import { useMyProfileHref } from "@/hooks/useMyProfileHref";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { MobilePrimaryNav, PublicMobileNav } from "./PrimaryNav";
import ThemeToggle from "./ThemeToggle";
import WorkspaceSwitcher from "./WorkspaceSwitcher";
import NotificationsBell from "./NotificationsBell";
import HeaderShareBoundary from "./HeaderShareBoundary";
const ShareExportModal = lazy(() => import("./ShareExportModal"));
import LanguageSelector from "./LanguageSelector";
import { recordDiscoverySearch } from "@/lib/discoveryTracking";
import { createNavigationItems } from "@/lib/createNavigation";
import { supabase } from "@/integrations/supabase/client";

const siteShareUrl = () => {
  const url = new URL("/", typeof window !== "undefined" ? window.location.origin : "https://tryrocket.ai");
  url.searchParams.set("utm_source", "rocket_share");
  url.searchParams.set("utm_content", "official_card_20261014");
  return url.toString();
};

type NavItem = { label: string; to: string; icon: LucideIcon; match?: string };
export const isMarketplaceSidebarItemActive = (
  label: string,
  to: string,
  pathname: string,
  search: string,
) => {
  if (label === "Advertise" || label === "Buy with Rocket" || label === "Rocket ID" || label === "Sell my app")
    return pathname === to;
  return (
    pathname + search === to ||
    (to === "/discover" && pathname === "/discover" && !search) ||
    (to === "/saved-apps" && pathname === "/saved-apps") ||
    (to === "/collections" && pathname.startsWith("/collections/")) ||
    (to === "/my-collections" &&
      (pathname.startsWith("/my-collections/") ||
        pathname === "/saved-apps")) ||
    (to === "/submit" && pathname === "/submit") ||
    (to === "/create" && pathname === "/create") ||
    (to === "/docs" && pathname.startsWith("/docs/")) ||
    (label === "Developer" && pathname.startsWith("/developer"))
  );
};
const sections: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Discover",
    items: [
      { label: "Discover", to: "/discover", icon: Compass },
      { label: "Rankings", to: "/discover?view=rankings", icon: TrendingUp },
      { label: "New", to: "/discover?view=new", icon: Flame },
      { label: "Rising", to: "/rising", icon: Zap },
      { label: "Categories", to: "/discover?view=categories", icon: Grid2X2 },
      { label: "Collections", to: "/collections", icon: Bookmark },
      { label: "Marketplace", to: "/marketplace", icon: Wallet },
    ],
  },
  {
    heading: "Apps",
    items: [
      { label: "Submit my app", to: "/submit", icon: Plus },
      { label: "My Apps", to: "/your-apps", icon: Layers3 },
      { label: "My Purchases", to: "/library", icon: CreditCard },
      { label: "My Deals", to: "/deals", icon: Handshake },
      { label: "Saved", to: "/my-collections", icon: Bookmark },
    ],
  },
  {
    heading: "Monetize",
    items: [
      { label: "Sell my app", to: "/sell", icon: Tag },
      { label: "Advertise", to: "/advertise", icon: Megaphone },
      { label: "Buy with Rocket", to: "/buy-with-rocket", icon: Wallet },
      { label: "Rocket ID", to: "/rocket-id", icon: ShieldCheck },
    ],
  },
  {
    heading: "Create",
    items: createNavigationItems,
  },
];
const headerPromoLinks = [
  { label: "Buy", to: "/marketplace" },
  { label: "Sell", to: "/sell" },
  { label: "Advertise", to: "/advertise" },
];

type SiteHeaderProps = {
  headerLeft?: ReactNode;
  headerCenter?: ReactNode;
  headerActions?: ReactNode;
};

export default function SiteHeader({
  headerLeft,
  headerCenter,
  headerActions,
}: SiteHeaderProps = {}) {
  const [shareOpen, setShareOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [sidebarCompact, setSidebarCompact] = useState(false);
  const [avatarImageLoaded, setAvatarImageLoaded] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const { user, loading, signOut } = useAuth();
  const profileHref = useMyProfileHref(user);
  const sidebarSections = sections
    .filter(
      (section) => user || section.heading !== "Create",
    )
    .map((section) => {
      if (section.heading === "Monetize" && !user)
        return { ...section, items: section.items.filter((item) => item.label === "Advertise" || item.label === "Sell my app") };
      if (section.heading !== "Apps") return section;
      if (!user)
        return {
          ...section,
          items: section.items.filter((item) => item.label === "Submit my app"),
        };
      return section;
    });
  const navigate = useNavigate();
  const { pathname, search: locationSearch } = useLocation();
  const avatarUrl = (user?.user_metadata as { avatar_url?: string } | undefined)
    ?.avatar_url;
  const initial = (user?.email?.[0] || "U").toUpperCase();

  useEffect(() => {
    if (!user?.id) { setUnreadMessages(0); return; }
    let live = true;
    const countUnread = async () => {
      const db = supabase as any;
      const [{ data: conversations }, { data: states }] = await Promise.all([
        db.from("rocket_conversations").select("id,last_message_at,last_message_sender_id").order("last_activity_at", { ascending: false }).limit(100),
        db.from("rocket_conversation_state").select("conversation_id,last_read_at").eq("user_id", user.id),
      ]);
      if (!live || !conversations) return;
      const stateMap = new Map((states || []).map((item: any) => [item.conversation_id, item.last_read_at]));
      setUnreadMessages(conversations.filter((item: any) => {
        const read = stateMap.get(item.id) as string | null | undefined;
        return item.last_message_sender_id !== user.id && item.last_message_at && (!read || item.last_message_at > read);
      }).length);
    };
    void countUnread();
    const timer = window.setInterval(() => void countUnread(), 60_000);
    const channel = supabase.channel(`rocket-inbox-badge-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "rocket_messages" }, () => void countUnread())
      .subscribe();
    window.addEventListener("rocket:inbox-read", countUnread);
    return () => { live = false; window.clearInterval(timer); window.removeEventListener("rocket:inbox-read", countUnread); void supabase.removeChannel(channel); };
  }, [user?.id, pathname]);

  useEffect(() => {
    setSidebarCompact(
      window.localStorage.getItem("rocket:marketplace-sidebar-compact") === "1",
    );
    const syncSidebarPreference = (event: StorageEvent) => {
      if (event.key === "rocket:marketplace-sidebar-compact") {
        setSidebarCompact(event.newValue === "1");
      }
    };
    window.addEventListener("storage", syncSidebarPreference);
    return () => window.removeEventListener("storage", syncSidebarPreference);
  }, []);

  const toggleSidebar = () => {
    const next = !sidebarCompact;
    window.localStorage.setItem(
      "rocket:marketplace-sidebar-compact",
      next ? "1" : "0",
    );
    setSidebarCompact(next);
  };

  const sidebarWidth = sidebarCompact ? 68 : 240;

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const query = search.trim();
    void recordDiscoverySearch(query, "header");
    navigate(query ? `/discover?q=${encodeURIComponent(query)}` : "/discover");
  };

  const navItem = ({ label, to, icon: Icon }: NavItem) => {
    const active = isMarketplaceSidebarItemActive(
      label,
      to,
      pathname,
      locationSearch,
    );
    return (
      <Link
        key={label}
        to={to}
        title={sidebarCompact ? label : undefined}
        aria-label={sidebarCompact ? label : undefined}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-9 items-center gap-3 rounded-lg text-[13px] font-medium transition-colors ${sidebarCompact ? "justify-center px-0" : "px-3"} ${active ? "bg-neutral-200 text-neutral-900" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"}`}
      >
        <Icon
          className="h-[18px] w-[18px] shrink-0"
          fill={label === "Saved" ? "currentColor" : "none"}
          aria-hidden="true"
        />
        {!sidebarCompact && <span>{label}</span>}
      </Link>
    );
  };

  return (
    <>
      <style>{`@media(min-width:1024px){*:has(>.marketplace-sidebar){padding-left:${sidebarWidth}px}body:has(.marketplace-sidebar) .global-site-footer{margin-left:${sidebarWidth}px}}`}</style>
      <aside
        className="marketplace-sidebar app-shell-sidebar fixed inset-y-0 left-0 z-50 hidden flex-col border-r border-[#e8edf2] transition-[width] duration-200 lg:flex"
        style={{ width: sidebarWidth }}
      >
        <div
          className={`marketplace-shell-divider relative flex h-[65px] shrink-0 items-center border-b border-[#e8edf2] ${sidebarCompact ? "justify-center px-2" : "gap-2 px-4"}`}
        >
          {sidebarCompact ? (
            <Link
              to="/"
              aria-label="Rocket home"
              className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-neutral-100"
            >
              <img
                src="/rocket-sidebar-icon.png"
                alt=""
                className="sidebar-icon-light h-9 w-9 object-contain"
              />
              <img
                src={sidebarIconWhite.url}
                alt=""
                aria-hidden="true"
                className="sidebar-icon-dark h-9 w-9 object-contain"
              />
            </Link>
          ) : (
            <Logo size="md" className="min-w-0 max-w-[150px]" />
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCompact ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCompact ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-[#167ac6] ${sidebarCompact ? "absolute left-full ml-2" : "ml-auto"}`}
          >
            {sidebarCompact ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        <div
          className={`min-h-0 flex-1 overflow-y-auto pb-5 ${sidebarCompact ? "px-2" : "px-3"}`}
        >
          <nav aria-label="Marketplace" className="mt-4 space-y-4">
            {sidebarSections.map((section) => (
              <div key={section.heading}>
                {sidebarCompact ? (
                  section.heading !== "Discover" && (
                    <div
                      className="mx-2 mb-2 border-t border-neutral-200"
                      aria-hidden="true"
                    />
                  )
                ) : (
                  <p className="mb-1 px-3 text-[11px] font-semibold text-neutral-500">
                    {section.heading}
                  </p>
                )}
                <div className="space-y-0.5">{section.items.map(navItem)}</div>
              </div>
            ))}
            {user && <div>
              {sidebarCompact ? (
                <div
                  className="mx-2 mb-2 border-t border-neutral-200"
                  aria-hidden="true"
                />
              ) : (
                <p className="mb-1 px-3 text-[11px] font-semibold text-neutral-500">
                  Grow
                </p>
              )}
              <a
                href="https://trylaunch.ai"
                target="_blank"
                rel="noopener noreferrer"
                title={sidebarCompact ? "Launch" : undefined}
                aria-label={
                  sidebarCompact ? "Launch (opens in a new tab)" : undefined
                }
                className={`flex min-h-9 items-center gap-3 rounded-lg text-[13px] font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 ${sidebarCompact ? "justify-center px-0" : "px-3"}`}
              >
                <Send
                  className="h-[18px] w-[18px] shrink-0"
                  aria-hidden="true"
                />
                {!sidebarCompact && <span>Launch</span>}
              </a>
              {[
                { label: "Post", href: "https://trypost.ai", icon: Clock3 },
                { label: "Media", href: "https://trymedia.ai", icon: Star },
              ].map(({ label, href, icon: Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={sidebarCompact ? label : undefined}
                  aria-label={sidebarCompact ? `${label} (opens in a new tab)` : undefined}
                  className={`flex min-h-9 items-center gap-3 rounded-lg text-[13px] font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 ${sidebarCompact ? "justify-center px-0" : "px-3"}`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!sidebarCompact && <span>{label}</span>}
                </a>
              ))}
            </div>}
            <div>
              {sidebarCompact ? (
                <div
                  className="mx-2 mb-2 border-t border-neutral-200"
                  aria-hidden="true"
                />
              ) : (
                <p className="mb-1 px-3 text-[11px] font-semibold text-neutral-500">
                  Community
                </p>
              )}
              <a
                href="https://discord.gg/aSkXPHhTjJ"
                target="_blank"
                rel="noopener noreferrer"
                title={sidebarCompact ? "Discord" : undefined}
                aria-label={
                  sidebarCompact ? "Discord (opens in a new tab)" : undefined
                }
                className={`flex min-h-9 items-center gap-3 rounded-lg text-[13px] font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 ${sidebarCompact ? "justify-center px-0" : "px-3"}`}
              >
                <MessageCircle
                  className="h-[18px] w-[18px] shrink-0"
                  aria-hidden="true"
                />
                {!sidebarCompact && <span>Discord</span>}
              </a>
            </div>
          </nav>
        </div>
      </aside>
      <GrowthAttribution />
      <header className="marketplace-shell-divider sticky top-0 z-40 border-b border-[#e8edf2] bg-white/95 backdrop-blur-sm lg:transition-[margin-left] lg:duration-200">
        <div className={`flex h-16 items-center gap-3 px-4 sm:px-6 lg:gap-6 lg:pr-8 ${sidebarCompact ? "lg:pl-16" : "lg:pl-8"} xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)_minmax(0,1fr)]`}>
          <div className="flex h-full shrink-0 items-center lg:hidden">
            <Logo size="md" />
          </div>
          {headerLeft && (
            <div className="hidden shrink-0 items-center md:flex">
              {headerLeft}
            </div>
          )}
          {headerCenter ? (
            <div className="hidden min-w-0 flex-1 items-center justify-center md:flex xl:col-start-2">
              {headerCenter}
            </div>
          ) : (
            <form
              onSubmit={submitSearch}
              role="search"
              className="hidden h-10 min-w-0 max-w-lg flex-1 items-center rounded-xl border border-[#e8edf2] bg-[#f7f9fb] px-3 focus-within:border-[#167ac6] sm:flex xl:col-span-2 xl:row-start-1 xl:w-full xl:justify-self-start"
            >
              <span className="mr-2 text-base" aria-hidden="true">
                🔎
              </span>
              <input
                aria-label="Search apps and categories"
                placeholder="Search apps, categories..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-neutral-500"
              />
              <kbd className="hidden rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] text-neutral-400 xl:block">
                ↵
              </kbd>
            </form>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap xl:col-start-3 xl:ml-0 xl:justify-self-end">
            <nav
              aria-label="Buy, sell and advertise"
              className="hidden items-center gap-1 lg:flex"
            >
              {headerPromoLinks.map(({ label, to }) => (
                <Link
                  key={to}
                  to={to}
                  aria-current={pathname === to ? "page" : undefined}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${pathname === to ? "text-[#167ac6]" : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950"}`}
                >
                  {label}
                </Link>
              ))}
            </nav>
            {headerActions}
            <LanguageSelector />
            <ThemeToggle />
            {user && (
              <>
                <Link
                  to="/inbox"
                  title="Inbox"
                  aria-label={unreadMessages ? `Inbox, ${unreadMessages} unread conversations` : "Inbox"}
                  aria-current={pathname === "/inbox" ? "page" : undefined}
                  className="relative hidden h-9 w-9 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 md:inline-flex"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {unreadMessages > 0 && <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white" aria-hidden="true">{unreadMessages > 9 ? "9+" : unreadMessages}</span>}
                </Link>
                <div
                  data-tour="nav-notifications"
                  className="hidden md:inline-flex"
                >
                  <NotificationsBell />
                </div>
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  aria-label="Share Rocket"
                  className="hidden h-10 w-10 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 2xl:inline-flex"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            )}
            {loading ? (
              <div className="h-8 w-8 rounded-full bg-neutral-100" />
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Account menu"
                  className={`${avatarImageLoaded ? "rounded-full" : "rounded-lg"} outline-none focus-visible:ring-2 focus-visible:ring-[#167ac6]`}
                >
                  <Avatar className={`h-9 w-9 border border-neutral-200 ${avatarImageLoaded ? "rounded-full" : "rounded-lg"}`}>
                    {avatarUrl && <AvatarImage src={avatarUrl} alt="" onLoadingStatusChange={(status) => setAvatarImageLoaded(status === "loaded")} />}
                    <AvatarFallback className="rounded-lg">{initial}</AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 bg-white p-2">
                  <p className="truncate px-2 py-1.5 text-xs text-neutral-500">
                    {user.email}
                  </p>
                  <div className="px-2 py-1.5">
                    <p className="mb-1 text-xs text-neutral-500">Workspace</p>
                    <WorkspaceSwitcher />
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to={profileHref}>My Profile</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/inbox" className="flex items-center justify-between">
                      Inbox
                      {unreadMessages > 0 && <span className="rounded-full bg-sky-600 px-1.5 text-[10px] font-semibold text-white" aria-label={`${unreadMessages} unread conversations`}>{unreadMessages > 99 ? "99+" : unreadMessages}</span>}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/settings">Settings</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/settings/billing">Billing & credits</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={async () => {
                      await signOut();
                      navigate("/");
                    }}
                  >
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 sm:block"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="hidden rounded-lg bg-[#167ac6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1268aa] sm:block"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      {shareOpen && (
        <HeaderShareBoundary onClose={() => setShareOpen(false)} url={siteShareUrl()}>
          <Suspense fallback={null}>
            <ShareExportModal
              open={shareOpen}
              onOpenChange={setShareOpen}
              asset={{ id: "site", title: "The open app platform." }}
              onCreateShareLink={async () => siteShareUrl()}
            />
          </Suspense>
        </HeaderShareBoundary>
      )}
      {user ? <MobilePrimaryNav /> : <PublicMobileNav />}
    </>
  );
}
