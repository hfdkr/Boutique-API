// Draws the parts shared by every page: the sidebar and the top bar.
// Written once here instead of being copied into every HTML file.
import { API_URL } from "./api.js";
import { escapeHtml } from "./format.js";
import { refreshIcons } from "./ui.js";

// Folder that contains index.html. Pages live at two levels
// (index.html and pages/*.html), so links are built from this root.
const ROOT = new URL("../", import.meta.url);
const link = (path) => new URL(path, ROOT).href;

// ready: false = page planned for Phase 2, shown but not clickable yet.
const NAV_ITEMS = [
  { id: "dashboard", label: "Tableau de bord", icon: "layout-dashboard", path: "index.html", ready: true },
  { id: "clients", label: "Clients", icon: "users", path: "pages/clients.html", ready: true },
  { id: "categories", label: "Catégories", icon: "tags", path: "pages/categories.html", ready: false },
  { id: "produits", label: "Produits", icon: "package", path: "pages/produits.html", ready: false },
  { id: "commandes", label: "Commandes", icon: "shopping-cart", path: "pages/commandes.html", ready: false },
  { id: "lignes", label: "Lignes de commande", icon: "list-ordered", path: "pages/lignes-commande.html", ready: false },
  { id: "avis", label: "Avis", icon: "star", path: "pages/avis.html", ready: false },
];

function navItemHtml(item, activeId) {
  const base = "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition";
  if (!item.ready) {
    return `
      <span class="${base} cursor-not-allowed text-slate-400" title="Disponible dans la phase 2">
        <i data-lucide="${item.icon}" class="size-[18px]"></i>
        <span class="flex-1">${item.label}</span>
        <span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-400">Bientôt</span>
      </span>`;
  }
  const isActive = item.id === activeId;
  const state = isActive
    ? "bg-indigo-50 text-indigo-700"
    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900";
  return `
    <a href="${link(item.path)}" class="${base} ${state}" ${isActive ? 'aria-current="page"' : ""}>
      <i data-lucide="${item.icon}" class="size-[18px] ${isActive ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-600"}"></i>
      <span>${item.label}</span>
    </a>`;
}

// Builds the page frame inside <div id="app"> and returns the element
// where the page puts its own content.
// - active: id of the current menu item
// - title, subtitle: shown in the top bar
// - actions: optional HTML of buttons shown on the right of the title
export function renderLayout({ active, title, subtitle = "", actions = "" }) {
  document.title = `${title} · Boutique Admin`;
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="min-h-screen bg-slate-50">
      <!-- Dark background behind the menu on small screens -->
      <div data-backdrop class="fixed inset-0 z-30 hidden bg-slate-900/40 lg:hidden"></div>

      <aside data-sidebar
             class="fixed inset-y-0 left-0 z-40 flex w-64 -translate-x-full flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0">
        <div class="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <img src="${link("assets/images/logo.svg")}" alt="" class="size-8">
          <div class="leading-tight">
            <p class="text-sm font-semibold text-slate-900">Boutique</p>
            <p class="text-xs text-slate-500">Administration</p>
          </div>
        </div>
        <nav class="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Navigation principale">
          ${NAV_ITEMS.map((item) => navItemHtml(item, active)).join("")}
        </nav>
        <div class="border-t border-slate-200 p-4 text-xs text-slate-500">
          <p class="font-medium text-slate-600">API</p>
          <p class="mt-0.5 truncate">${escapeHtml(API_URL)}</p>
        </div>
      </aside>

      <div class="lg:pl-64">
        <header class="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button type="button" data-menu-toggle class="rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Ouvrir le menu">
            <i data-lucide="menu" class="size-5"></i>
          </button>
          <div class="min-w-0 flex-1">
            <h1 class="truncate text-lg font-semibold text-slate-900">${escapeHtml(title)}</h1>
            ${subtitle ? `<p class="hidden truncate text-sm text-slate-500 sm:block">${escapeHtml(subtitle)}</p>` : ""}
          </div>
          <span data-api-status class="hidden items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500 sm:inline-flex">
            <span class="size-2 rounded-full bg-slate-400"></span>Connexion…
          </span>
          ${actions}
        </header>
        <main id="page-content" class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"></main>
      </div>
    </div>`;

  setupMobileMenu(app);
  refreshIcons();
  return document.getElementById("page-content");
}

// Shows whether the last API request worked (green) or failed (red).
export function setApiStatus(isConnected) {
  const badge = document.querySelector("[data-api-status]");
  if (!badge) return;
  badge.innerHTML = isConnected
    ? '<span class="size-2 rounded-full bg-emerald-500"></span>API connectée'
    : '<span class="size-2 rounded-full bg-rose-500"></span>API injoignable';
  badge.className = badge.className.replace(/text-\w+-\d+/, isConnected ? "text-emerald-700" : "text-rose-700");
}

// Opens/closes the sidebar on phones and tablets.
function setupMobileMenu(app) {
  const sidebar = app.querySelector("[data-sidebar]");
  const backdrop = app.querySelector("[data-backdrop]");
  const toggle = (open) => {
    sidebar.classList.toggle("-translate-x-full", !open);
    backdrop.classList.toggle("hidden", !open);
  };
  app.querySelector("[data-menu-toggle]").addEventListener("click", () => toggle(true));
  backdrop.addEventListener("click", () => toggle(false));
}
