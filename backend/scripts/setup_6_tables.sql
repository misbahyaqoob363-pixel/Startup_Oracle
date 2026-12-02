-- ==============================================================================
-- StartupOracle: Safe 6-Table Database Schema for Supabase
-- Run this in your Supabase Dashboard: SQL Editor -> New Query -> Run
-- ==============================================================================

-- Enable UUID extension (enabled by default in Supabase)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. STARTUP KNOWLEDGE BASE
-- Uses exact column names from your codebase: category_code, category, name, etc.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.startup_knowledge_base (
    id TEXT PRIMARY KEY,
    name TEXT,
    category TEXT,
    category_code TEXT,
    city TEXT,
    state_code TEXT,
    founded_at TEXT,
    funding_total_usd NUMERIC,
    funding_rounds INTEGER,
    status TEXT,
    labels INTEGER,
    primary_reason TEXT,
    is_bootstrap INTEGER,
    rag_narrative TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Safely add columns if the table already existed with an earlier schema
ALTER TABLE public.startup_knowledge_base ADD COLUMN IF NOT EXISTS category_code TEXT;
ALTER TABLE public.startup_knowledge_base ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.startup_knowledge_base ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.startup_knowledge_base ADD COLUMN IF NOT EXISTS status TEXT;

-- Create indexes on actual existing columns
CREATE INDEX IF NOT EXISTS idx_skb_category_code ON public.startup_knowledge_base(category_code);
CREATE INDEX IF NOT EXISTS idx_skb_city ON public.startup_knowledge_base(city);
CREATE INDEX IF NOT EXISTS idx_skb_status ON public.startup_knowledge_base(status);

-- ------------------------------------------------------------------------------
-- 2. IDEAS AND REPORTS (Submitted Pitches & Generated Feasibility Analyses)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ideas_and_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    brand_name TEXT NOT NULL,
    raw_pitch TEXT NOT NULL,
    target_city TEXT NOT NULL,
    industry TEXT NOT NULL,
    target_customer TEXT,
    budget_range TEXT,
    
    -- Calculated Financial Metrics
    feasibility_score NUMERIC(5, 2) NOT NULL,
    breakeven_months INT NOT NULL,
    expected_year1_sales_pkr NUMERIC NOT NULL,
    launch_readiness NUMERIC(5, 2),
    tam_formatted TEXT,
    som_formatted TEXT,
    profitability_18m_gate BOOLEAN DEFAULT TRUE,
    
    -- Structured AI Analysis Content (JSONB preserves full rich data cleanly)
    plain_english_summary TEXT,
    tagline TEXT,
    usp JSONB,
    outline JSONB,
    competitors JSONB,
    risks JSONB,
    suggestions JSONB,
    
    is_public BOOLEAN DEFAULT FALSE,
    share_slug TEXT UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_score ON public.ideas_and_reports(feasibility_score);
CREATE INDEX IF NOT EXISTS idx_reports_share ON public.ideas_and_reports(share_slug);

-- ------------------------------------------------------------------------------
-- 3. INVESTORS (Angel & Syndicate Directory)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.investors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name TEXT NOT NULL,
    investor_name TEXT NOT NULL,
    firm_type TEXT NOT NULL,
    ticket_size TEXT NOT NULL,
    focus_sectors TEXT[] NOT NULL DEFAULT '{}',
    location TEXT NOT NULL,
    team TEXT[] DEFAULT '{}',
    email TEXT UNIQUE NOT NULL,
    reviews JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_investors_email ON public.investors(email);

-- ------------------------------------------------------------------------------
-- 4. INVESTOR ALERTS (Automated Notifications for Startups >= 75% Score)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.investor_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID REFERENCES public.ideas_and_reports(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    summary TEXT,
    founder_name TEXT DEFAULT 'Founder',
    industry TEXT NOT NULL,
    city TEXT NOT NULL,
    feasibility_score NUMERIC(5, 2) NOT NULL,
    probability INT NOT NULL,
    budget_required TEXT,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_prob ON public.investor_alerts(probability);

-- ------------------------------------------------------------------------------
-- 5. MEETING REQUESTS (Founder-to-Investor Connection & Pitch Outreach)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meeting_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    investor_id UUID REFERENCES public.investors(id) ON DELETE SET NULL,
    report_id UUID REFERENCES public.ideas_and_reports(id) ON DELETE SET NULL,
    founder_name TEXT NOT NULL,
    founder_email TEXT NOT NULL,
    startup_name TEXT NOT NULL,
    message TEXT NOT NULL,
    preferred_slot TEXT DEFAULT 'Flexible',
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 6. TEAM MEMBERS (Co-founder & Talent Matchmaking Profiles)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    headline TEXT DEFAULT 'Startup Generalist',
    primary_skills TEXT[] NOT NULL DEFAULT '{}',
    location TEXT DEFAULT 'Pakistan',
    experience_level TEXT DEFAULT 'Mid-Level',
    availability TEXT DEFAULT 'Part-Time',
    email TEXT,
    bio TEXT,
    compatibility_score INT DEFAULT 90,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- Row-Level Security (RLS) & Access Policies (Permissive for MVP / FYP Demo)
-- ------------------------------------------------------------------------------
ALTER TABLE public.startup_knowledge_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ideas_and_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investor_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

-- Allow read access
DROP POLICY IF EXISTS "Allow public read on startup_knowledge_base" ON public.startup_knowledge_base;
CREATE POLICY "Allow public read on startup_knowledge_base" ON public.startup_knowledge_base FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on ideas_and_reports" ON public.ideas_and_reports;
CREATE POLICY "Allow public read on ideas_and_reports" ON public.ideas_and_reports FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on investors" ON public.investors;
CREATE POLICY "Allow public read on investors" ON public.investors FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on investor_alerts" ON public.investor_alerts;
CREATE POLICY "Allow public read on investor_alerts" ON public.investor_alerts FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on meeting_requests" ON public.meeting_requests;
CREATE POLICY "Allow public read on meeting_requests" ON public.meeting_requests FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on team_members" ON public.team_members;
CREATE POLICY "Allow public read on team_members" ON public.team_members FOR SELECT USING (true);

-- Allow insert access
DROP POLICY IF EXISTS "Allow public insert on ideas_and_reports" ON public.ideas_and_reports;
CREATE POLICY "Allow public insert on ideas_and_reports" ON public.ideas_and_reports FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public insert on investors" ON public.investors;
CREATE POLICY "Allow public insert on investors" ON public.investors FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public insert on investor_alerts" ON public.investor_alerts;
CREATE POLICY "Allow public insert on investor_alerts" ON public.investor_alerts FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public insert on meeting_requests" ON public.meeting_requests;
CREATE POLICY "Allow public insert on meeting_requests" ON public.meeting_requests FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public insert on team_members" ON public.team_members;
CREATE POLICY "Allow public insert on team_members" ON public.team_members FOR INSERT WITH CHECK (true);
