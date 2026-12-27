"use client";
import { demosEnabled } from "@/lib/demos";
import { Wordmark } from "./Wordmark";

import { Fragment, useState, type ReactNode } from "react";
import {
  ChevronsUpDown,
  ExternalLink,
  LogOut,
  PanelsTopLeft,
  Search,
  Store,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCommandShortcut, type NavItem } from "./navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "./ui/sidebar";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./ui/breadcrumb";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Button } from "./ui/button";
import { Separator } from "./ui/separator";

type StoreInfo = { id: string; name: string; domain: string };
type ShellProps<Key extends string> = {
  menu: NavItem<Key>[];
  pages: NavItem<Key>[];
  current: Key;
  section: string;
  page?: string;
  settings: boolean;
  active?: StoreInfo;
  shops: StoreInfo[];
  storeLink: (id: string) => string;
  onSwitch: () => void;
  navigate: (id: Key) => void;
  email: string;
  name: string;
  logout: () => void;
  busy: boolean;
  children: ReactNode;
};

export function WorkspaceShell<Key extends string>(props: ShellProps<Key>) {
  return (
    <SidebarProvider
      className="bg-background text-foreground"
      style={
        {
          "--sidebar-width": "var(--rail-width)",
          "--sidebar-width-icon": "var(--rail-collapsed)",
        } as React.CSSProperties
      }
    >
      <Frame {...props} />
    </SidebarProvider>
  );
}

