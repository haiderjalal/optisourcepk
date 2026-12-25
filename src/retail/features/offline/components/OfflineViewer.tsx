"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { OfflineCustomerDetail } from "@/retail/features/offline/components/OfflineCustomerDetail";
import { OfflineCustomers } from "@/retail/features/offline/components/OfflineCustomers";
import { OfflineDashboard } from "@/retail/features/offline/components/OfflineDashboard";
import { OfflineExpenses } from "@/retail/features/offline/components/OfflineExpenses";
import { OfflineFrame } from "@/retail/features/offline/components/OfflineFrame";
import { OfflineNewOrder } from "@/retail/features/offline/components/OfflineNewOrder";
import { OfflineNotice } from "@/retail/features/offline/components/OfflineNotice";
import { OfflineOutbox } from "@/retail/features/offline/components/OfflineOutbox";
import { OfflineOrderDetail } from "@/retail/features/offline/components/OfflineOrderDetail";
import { OfflineOrders } from "@/retail/features/offline/components/OfflineOrders";
import { OfflineReports } from "@/retail/features/offline/components/OfflineReports";
import { OfflineSettings } from "@/retail/features/offline/components/OfflineSettings";
import { OfflineStock } from "@/retail/features/offline/components/OfflineStock";
import { resolveOfflineRoute } from "@/retail/features/offline/offlineRoutes";
import { loadShopData } from "@/retail/features/offline/syncSnapshot";
import { todayIn } from "@/retail/lib/format";

import type { OfflineRoute } from "@/retail/features/offline/offlineRoutes";
import type { OfflineShop } from "@/retail/features/offline/types";

type LoadState = Awaited<ReturnType<typeof loadShopData>> | { kind: "loading" };

/**
 * Read-only shop viewer. It works offline from the encrypted copy on this
 * device, and refreshes from the server first whenever it can reach it.
 */
export function OfflineViewer() {
  const pathname = usePathname();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    void loadShopData().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  if (state.kind === "loading")
    return <OfflineNotice title="Loading shop data" />;
  if (state.kind === "signed-out")
    return (
      <OfflineNotice
        title="Sign in to view shop data"
        message="Shop data is only kept on this device while you are signed in."
        action={{ href: "/shop/login", label: "Sign in" }}
      />
    );
  if (state.kind === "empty")
    return (
      <OfflineNotice
        title="No offline copy yet"
        message="Open the retail app while online once. It saves the shop's data to this device for offline use."
        action={{ href: "/retail", label: "Open the app" }}
      />
    );
  if (state.kind === "error")
    return (
      <OfflineNotice
        title="Offline copy unavailable"
        message="The saved copy could not be opened. Connect to the internet and try again."
      />
    );

  const shop: OfflineShop = {
    snapshot: state.snapshot,
    today: todayIn(state.snapshot.settings.timezone),
  };
  return (
    <OfflineFrame shop={shop} live={state.live}>
      <OfflineOutbox />
      {renderRoute(resolveOfflineRoute(pathname ?? ""), shop)}
    </OfflineFrame>
  );
}

function renderRoute(route: OfflineRoute, shop: OfflineShop) {
  switch (route.name) {
    case "dashboard":
      return <OfflineDashboard shop={shop} />;
    case "orders":
      return <OfflineOrders shop={shop} />;
    case "order":
      return <OfflineOrderDetail shop={shop} orderId={route.id} />;
    case "new-order":
      return <OfflineNewOrder shop={shop} />;
    case "stock":
      return <OfflineStock shop={shop} />;
    case "customers":
      return <OfflineCustomers shop={shop} />;
    case "customer":
      return <OfflineCustomerDetail shop={shop} customerId={route.id} />;
    case "expenses":
      return <OfflineExpenses shop={shop} />;
    case "reports":
      return <OfflineReports shop={shop} />;
    case "settings":
      return <OfflineSettings shop={shop} />;
    case "unknown":
      return (
        <OfflineNotice
          title="Not available offline"
          message="This page needs a connection. Open the app once you are back online."
        />
      );
  }
}
