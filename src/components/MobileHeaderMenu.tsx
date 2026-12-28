import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "@/lib/router-compat";
import {
  CreditCard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  User,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useMyProfileHref } from "@/hooks/useMyProfileHref";
import {
  isMarketplaceSidebarItemActive,
  type NavItem,
} from "@/lib/marketplaceNavigation";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const promoLinks = [
  { label: "Submit", to: "/submit" },
  { label: "Buy", to: "/marketplace" },
  { label: "Sell", to: "/sell" },
  { label: "Advertise", to: "/advertise" },
];

type MobileHeaderMenuProps = {
  unreadMessages?: number;
  sections: { heading: string; items: NavItem[] }[];
  growLinks: { label: string; href: string; icon: LucideIcon }[];
  communityLink: { label: string; href: string };
};

type AccountLink = {
  label: string;
  to: string;
  icon: LucideIcon;
  badge?: number;
};

const menuLinkClass = (active: boolean) =>
  `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
    active
      ? "bg-neutral-100 text-[#167ac6]"
      : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950"
  }`;

const menuHeadingClass =
  "px-3 pt-5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500";

export default function MobileHeaderMenu({
  unreadMessages = 0,
  sections,
  growLinks,
  communityLink,
}: MobileHeaderMenuProps) {
  const [open, setOpen] = useState(false);
  const { user, loading, signOut } = useAuth();
  const profileHref = useMyProfileHref(user);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const accountLinks: AccountLink[] = user
    ? [
        { label: "My Profile", to: profileHref, icon: User },
        {
          label: "Inbox",
          to: "/inbox",
          icon: MessageCircle,
          badge: unreadMessages,
        },
        { label: "Settings", to: "/settings", icon: Settings },
        {
          label: "Billing & credits",
          to: "/settings/billing",
          icon: CreditCard,
        },
      ]
    : [];

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    navigate("/");
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Open menu"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="right"
        hideClose
        className="w-[86%] max-w-sm overflow-y-auto border-[#e8edf2] bg-white p-0"
      >
        <SheetHeader className="border-b border-[#e8edf2] px-5 py-4 text-left">
          <SheetTitle className="text-base text-neutral-950">Menu</SheetTitle>
          <SheetDescription className="sr-only">
            The marketplace navigation, plus your account links.
          </SheetDescription>
        </SheetHeader>

        <div className="px-3 pb-6">
          <p className={menuHeadingClass}>Submit, buy, sell and advertise</p>
          <nav
            aria-label="Mobile submit buy sell advertise"
            className="space-y-0.5"
          >
            {promoLinks.map(({ label, to }) => (
              <Link
                key={to}
                to={to}
                aria-current={pathname === to ? "page" : undefined}
                className={menuLinkClass(pathname === to)}
              >
                {label}
              </Link>
            ))}
          </nav>

          {sections.map((section) => (
            <div key={section.heading}>
              <p className={menuHeadingClass}>{section.heading}</p>
              <nav
                aria-label={`Mobile ${section.heading}`}
                className="space-y-0.5"
              >
                {section.items.map(({ label, to, icon: Icon }) => {
                  const active = isMarketplaceSidebarItemActive(
                    label,
                    to,
                    pathname,
                    search,
                  );
                  return (
                    <Link
                      key={label}
                      to={to}
                      aria-current={active ? "page" : undefined}
                      className={menuLinkClass(active)}
                    >
                      <Icon
                        className="h-[18px] w-[18px] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}

          {user && (
            <div>
              <p className={menuHeadingClass}>Grow</p>
              <nav aria-label="Mobile grow" className="space-y-0.5">
                {growLinks.map(({ label, href, icon: Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={menuLinkClass(false)}
                  >
                    <Icon
                      className="h-[18px] w-[18px] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </a>
                ))}
              </nav>
            </div>
          )}

          <div>
            <p className={menuHeadingClass}>Community</p>
            <nav aria-label="Mobile community" className="space-y-0.5">
              <a
                href={communityLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className={menuLinkClass(false)}
              >
                <MessageCircle
                  className="h-[18px] w-[18px] shrink-0"
                  aria-hidden="true"
                />
                <span>{communityLink.label}</span>
              </a>
            </nav>
          </div>

          {user ? (
            <div>
              <p className={menuHeadingClass}>Account</p>
              <nav aria-label="Mobile account" className="space-y-0.5">
                {accountLinks.map(({ label, to, icon: Icon, badge }) => (
                  <Link
                    key={label}
                    to={to}
                    aria-current={pathname === to ? "page" : undefined}
                    className={menuLinkClass(pathname === to)}
                  >
                    <Icon
                      className="h-[18px] w-[18px] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="flex-1">{label}</span>
                    {badge ? (
                      <span className="rounded-full bg-sky-600 px-1.5 text-[10px] font-semibold text-white">
                        {badge > 99 ? "99+" : badge}
                      </span>
                    ) : null}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
                >
                  <LogOut
                    className="h-[18px] w-[18px] shrink-0"
                    aria-hidden="true"
                  />
                  Sign out
                </button>
              </nav>
            </div>
          ) : loading ? (
            <div className="mt-5 h-11 animate-pulse rounded-lg bg-neutral-100" />
          ) : (
            <div className="mt-5 grid gap-2 px-1">
              <Link
                to="/login"
                className="flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-medium text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="flex min-h-11 items-center justify-center rounded-lg bg-[#167ac6] px-3 text-sm font-semibold text-white hover:bg-[#1268aa]"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
