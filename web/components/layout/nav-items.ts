import { ChartColumn, ChefHat, Heart, House, Pill, ScanLine, ShoppingBasket, User, Bell, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; match: (p: string) => boolean };

const starts = (...prefixes: string[]) => (p: string) => prefixes.some((x) => p === x || p.startsWith(`${x}/`));

export const SIDEBAR: NavItem[] = [
  { href: "/home", label: "Home", icon: House, match: starts("/home") },
  { href: "/scan", label: "Scan food", icon: ScanLine, match: starts("/scan", "/result", "/medicine-check") },
  { href: "/my-food", label: "My Food", icon: ShoppingBasket, match: starts("/my-food") },
  { href: "/recipes", label: "Recipes", icon: ChefHat, match: starts("/recipes") },
  { href: "/nutrition", label: "Nutrition", icon: Heart, match: starts("/nutrition") },
  { href: "/medicines", label: "My medicines", icon: Pill, match: starts("/medicines") },
  { href: "/reminders", label: "Reminders", icon: Bell, match: starts("/reminders") },
  { href: "/reports", label: "Reports", icon: ChartColumn, match: starts("/reports") },
  { href: "/profile", label: "Profile", icon: User, match: starts("/profile") },
];

// Mobile bottom nav (as in the Figma frames: extra screens light up the tab they are reached from)
export const BOTTOM: NavItem[] = [
  { href: "/home", label: "Home", icon: House, match: starts("/home", "/medicines", "/reminders", "/nutrition") },
  { href: "/my-food", label: "My Food", icon: ShoppingBasket, match: starts("/my-food") },
  { href: "/scan", label: "Scan", icon: ScanLine, match: starts("/scan", "/result", "/medicine-check") },
  { href: "/recipes", label: "Recipes", icon: ChefHat, match: starts("/recipes") },
  { href: "/profile", label: "Profile", icon: User, match: starts("/profile", "/reports") },
];
