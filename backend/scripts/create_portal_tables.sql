-- backend/scripts/create_portal_tables.sql
-- Run this in the Supabase SQL Editor if profiles, investors, or teams tables are missing.

-- 1. Profiles Table
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    role TEXT CHECK (role IN ('investor', 'team', 'entrepreneur')),
    company_name TEXT,
    headline TEXT,
    location TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Investors Table
CREATE TABLE IF NOT EXISTS public.investors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name TEXT NOT NULL,
    investor_name TEXT NOT NULL,
    firm_type TEXT,
    ticket_size TEXT,
    focus_sectors TEXT[],
    location TEXT,
    team TEXT[],
    email TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Teams Table
CREATE TABLE IF NOT EXISTS public.teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    skills TEXT[],
    location TEXT,
    email TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Team Members / Talent Profiles Table
CREATE TABLE IF NOT EXISTS public.team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    headline TEXT,
    skills TEXT[],
    experience_level TEXT,
    availability TEXT,
    email TEXT,
    bio TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Meeting / Connection Requests Table
CREATE TABLE IF NOT EXISTS public.meeting_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    investor_id TEXT,
    startup_id TEXT,
    sender_name TEXT,
    sender_email TEXT,
    message TEXT,
    preferred_slot TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS and public read/insert policies for demo/mvp
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read on profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Allow public insert on profiles" ON public.profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update on profiles" ON public.profiles FOR UPDATE USING (true);

CREATE POLICY "Allow public read on investors" ON public.investors FOR SELECT USING (true);
CREATE POLICY "Allow public insert on investors" ON public.investors FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow public read on teams" ON public.teams FOR SELECT USING (true);
CREATE POLICY "Allow public insert on teams" ON public.teams FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow public read on team_members" ON public.team_members FOR SELECT USING (true);
CREATE POLICY "Allow public insert on team_members" ON public.team_members FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow public read on meeting_requests" ON public.meeting_requests FOR SELECT USING (true);
CREATE POLICY "Allow public insert on meeting_requests" ON public.meeting_requests FOR INSERT WITH CHECK (true);
