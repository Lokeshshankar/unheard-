# UNHEARD – A Voice That Listens

A free, human-to-human emotional listening website built with React, TypeScript, Vite, and Tailwind CSS. Visitors can request a private conversation or send feedback through their own email client without creating an account, logging in, or revealing a phone number on the website.

## Key Principles & Architecture

- **No accounts, no backend database, no paid APIs**: Runs completely as a static frontend application using free open-source tools.
- **Email-first conversation request flow**: Builds a pre-filled `mailto:` draft to a configurable public inbox, with one-click clipboard copy fallbacks.
- **Explicit privacy transparency**: Clearly discloses that sending an email reveals the sender's email address, and does not claim absolute anonymity (noting standard hosting provider technical logs such as IP addresses).
- **Zero public personal phone numbers**: Explains via the *"Interested in a voice call?"* flow that calls begin by email and the founder may voluntarily share call details privately after review.
- **Safety & emergency visibility**: Clearly states UNHEARD is peer listening (not therapy, medical care, or emergency support) and displays crisis helplines.

## Project Structure

```
src/
├── config/
│   └── siteConfig.ts         # Edit public contact email, UPI ID placeholder, and images
├── data/
│   └── content.ts            # Edit How It Works, Our Promise, FAQ, and Emergency resources
├── utils/
│   └── mailto.ts             # Safe mailto URI builder and clipboard helper
├── components/
│   ├── Header.tsx            # Top navigation bar + mobile menu
│   ├── Hero.tsx              # Hero section with main heading and call-to-action
│   ├── HowItWorks.tsx        # 4-step editorial overview
│   ├── RequestConversation.tsx # Anonymous-friendly mailto request form + copy fallback
│   ├── VoiceCallModal.tsx    # "Interested in a voice call?" explanation dialog
│   ├── AboutSection.tsx      # Founder & initiative story
│   ├── OurPromise.tsx        # Clear boundaries and commitments
│   ├── FaqSection.tsx        # Accessible keyboard-navigable accordion
│   ├── AppreciationSection.tsx # Optional voluntary UPI appreciation (no payment data collected)
│   ├── FeedbackSection.tsx   # Email-only feedback form (no storage claim)
│   ├── PrivacySafetySummary.tsx # Home page Privacy & Safety summary
│   ├── EmergencyBanner.tsx   # Visible immediate-danger & crisis guidance
│   ├── ImageWithFallback.tsx # Resilient image loader
│   └── Footer.tsx            # Quiet footer with public contact email copy
├── pages/
│   └── PrivacySafetyPage.tsx # Full dedicated Privacy & Safety page
├── App.tsx                   # Page routing & modal state
├── index.css                 # Tailwind CSS v4 + color/typography theme
└── main.tsx                  # React entry point
```

## Customization Guide

1. **Public Contact Email, UPI ID & Production Domain**  
   Edit `src/config/siteConfig.ts` directly, or create a `.env` file (based on `.env.example`):
   ```env
   VITE_PUBLIC_CONTACT_EMAIL="your-public-listening-email@example.com"
   VITE_PUBLIC_UPI_ID="your-upi-id@bank"
   VITE_SITE_URL="https://your-production-domain.org"
   ```
   > Never place API secrets or your personal mobile number in `.env` or frontend code.  
   > When `VITE_SITE_URL` (or `PUBLIC_SITE_URL` in `src/config/siteConfig.ts`) is configured, `npm run build` automatically generates static `<link rel="canonical">`, `og:url`, `dist/sitemap.xml`, and `Sitemap:` in `dist/robots.txt` for `/` and `/privacy-safety`.

2. **Copy & Helplines**  
   Edit `src/data/content.ts` to update FAQ answers, promise points, or regional helplines.

## Local Setup

```bash
npm install
npm run dev
```

The development server runs at `http://localhost:3000` (or the port configured by Vite).

## Production Build

```bash
npm run build
```

This generates a static `dist/` folder ready for free hosting.

## Free Deployment Options

Because UNHEARD requires no backend server or paid database, you can deploy the `dist/` build for free on:

- **Cloudflare Pages**: Connect your repository, set build command `npm run build`, output directory `dist`.
- **Netlify**: Connect repository or drag-and-drop `dist/`, build command `npm run build`, publish directory `dist`.
- **Vercel**: Import repository, framework preset `Vite`, build command `npm run build`, output directory `dist`.
- **GitHub Pages**: Build with `npm run build` (configure `base` in `vite.config.ts` if deploying to a project subpath) and publish `dist/`.