function Frame<Key extends string>({
  menu,
  pages,
  current,
  section,
  page,
  settings,
  active,
  shops,
  storeLink,
  onSwitch,
  navigate,
  email,
  name,
  logout,
  busy,
  children,
}: ShellProps<Key>) {
  const { state, isMobile, openMobile, setOpenMobile } = useSidebar();
  const compact = state === "collapsed" && !isMobile;
  const [search, setSearch] = useState(false);
  useCommandShortcut(() => setSearch(true));
  function go(key: Key) {
    setSearch(false);
    setOpenMobile(false);
    navigate(key);
  }
  return (
    <>
      <Sidebar collapsible="icon" data-ui="">
        <SidebarHeader className="gap-3 px-3 pt-0 pb-2" data-ui="">
          <div
            className={cn(
              "flex h-header items-center",
              compact ? "justify-center" : "px-2",
            )}
          >
            <Wordmark compact={compact} />
          </div>
          <SidebarMenuButton
            aria-label="切换店铺"
            tooltip={active?.name || "添加店铺"}
            title={active?.domain}
            className="h-11 gap-2.5 border bg-background px-2.5"
            onClick={() => {
              setOpenMobile(false);
              onSwitch();
            }}
          >
            <Store className="size-4 text-muted-foreground" />
            {!compact && (
              <>
                <span className="shopname flex-1 truncate text-[13px] font-medium">
                  {active?.name ?? "添加第一家店铺"}
                </span>
                <ChevronsUpDown className="size-4 text-muted-foreground" />
              </>
            )}
          </SidebarMenuButton>
        </SidebarHeader>
        <SidebarContent data-ui="" className="px-3 pt-1">
          <nav aria-label="工作区">
            <SidebarMenu className="gap-1">
              {menu.map(([key, label, Icon, group], index) => (
                <Fragment key={key}>
                  {index > 0 && group !== menu[index - 1][3] && (
                    <SidebarMenuItem aria-hidden="true" className="mt-4 mb-1">
                      {compact ? (
                        <Separator />
                      ) : (
                        <span className="px-2 text-xs text-muted-foreground">
                          {group}
                        </span>
                      )}
                    </SidebarMenuItem>
                  )}
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      tooltip={label}
                      disabled={!active && key !== "stores"}
                      aria-label={label}
                      isActive={current === key}
                      aria-current={current === key ? "page" : undefined}
                      onClick={() => go(key)}
                      className="h-9 gap-2.5 text-[13px]"
                    >
                      <Icon
                        className={cn(
                          "size-4",
                          current !== key && "text-muted-foreground",
                        )}
                        aria-hidden
                      />
                      {!compact && label}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </Fragment>
              ))}
            </SidebarMenu>
          </nav>
        </SidebarContent>
        {demosEnabled && (
          <SidebarFooter data-ui="" className="border-t p-3">
            <SidebarMenuButton asChild tooltip="演示工作台">
              <a
                href="/demo"
                aria-label="演示工作台"
                className="text-[13px] text-muted-foreground"
              >
                <PanelsTopLeft className="size-4" />
                {!compact && (
                  <>
                    演示工作台
                    <ExternalLink className="ml-auto size-4" />
                  </>
                )}
              </a>
            </SidebarMenuButton>
          </SidebarFooter>
        )}
      </Sidebar>
      <div className="min-w-0 flex-1 bg-background">
        <header
          data-ui=""
          className="sticky top-0 z-20 flex h-header items-center gap-3 border-b bg-background px-5"
        >
          <SidebarTrigger
            aria-label={
              isMobile ? "打开菜单" : compact ? "展开侧栏" : "折叠侧栏"
            }
            aria-expanded={isMobile ? openMobile : !compact}
          />
          <Separator
            orientation="vertical"
            className="data-vertical:h-4 data-vertical:self-center"
          />
          <Breadcrumb aria-label="当前位置" className="min-w-0 overflow-hidden">
            <BreadcrumbList className="flex-nowrap whitespace-nowrap text-[13px]">
              {page ? (
                <>
                  <BreadcrumbItem>
                    {settings ? (
                      <BreadcrumbLink href="#stores" aria-label="返回店铺列表">
                        {section}
                      </BreadcrumbLink>
                    ) : (
                      section
                    )}
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{page}</BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage>{section}</BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
          <Button
            variant="outline"
            aria-label="快速搜索"
            onClick={() => setSearch(true)}
            className="ml-auto w-52 shrink justify-start overflow-hidden text-[13px] text-muted-foreground"
          >
            <Search className="size-4" />
            搜索页面或店铺<kbd className="ml-auto text-xs">⌘ K</kbd>
          </Button>
          <Separator
            orientation="vertical"
            className="data-vertical:h-4 data-vertical:self-center"
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="账号菜单"
                className="rounded-full bg-muted text-[13px] text-foreground"
              >
                {(name || email).slice(0, 1).toUpperCase()}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-72">
              <DropdownMenuLabel className="break-all">
                {email}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={busy} onSelect={logout}>
                <LogOut className="size-4" />
                退出
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        {children}
      </div>
      <CommandDialog
        title="快速搜索"
        description="搜索工作台页面或店铺，按回车打开。"
        open={search}
        onOpenChange={setSearch}
      >
        <Command>
          <CommandInput
            aria-label="搜索页面或店铺"
            placeholder="输入页面、店铺名称或域名…"
          />
          <CommandList className="[&_[data-slot=command-item]>svg:last-child]:hidden">
            <CommandEmpty>没有匹配的页面或店铺</CommandEmpty>
            <CommandGroup heading="页面">
              {pages
                .filter(([key]) => active || key === "stores")
                .map(([key, label, Icon, group]) => (
                  <CommandItem
                    key={key}
                    value={key + " " + group + " " + label}
                    onSelect={() => go(key)}
                  >
                    <Icon className="size-4 text-muted-foreground" />
                    {label}
                    {group !== label && (
                      <span className="ml-auto text-xs text-muted-foreground">
                        {group}
                      </span>
                    )}
                  </CommandItem>
                ))}
            </CommandGroup>
            {!!shops.length && (
              <CommandGroup heading="切换店铺">
                {shops.map((shop) => (
                  <CommandItem
                    key={shop.id}
                    value={shop.name + " " + shop.domain}
                    onSelect={() => location.assign(storeLink(shop.id))}
                  >
                    <Store className="size-4" />
                    <span className="truncate">{shop.name}</span>
                    <span className="ml-auto truncate font-mono text-xs text-muted-foreground">
                      {shop.domain}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
