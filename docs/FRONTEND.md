# Frontend guide

The authenticated member routes and branch-aware navigation are documented in [Member register](MEMBERS.md). Synthetic Phase 01 previews remain separate.

Phase 03 supersedes the preview-only account and routing descriptions below. See [current routes and Auth behavior](AUTHENTICATION.md). Account forms now send data to configured Supabase Auth. Demo modules use the /demo prefix. Scoped routes now require verified membership.

## Phase 01 demo reference

## Architecture and boundaries

React, strict TypeScript and Vite render a client-side SPA. src/app/main.tsx creates the router and a single TanStack Query client. Each page and Recharts load via dynamic imports. Fonts and the public/mark.svg logo are local. src/app/config.ts accepts optional public settings from .env.example. Never add secrets to VITE_ values. No queries, account creation, payment handling, storage, camera access or network services are enabled.

src/app/modules.ts is the route inventory with icon, title and description. The owner demo exposes a subset in the sidebar. Administrative and subscription previews are separate direct routes. Preview links use unscoped URLs even when opened from a scoped alias. Future authenticated navigation must preserve verified context and apply PERMISSIONS.md at both route and server boundaries before connecting any data.

src/features/public composes marketing sections and dashboard cards. src/features/dashboard owns the workspace shell, demonstration figures and chart presentations. src/features/auth owns React Hook Form and Zod preview validation. Successful submission clears fields and shows local feedback only. Use fictitious inputs. Demo dates, amounts, trends and deltas are illustrative fixtures. Keep future domain functions, transport contracts and platform-specific adapters outside presentation as defined in ARCHITECTURE.md.

## Route inventory

| Paths | Preview |
|---|---|
| / | Landing, dashboard sample, features, workflow and FAQ |
| /login, /register, /forgot-password, /reset-password, /invite | Form layouts, also available under /auth |
| /onboard | Gym setup form |
| /dashboard | Owner overview, five shortcuts, chart selector and accessible daily table |
| /members, /members/:id, /memberships, /plans | Registry, profile, renewals and plan placeholders |
| /attendance, /attendance/scan | Attendance and QR placeholders |
| /payments, /payments?filter=pending, /expenses, /receipts, /receipts/:id | Finance placeholders |
| /reminders, /notifications, /analytics, /trainers | Branch tools and reporting placeholders |
| /staff, /branches, /settings | Gym administration placeholders |
| /select, /platform, /subscriptions | Context, platform and future billing placeholders |

Branch routes accept /g/:gymId/b/:branchId before their path, including dashboard through trainers in the table. Gym administration accepts /g/:gymId. Unknown paths offer a return home. Future Pages hosting needs SPA fallback on direct requests.

## Theme

Edit src/app/theme.css first. Tailwind uses @theme inline aliases. The shadcn/ui setup uses components.json, the @ alias, cn for merged classes, a local variant-based Button and Radix primitives. Light only. Use the local variable Inter family and tabular numbers. Keep headings compact, copy readable and controls at least 44 CSS pixels tall on touch screens.

| Tokens | Usage |
|---|---|
| --background, --surface, --foreground, --muted, --line | White cards, neutral canvas, charcoal text, secondary labels and dividers |
| --primary, --primary-foreground, --deep, --accent | Emerald actions, contrasting labels, hover/focus and chart series |
| --soft, --wash, --glow, --grid | Positive state and landing backdrop |
| --amber, --cream, --red, --rose | Due soon and overdue or destructive states, always paired with words |
| --blue, --sky, --purple, --lavender, --orange | Secondary metric colors |
| --radius, --shade, --overlay | Card shape, subtle shadow and modal backdrop |

Use 8 to 12 px between related controls and 16 to 24 px around cards. At 1000 px or below navigation becomes a drawer. At 800 px metrics become two columns. At 700 px chart panels stack and table rows show per-cell labels. Intrinsic card width controls sparkline visibility. Reduced motion disables transitions and animations.

## Component directory

Import from @/ui unless indicated. Supply meaningful text or an accessible name for every icon-only trigger.

| Component | Contract |
|---|---|
| Brand, Button | Home link and action. Set variant to primary, outline, ghost or danger. Use asChild with a Link for navigation |
| Form, Input, SearchBar, Filter | Native props, labelled inputs and controlled select via label, values, value and onChange. Bind errors via aria-invalid and aria-describedby |
| Menu, Modal, Confirm | Trigger element and label-to-path items for dropdowns. Modal takes title and children, optionally drawer. Confirm takes message and onConfirm. Radix manages keyboard focus |
| Table, Pagination | Provide caption, columns and row arrays. Supply one-based page, totalPages and change callback |
| PageHeader, Profile, Status | Title and action children, member name and note, labelled tone green/amber/red/neutral |
| Toast, Loading, Empty, ErrorState | Live feedback, skeleton, contextual empty state and recovery link |
| MetricCard, Metrics, ChartPanel | Dashboard Overview exports metric tuple renderer, card grid and lazy chart container. Trends.tsx accepts preview to simplify the public chart |

## Verification

Use the README commands. Playwright runs against a temporary loopback Vite server. Standard fixture tests use port 5174. Local integrated tests use port 5173. Tests prefer installed Windows Edge and otherwise use Playwright Chromium. Install its browser once with npm exec -- playwright install chromium if needed. Screenshots are local under test-results and refreshed each run. Check keyboard focus, drawer dismissal, profile menu, validation feedback and zoom manually before a pilot. Automated axe scans are a sample, not a full accessibility certification.
