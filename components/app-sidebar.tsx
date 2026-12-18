"use client";
import * as React from "react";
import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import {
  LayoutDashboardIcon,
  TruckIcon,
  DollarSign,
  BanknoteArrowDown,
  HandCoins,
  MapPin,
  ReceiptIcon,
  Settings2Icon,
  Wrench,
  Users,
  CalendarClock,
  IdCardIcon,
  RouteIcon,
} from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { usePendingReceipts } from "@/lib/pending-receipts";
import { usePendingTrips } from "@/lib/pending-trips";
import { useMyAccess } from "@/lib/my-access";
export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pendingReceipts = usePendingReceipts();
  const pendingTrips = usePendingTrips();
  const drives = useMyAccess()?.drives ?? false;
  const [userInfo, setUserInfo] = useState({
    username: "",
    email: "",
    tenantName: "",
  });

  useLayoutEffect(() => {
    const username = localStorage.getItem("username") || "";
    const email = localStorage.getItem("email") || "";
    const tenantName = localStorage.getItem("tenantName") || "";

    if (username || email || tenantName) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUserInfo({ username, email, tenantName });
    }
  }, []);
  const data = {
    user: {
      name: userInfo.username,
      email: userInfo.email,
    },
    // Diez ítems planos obligan a leer la lista entera para encontrar uno. Agrupados por
    // lo que hace el usuario —mover camiones, seguir la plata, mantener los datos— se
    // busca por sección y no por nombre.
    navGroups: [
      {
        label: "Operación",
        items: [
          { title: "Dashboard", url: "/dashboard", icon: <LayoutDashboardIcon /> },
          { title: "Viajes", url: "/trips", icon: <MapPin />, badge: pendingTrips?.length },
          { title: "Camiones", url: "/camiones", icon: <TruckIcon /> },
          { title: "Mantenimientos", url: "/mantenimientos", icon: <Wrench /> },
          { title: "Vencimientos", url: "/vencimientos", icon: <CalendarClock /> },
          { title: "Choferes", url: "/choferes", icon: <IdCardIcon /> },
          // Solo para quien usa el panel y además maneja.
          ...(drives ? [{ title: "Mi portal de chofer", url: "/portal", icon: <RouteIcon /> }] : []),
        ],
      },
      {
        label: "Dinero",
        items: [
          { title: "Cuentas a Recibir", url: "/cuentas-a-recibir", icon: <HandCoins /> },
          { title: "Ingresos", url: "/ingresos", icon: <DollarSign /> },
          { title: "Egresos", url: "/egresos", icon: <BanknoteArrowDown />, badge: pendingReceipts?.length },
          { title: "Costos fijos", url: "/costos", icon: <ReceiptIcon /> },
        ],
      },
      {
        label: "Administración",
        items: [
          { title: "Clientes", url: "/clientes", icon: <Users /> },
          { title: "Configuración", url: "/configuracion", icon: <Settings2Icon /> },
        ],
      },
    ],
  };
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        {/* Solo el nombre de la empresa: no es un botón, así que sin ícono ni hover. */}
        <span className="truncate p-1.5 text-base font-semibold">{userInfo.tenantName}</span>
      </SidebarHeader>
      <SidebarContent>
        <NavMain groups={data.navGroups} />
        {/* <NavDocuments items={data.documents} /> */}
        {/* <NavSecondary items={data.navSecondary} className="mt-auto" /> */}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={data.user} />
      </SidebarFooter>
    </Sidebar>
  );
}
