I want to add a new **Analytics** section to my existing New Auto Air Condition website admin panel.

**IMPORTANT: DO NOT MODIFY OR BREAK ANY EXISTING FUNCTIONALITY.**

### 1. Existing System Protection
- First inspect and understand the existing project structure, admin panel, routing, authentication, Supabase integration, database schema, and UI components.
- Do not redesign, replace, or rebuild the existing admin panel.
- Do not modify or delete existing pages, components, database tables, migrations, authentication, or business logic unless absolutely necessary.
- Preserve all existing functionality and UI.
- Reuse the existing design system, layout, sidebar, typography, colors, and components.
- Implement Analytics as a completely new sidebar menu option.
- Do not introduce breaking changes.

### 2. New Analytics Section

Create a professional analytics dashboard with the following modules:

**A. Overview**
- Total website visitors
- Unique visitors
- Page views
- New vs returning visitors
- Total inquiries
- Phone call clicks
- WhatsApp clicks
- Google Maps direction clicks

**B. Website Analytics**
- Daily, weekly, monthly, and yearly visitor statistics.
- Interactive visitor growth line chart.
- Most visited website pages.
- Traffic sources (Google, Facebook, Direct, etc.).
- Device breakdown (Mobile, Desktop, Tablet).

**C. Customer Analytics**
- Total phone number clicks.
- WhatsApp inquiry clicks.
- Contact form submissions.
- Google Maps direction clicks.
- Inquiry trends.
- Customer conversion statistics where measurable.

**D. SEO Performance**
- Google search clicks.
- Search impressions.
- Average CTR.
- Average search position.
- Top-performing search queries.
- Top-performing landing pages.

Use Google Search Console integration where API access and authorization are available.

**E. Business Performance (Optional Module)**
- Total completed jobs.
- Most popular services.
- Daily and monthly revenue.
- Average customer bill value.
- Monthly expense and profit overview.

Only display business performance data when actual records are available. Do not generate fake statistics.

### 3. Date Filters
Provide interactive filters:
- Today
- Yesterday
- Last 7 days
- Last 30 days
- This month
- Last month
- This year
- Custom date range

All dashboard statistics and charts should update according to the selected date range.

### 4. Technology & Integration
- Use the existing project technology and architecture.
- Use the existing Supabase project.
- Use Google Analytics 4 for website tracking.
- Use Google Search Console for SEO reporting.
- Use Supabase for storing custom business events and analytics data where appropriate.
- Use the existing chart library if available. Otherwise, use a lightweight compatible chart library.
- Implement secure server-side API access where credentials are required.
- Never expose API secrets or service-role keys in frontend code.

### 5. UI/UX Requirements
Create a clean, modern, professional business analytics interface.

Design direction:
- Minimal and elegant.
- White / dark navy / neutral grey color palette.
- Consistent with the existing New Auto Air Condition admin panel.
- Responsive for desktop, tablet, and mobile.
- Clear KPI cards.
- Interactive charts.
- Clean data tables.
- Loading, empty, and error states.
- Professional date filters.

Avoid unnecessary animations, oversized cards, excessive colors, and complicated layouts.

### 6. Database & Security
- Inspect the current Supabase schema before making changes.
- Do not alter existing tables or policies.
- If new tables are required, create separate, clearly named analytics tables.
- Add appropriate Row Level Security (RLS).
- Only authorized admin users can access analytics data.
- Do not expose private customer information unnecessarily.
- Do not collect sensitive personal information.

### 7. Implementation Safety
- Work within the existing project.
- Add new components and files wherever possible instead of editing existing ones.
- Do not overwrite existing configurations.
- Do not change existing authentication or authorization.
- Do not run destructive database commands.
- Do not automatically apply migrations to production.
- Avoid unnecessary dependency upgrades.

### 8. Final Verification
Before completing:
- Verify all existing admin panel features still work.
- Verify existing routes and authentication.
- Verify Analytics navigation and page loading.
- Verify Supabase integration.
- Verify responsive layouts.
- Check for TypeScript/build errors.
- Provide a list of all newly created and modified files.
- Explain any required environment variables and external API setup.

**FINAL REQUIREMENT:**
The Analytics dashboard must be an additional independent feature in the existing admin panel. All existing website and admin panel functionality must remain intact.

First inspect the existing project, then implement the feature carefully. Do not rebuild the existing application.