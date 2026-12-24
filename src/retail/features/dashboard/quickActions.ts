import {
  BoxesIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  type LucideIcon,
} from "lucide-react";

export interface QuickAction {
  href: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  primary?: boolean;
}

export const QUICK_ACTIONS: QuickAction[] = [
  {
    href: "/retail/orders/new",
    label: "New order",
    hint: "Book frames or lenses",
    icon: PlusIcon,
    primary: true,
  },
  {
    href: "/retail/orders",
    label: "Find an order",
    hint: "By name, phone or number",
    icon: SearchIcon,
  },
  {
    href: "/retail/expenses",
    label: "Add expense",
    hint: "Log what you spent",
    icon: ReceiptIcon,
  },
  {
    href: "/retail/inventory?low=1",
    label: "Restock",
    hint: "See what's running low",
    icon: BoxesIcon,
  },
];
