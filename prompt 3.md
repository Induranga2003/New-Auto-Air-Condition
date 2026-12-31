# Build a Complete Admin Dashboard for New Auto Air Condition

I want to develop a professional, fully functional Admin Dashboard (CMS) for my existing business website.

**Website:** https://newautoac.lk  
**Business:** New Auto Air Condition  
**Location:** Walawwatta, Gampaha, Sri Lanka

## 1. Main Objective

Create a secure admin panel that allows me to manage all website content without editing source code or manually deploying changes.

The admin dashboard must be connected to the existing public website. Any changes made through the dashboard should automatically reflect on the live website.

## 2. Technology Stack

- Frontend: Existing HTML, CSS and JavaScript.
- Hosting: Vercel.
- Backend: Supabase.
- Database: Supabase PostgreSQL.
- Authentication: Supabase Auth.
- Image Storage: Supabase Storage.

First, inspect the existing project structure and understand the current website before making changes.

Do not rebuild or damage the existing website.

## 3. Admin Dashboard Features

### Dashboard Overview
- Total uploaded images.
- Total services.
- Current business opening status.
- Business information overview.
- Recently updated content.
- Quick management actions.

### Photo & Gallery Management
- Upload multiple images.
- Delete images.
- Replace existing images.
- Preview images before publishing.
- Add image titles and descriptions.
- Manage homepage banners.
- Manage service images.
- Manage gallery images.
- Optimize images for website performance.

### Business Information Management
Allow administrators to edit:
- Business name.
- Business description.
- Phone numbers.
- WhatsApp number.
- Business address.
- Google Maps location URL.
- Facebook URL.
- Website contact information.

### Opening Hours Management
- Edit opening time.
- Edit closing time.
- Manage individual days.
- Enable/disable specific working days.
- Sunday closing configuration.
- Poya day closing configuration.
- Special holiday closing announcements.
- Temporary business closure notices.

The public website must display the latest opening hours automatically.

### Services Management
- Add new services.
- Edit existing services.
- Delete services.
- Update service descriptions.
- Upload service images.
- Manage service prices.
- Display or hide individual services.

### Homepage Content Management
- Edit homepage heading.
- Edit descriptions.
- Change homepage banners.
- Manage promotional announcements.
- Update call-to-action buttons.

### SEO Management
- Edit page titles.
- Edit meta descriptions.
- Edit image alt text.
- Manage SEO keywords.
- Manage Open Graph images.

## 4. Admin UI/UX Design

Create a premium, modern and minimalist dashboard.

Design inspiration:
- Apple Business.
- Mercedes-Benz.
- BMW.
- Modern SaaS admin dashboards.

Brand colors:
- Dark navy.
- White.
- Metallic silver.
- Neutral grey.

Requirements:
- Clean sidebar navigation.
- Modern dashboard cards.
- Responsive layout.
- Desktop, tablet and mobile support.
- Professional typography.
- Consistent spacing.
- Minimal animations.
- Clean forms and modal dialogs.
- Loading states and success/error notifications.

Avoid:
- Excessive gradients.
- Unnecessary animations.
- Overly rounded UI elements.
- Bright orange colors.
- Cluttered layouts.

## 5. Authentication & Security

- Secure admin login.
- Supabase authentication.
- No public admin registration.
- Only authorized administrators can access the dashboard.
- Protect all admin routes.
- Implement Supabase Row Level Security (RLS).
- Validate uploaded files.
- Restrict image upload file types and sizes.
- Never expose Supabase service-role keys in frontend code.

## 6. Database Structure

Create appropriate Supabase tables for:

- business_settings
- business_hours
- services
- gallery_images
- homepage_content
- announcements
- admin_users

Include appropriate relationships, timestamps and security policies.

## 7. Important Technical Requirements

- Integrate with the existing website.
- Fetch public website content dynamically from Supabase.
- Do not hardcode editable business information.
- Changes must appear on the live website without requiring a new deployment.
- Implement proper error handling.
- Add image upload progress indicators.
- Ensure mobile responsiveness.
- Maintain existing website SEO and performance.
- Preserve all existing functionality.

## 8. Expected Deliverables

1. Fully functional admin dashboard.
2. Secure authentication.
3. Supabase database schema and SQL migrations.
4. Supabase Storage configuration.
5. Complete CRUD operations.
6. Integration with the existing public website.
7. Environment variable configuration.
8. Deployment instructions for Vercel.
9. Admin setup instructions.

## Final Instruction

Work directly with the existing project.

First inspect the current codebase, identify the necessary changes, and then implement the complete solution.

Do not just create a static dashboard UI or demo.

All buttons, forms, uploads, database operations and management features must actually work.

Prioritize security, maintainability, performance and a professional user experience.