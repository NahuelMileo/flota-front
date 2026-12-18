import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { MobileBottomNav } from "@/components/mobile-bottom-nav"
import { DriverActivityToasts } from "@/components/driver/driver-activity-toasts"
import { PushSync } from "@/components/notifications/push-settings"
import AuthGuard from "@/components/auth-guard"
import {
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar"
import { DateFilterProvider } from "@/context/date-filter-context"
import { CurrencyProvider } from "@/context/currency-context"
import { MaintenanceAlertsProvider } from "@/context/maintenance-alerts-context"
import { RealtimeProvider } from "@/context/realtime-context"
import { DueDateRemindersProvider } from "@/context/due-date-reminders-context"

export default function DashboardLayout({children} : {children:React.ReactNode}) {
  return (
    <AuthGuard>
      <CurrencyProvider>
      <DateFilterProvider>
      <RealtimeProvider>
      <MaintenanceAlertsProvider>
      <DueDateRemindersProvider>
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
      >
      <PushSync />
      <DriverActivityToasts />
      <AppSidebar />
      <SidebarInset>
        <SiteHeader />
        {/* En el celular la barra de navegación fija tapa los últimos 4rem: el padding
            deja que la última fila se pueda leer y tocar. */}
        <div className="@container/main flex-1 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
          {children}
        </div>
        <MobileBottomNav />
      </SidebarInset>
    </SidebarProvider>
      </DueDateRemindersProvider>
      </MaintenanceAlertsProvider>
      </RealtimeProvider>
      </DateFilterProvider>
      </CurrencyProvider>
    </AuthGuard>
      )
}