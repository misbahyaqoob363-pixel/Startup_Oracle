# generate_proposal_docx.py
import os
import docx
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

def set_cell_background(cell, hex_color):
    shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading_elm)

def add_heading_styled(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.bold = True
    run.font.size = Pt(14)
    run.font.color.rgb = RGBColor(0, 0, 0)
    return p

def add_subheading_styled(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.bold = True
    run.font.size = Pt(12)
    run.font.color.rgb = RGBColor(0, 0, 0)
    return p

def add_body_p(doc, text, bold_prefix="", italic=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        r_pre = p.add_run(bold_prefix)
        r_pre.font.name = 'Times New Roman'
        r_pre.font.size = Pt(12)
        r_pre.bold = True
        r_pre.font.color.rgb = RGBColor(0, 0, 0)
    run = p.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.size = Pt(12)
    run.italic = italic
    run.font.color.rgb = RGBColor(0, 0, 0)
    return p

def add_bullet_item(doc, title, desc=""):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.15
    r_title = p.add_run(title)
    r_title.font.name = 'Times New Roman'
    r_title.font.size = Pt(12)
    r_title.bold = True
    r_title.font.color.rgb = RGBColor(0, 0, 0)
    
    if desc:
        r_desc = p.add_run(f": {desc}")
        r_desc.font.name = 'Times New Roman'
        r_desc.font.size = Pt(12)
        r_desc.font.color.rgb = RGBColor(0, 0, 0)
    return p

def build_proposal_document():
    doc = Document()
    
    # Page setup (Standard A4 with 1 inch margins)
    for section in doc.sections:
        section.top_margin = Inches(1.0)
        section.bottom_margin = Inches(1.0)
        section.left_margin = Inches(1.0)
        section.right_margin = Inches(1.0)
        section.page_width = Inches(8.27)
        section.page_height = Inches(11.69)
        
    # ==========================================
    # COVER PAGE
    # ==========================================
    title_p = doc.add_paragraph()
    title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_p.paragraph_format.space_before = Pt(30)
    title_p.paragraph_format.space_after = Pt(12)
    
    run_main_title = title_p.add_run("StartupOracle: AI-Based Startup Idea Validation and Investor-Team Portal")
    run_main_title.font.name = 'Times New Roman'
    run_main_title.font.size = Pt(16)
    run_main_title.bold = True
    run_main_title.font.color.rgb = RGBColor(0, 0, 0)

    # Student Table placeholder matching exact template
    tbl_students = doc.add_table(rows=2, cols=2)
    tbl_students.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_students.autofit = False

    col_widths = [Inches(3.1), Inches(3.1)]
    for row in tbl_students.rows:
        for idx, width in enumerate(col_widths):
            row.cells[idx].width = width

    hdr_cells = tbl_students.rows[0].cells
    hdr_cells[0].text = "Student 01  Reg.no"
    hdr_cells[1].text = "Student 02  Reg.no"
    for c in hdr_cells:
        set_cell_background(c, "E2E8F0")
        for p in c.paragraphs:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for r in p.runs:
                r.font.name = 'Times New Roman'
                r.bold = True
                r.font.size = Pt(12)
                r.font.color.rgb = RGBColor(0, 0, 0)

    val_cells = tbl_students.rows[1].cells
    val_cells[0].text = "........................................"
    val_cells[1].text = "........................................"
    for c in val_cells:
        for p in c.paragraphs:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for r in p.runs:
                r.font.name = 'Times New Roman'
                r.font.size = Pt(12)
                r.font.color.rgb = RGBColor(0, 0, 0)

    p_spacer = doc.add_paragraph()
    p_spacer.paragraph_format.space_before = Pt(35)
    p_spacer.paragraph_format.space_after = Pt(25)
    p_spacer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_emb = p_spacer.add_run("[ UNIVERSITY LOGO ]\nDepartment of Computer Science & Information Technology")
    r_emb.font.name = 'Times New Roman'
    r_emb.font.size = Pt(12)
    r_emb.bold = True
    r_emb.font.color.rgb = RGBColor(0, 0, 0)

    p_super = doc.add_paragraph()
    p_super.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_super.paragraph_format.space_after = Pt(25)
    r_s1 = p_super.add_run("Supervised by\n")
    r_s1.font.name = 'Times New Roman'
    r_s1.font.size = Pt(12)
    r_s1.bold = True
    r_s1.font.color.rgb = RGBColor(0, 0, 0)
    r_s2 = p_super.add_run("....................................................")
    r_s2.font.name = 'Times New Roman'
    r_s2.font.size = Pt(12)
    r_s2.font.color.rgb = RGBColor(0, 0, 0)

    p_degree = doc.add_paragraph()
    p_degree.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_degree.paragraph_format.space_before = Pt(15)
    r_deg = p_degree.add_run("A Final Year Project Proposal Report is Submitted in\nPartial Fulfilment of the Requirements for the Degree of\nBachelor of Science in [Computer Science | Software Engineering]\n\nDepartment of Computer Science & Information Technology\nUniversity of Poonch Rawalakot\n2026")
    r_deg.font.name = 'Times New Roman'
    r_deg.font.size = Pt(12)
    r_deg.bold = True
    r_deg.font.color.rgb = RGBColor(0, 0, 0)

    doc.add_page_break()

    # ==========================================
    # TABLE OF CONTENTS
    # ==========================================
    p_toc_title = doc.add_paragraph()
    p_toc_title.paragraph_format.space_before = Pt(12)
    p_toc_title.paragraph_format.space_after = Pt(10)
    r_toc = p_toc_title.add_run("Contents")
    r_toc.font.name = 'Times New Roman'
    r_toc.font.size = Pt(14)
    r_toc.bold = True
    r_toc.font.color.rgb = RGBColor(0, 0, 0)

    toc_items = [
        ("1. Introduction", "3"),
        ("2. Objectives", "3"),
        ("3. Problem Description", "4"),
        ("4. Proposed Solution (Solution Scenario)", "4"),
        ("5. Methodology", "5"),
        ("6. Dataset Details", "6"),
        ("7. Project Scope", "7"),
        ("8. Brief Feasibility Study", "7"),
        ("9. Solution Application Areas", "8"),
        ("10. Functional Requirements", "8"),
        ("11. Non-Functional Requirements", "11"),
        ("12. Tools / Technology", "12"),
        ("13. Expertise of the Team", "13"),
        ("14. Milestones", "13"),
        ("References", "14"),
        ("Signatures", "15"),
    ]

    tbl_toc = doc.add_table(rows=len(toc_items), cols=2)
    tbl_toc.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_toc.autofit = False
    for i, (title, pg) in enumerate(toc_items):
        row = tbl_toc.rows[i]
        c0, c1 = row.cells[0], row.cells[1]
        c0.width = Inches(5.5)
        c1.width = Inches(0.8)
        c0.text = title
        c1.text = pg
        for r in c0.paragraphs[0].runs:
            r.font.name = 'Times New Roman'
            r.font.size = Pt(12)
            r.font.color.rgb = RGBColor(0, 0, 0)
        c1.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.RIGHT
        for r in c1.paragraphs[0].runs:
            r.font.name = 'Times New Roman'
            r.font.size = Pt(12)
            r.font.color.rgb = RGBColor(0, 0, 0)

    doc.add_page_break()

    # ==========================================
    # SECTION 1: INTRODUCTION
    # ==========================================
    add_heading_styled(doc, "1. Introduction", level=1)
    add_body_p(doc, 
        "Starting a new business or startup is an exciting dream for many university students and young entrepreneurs. However, worldwide statistics show that over 90% of early-stage startups fail within the first two to three years. The primary reasons for failure are building products that nobody wants to buy, burning through initial cash reserves too quickly, and failing to assemble the right team or secure angel investments.")

    add_body_p(doc,
        "In developing countries like Pakistan, the situation is even more challenging. New founders have almost no access to reliable local market data, consumer purchasing power benchmarks, or formal startup directories. When testing an idea, founders mostly ask their friends and family, who usually offer polite but biased encouragement. On the other side, local investors and skilled professionals struggle to discover trustworthy, pre-evaluated startup ideas.")

    add_body_p(doc,
        "To solve these problems, we are developing StartupOracle. It is a web-based platform powered by Artificial Intelligence (AI) and Machine Learning (ML) that objectively evaluates startup ideas. A founder types their startup pitch into the platform and specifies their operating city and budget. StartupOracle automatically analyzes the idea, predicts a feasibility score (0% to 100%), calculates expected breakeven time in months, estimates first-year sales in Pakistani Rupees (PKR), highlights market risks, and generates a tailored project logo. In addition, the platform includes dedicated portals for investors to discover high-viability startups and for team specialists to join promising ventures.")

    # ==========================================
    # SECTION 2: OBJECTIVES
    # ==========================================
    add_heading_styled(doc, "2. Objectives", level=1)
    add_body_p(doc, "The main objectives of StartupOracle are:")

    add_bullet_item(doc, "Simple Natural Language Idea Submission", 
        "To allow founders to enter their business ideas in everyday conversational language without needing prior business or financial training.")

    add_bullet_item(doc, "AI-Based Feasibility and Success Prediction", 
        "To evaluate the business concept using trained Machine Learning models and deterministic heuristics, generating a clear Feasibility Score (0-100%) and a Launch Readiness rating.")

    add_bullet_item(doc, "Realistic Local Financial Estimations", 
        "To calculate realistic financial estimates tailored to Pakistani cities, including expected 1st-year sales in PKR, total addressable market size, and breakeven time in months.")

    add_bullet_item(doc, "Interactive Cash Runway Simulation", 
        "To provide a visual simulation tool where founders can adjust monthly expenses, sales revenue, and cash reserves using simple sliders to see their survival runway over 12 to 36 months.")

    add_bullet_item(doc, "Automated Deal Broadcasting for Investors", 
        "To provide an Investor Portal where high-viability startups (scoring 75% or higher) are automatically published as deal alerts for angel syndicates.")

    add_bullet_item(doc, "Skill-Based Co-Founder Matching", 
        "To provide a Talent Directory where developers, designers, and marketers can register their skills and receive automated compatibility badges (up to 95% match) with matching startup projects.")

    add_bullet_item(doc, "Secure Multi-Role Account Management", 
        "To implement secure authentication and database persistence so that users, investors, and team members can manage their profiles and access their past idea reports.")

    # ==========================================
    # SECTION 3: PROBLEM DESCRIPTION
    # ==========================================
    add_heading_styled(doc, "3. Problem Description", level=1)
    add_body_p(doc, "Aspiring entrepreneurs and early-stage startup founders face several critical hurdles:")

    add_bullet_item(doc, "Subjective & Misleading Feedback", 
        "Founders usually validate their business concepts by asking acquaintances, leading to confirmation bias and false confidence. This results in heavy personal financial losses.")

    add_bullet_item(doc, "Lack of Local Market Knowledge", 
        "Global business tools only understand Western markets. They do not account for Pakistani market realities, such as Cash-on-Delivery payment habits, local transport constraints, and consumer price sensitivities.")

    add_bullet_item(doc, "Investor Discovery Bottlenecks", 
        "New founders do not know where or how to contact angel investors. Conversely, investors receive disorganized, text-heavy pitch decks and have no quick way to verify business viability.")

    add_bullet_item(doc, "Co-Founder and Skill Mismatch", 
        "Startups frequently fail because the founder lacks a technical partner or marketing specialist. Finding trustworthy team members with complementary skills is difficult and informal.")

    add_bullet_item(doc, "Lack of Financial Sensitivity Planning", 
        "Many startups run out of money unexpectedly because founders do not understand their monthly burn rate or how sudden expenses affect their runway.")

    # ==========================================
    # SECTION 4: PROPOSED SOLUTION
    # ==========================================
    add_heading_styled(doc, "4. Proposed Solution (Solution Scenario)", level=1)
    add_body_p(doc, 
        "StartupOracle offers an all-in-one web-based ecosystem that guides a business idea from concept to launch:")

    add_subheading_styled(doc, "Scenario 1: Entrepreneur Idea Validation")
    add_body_p(doc, 
        "An entrepreneur registers an account and navigates to the Analysis page. They enter their idea: 'An on-demand mobile repair service for students in Rawalakot with a budget of 3 lakh PKR'. The system extracts the sector (Services/Tech), location, and budget. It runs AI algorithms against historical startup patterns and instantly outputs a report: Feasibility Score (83%), Breakeven Horizon (10 months), Year-1 Sales (PKR 1.8M), potential risks, competitors, and an auto-generated project logo. The report is saved to their database history.")

    add_subheading_styled(doc, "Scenario 2: Financial Runway Stress Testing")
    add_body_p(doc, 
        "The founder opens the Simulation page. Using intuitive sliders, they test what happens if marketing expenses increase or if sales are delayed by 3 months. The graph visually displays the cash runway over 12 to 36 months, showing whether the business stays solvent or needs outside funding.")

    add_subheading_styled(doc, "Scenario 3: Investor & Talent Matchmaking")
    add_body_p(doc, 
        "Because the founder's idea scored above 75%, it automatically triggers a high-potential notification in the Investor Portal. Registered investors can view the clean startup summary card and receive meeting requests. Simultaneously, in the Team Portal, technical specialists (such as Full-Stack React developers) view open ventures and connect with matching founders.")

    # ==========================================
    # SECTION 5: METHODOLOGY
    # ==========================================
    add_heading_styled(doc, "5. Methodology", level=1)
    add_body_p(doc, 
        "We are following the Agile Software Development Life Cycle (SDLC) model, divided into structured iterative sprints:")

    add_bullet_item(doc, "Requirement Analysis & Domain Research", 
        "Interviewing startup founders, studying common failure factors, and designing database models.")

    add_bullet_item(doc, "Dataset Curation & Preprocessing", 
        "Compiling and cleaning real-world startup case studies from Pakistani ecosystems into structured relational tables.")

    add_bullet_item(doc, "Algorithm Formulation & Backend Development", 
        "Writing Python FastAPI services for natural language pitch processing, deterministic financial formulas, and scoring logic.")

    add_bullet_item(doc, "Frontend User Interface Engineering", 
        "Building responsive web interfaces in Next.js (React) with clean glassmorphic styling, intuitive forms, and dark/light modes.")

    add_bullet_item(doc, "Database Persistence & Integration", 
        "Connecting PostgreSQL database tables in Supabase with strict Row-Level Security, foreign keys, and UUID validation.")

    add_bullet_item(doc, "Testing, Verification & Deployment", 
        "Performing unit tests, API integration tests, and user acceptance testing across desktop and mobile browsers.")

    # ==========================================
    # SECTION 6: DATASET DETAILS
    # ==========================================
    add_heading_styled(doc, "6. Dataset Details", level=1)
    add_body_p(doc, 
        "To train, calibrate, and validate the StartupOracle feasibility and risk prediction engine, we compiled a specialized local venture dataset named 'pakistan_startup_dataset.csv'. The dataset contains real-world and verified historical records of Pakistani startups across all major business sectors.")

    add_subheading_styled(doc, "6.1 Dataset Structure and Size:")
    add_bullet_item(doc, "Total Sample Size", "500 validated startup records across diverse urban and regional centers of Pakistan.")
    add_bullet_item(doc, "Outcome Distribution", "271 Active/Operational startups, 124 Closed/Failed startups, and 105 Acquired startups.")
    add_bullet_item(doc, "Industry Sectors (11 Categories)", "Agritech (58), Edtech (57), Software (56), Enterprise Services (51), E-Commerce (47), Proptech (45), Fintech (42), Healthtech (41), Logistics (38), Food & Beverage (35), and Travel/Mobility (30).")
    add_bullet_item(doc, "Geographical Coverage", "Karachi, Lahore, Islamabad/Rawalpindi, Bahawalpur, Sialkot, Quetta, Multan, Peshawar, and AJK (Mirpur, Rawalakot).")

    add_subheading_styled(doc, "6.2 Key Attributes / Features in the Dataset:")
    add_bullet_item(doc, "id", "Unique record identifier (e.g., pk:1001).")
    add_bullet_item(doc, "name", "Commercial or operating brand name of the startup.")
    add_bullet_item(doc, "city & state_code", "Operational headquarters (e.g., Islamabad, IS; Lahore, PB; Karachi, SD).")
    add_bullet_item(doc, "category_code", "Industry classification (fintech, ecommerce, agritech, healthtech, etc.).")
    add_bullet_item(doc, "founded_at", "Year and date of establishment.")
    add_bullet_item(doc, "funding_total_usd", "Total external capital raised in USD (ranging from 0 for bootstrapped to multi-millions).")
    add_bullet_item(doc, "funding_rounds", "Total rounds of funding secured.")
    add_bullet_item(doc, "status", "Current real-world status: 'active', 'closed', or 'acquired'.")
    add_bullet_item(doc, "labels", "Binary target variable (1 for viable/survived, 0 for failed/closed).")
    add_bullet_item(doc, "primary_reason", "Detailed qualitative post-mortem explaining success or failure (e.g., product-market fit, unit economics, regulatory issues).")
    add_bullet_item(doc, "is_bootstrap", "Indicator of whether the venture was self-funded (1) or venture-funded (0).")

    add_body_p(doc, 
        "This dataset is stored in PostgreSQL and used by our ML algorithms and heuristic rule engines to benchmark incoming startup ideas against actual historical market performance.")

    # ==========================================
    # SECTION 7: PROJECT SCOPE
    # ==========================================
    add_heading_styled(doc, "7. Project Scope", level=1)
    add_body_p(doc, "The scope defines what is included in the project and what is left for future work:")

    add_subheading_styled(doc, "In-Scope (Features implemented):")
    add_bullet_item(doc, "User Authentication & Roles", "Secure registration, login, logout, and role selection (Entrepreneur, Investor, Team).")
    add_bullet_item(doc, "AI Idea Analysis", "Natural language pitch processing, feasibility scoring, breakeven, and Year-1 sales forecasting.")
    add_bullet_item(doc, "Branding Generator", "Auto-generating catchy project names and matching vector logos.")
    add_bullet_item(doc, "Financial Simulation", "Interactive 12-36 month runway graphs and burn rate calculators.")
    add_bullet_item(doc, "Investor Portal", "Directory of investors, 1-profile limit, edit/delete options, and deal notifications.")
    add_bullet_item(doc, "Team Portal", "Specialist skills directory, automated compatibility matching, and contact channels.")
    add_bullet_item(doc, "Idea History & Settings", "Saving past reports in the database and managing user profile information.")

    add_subheading_styled(doc, "Out-of-Scope (Future scope):")
    add_bullet_item(doc, "Online Money Escrow", "Direct monetary bank transfers or equity share sales inside the application.")
    add_bullet_item(doc, "Native Mobile App", "Standalone Android/iOS app store releases (the web app is fully mobile responsive).")

    # ==========================================
    # SECTION 8: BRIEF FEASIBILITY STUDY
    # ==========================================
    add_heading_styled(doc, "8. Brief Feasibility Study", level=1)
    add_bullet_item(doc, "Technical Feasibility", 
        "The project is built with reliable modern open-source technologies: Python (FastAPI), React/Next.js, and Supabase PostgreSQL. The algorithms run smoothly on everyday personal computers with zero costly GPU requirements.")
    add_bullet_item(doc, "Operational Feasibility", 
        "The web interface is simple, modern, and requires no technical training. Students, founders, and investors can use it with ease.")
    add_bullet_item(doc, "Economic Feasibility", 
        "Development and hosting use free open-source tiers (Supabase, Vercel/Localhost). The cost of development is negligible while delivering immense practical value.")
    add_bullet_item(doc, "Legal & Ethical Feasibility", 
        "The system maintains strict privacy. Pitch ideas are stored securely in protected tables and never sold or shared without permission.")

    # ==========================================
    # SECTION 9: APPLICATION AREAS
    # ==========================================
    add_heading_styled(doc, "9. Solution Application Areas", level=1)
    add_bullet_item(doc, "University Final Year Projects", 
        "Graduating students can evaluate whether their FYP software can be transformed into a viable commercial business.")
    add_bullet_item(doc, "University Incubation Centers (BICs & ORIC)", 
        "Incubation managers can use the system as a pre-screening filter to rank incoming startup cohort applications.")
    add_bullet_item(doc, "Individual & First-Time Founders", 
        "Aspiring entrepreneurs can test their business models before risking their savings.")
    add_bullet_item(doc, "Angel Investors & Startup Mentors", 
        "Investors can discover screened, high-potential startups and connect with founders.")

    # ==========================================
    # SECTION 10: FUNCTIONAL REQUIREMENTS
    # ==========================================
    add_heading_styled(doc, "10. Functional Requirements", level=1)
    add_body_p(doc, 
        "To ensure complete clarity and coverage across all system actors, the functional requirements are structured below by role (User / Entrepreneur, Investor, Team Member, and Admin / Core System):")

    add_subheading_styled(doc, "10.1 User / Entrepreneur Module:")
    add_bullet_item(doc, "FR-01: User Registration", "The system shall allow new users to register by providing an email and password.")
    add_bullet_item(doc, "FR-02: User Login & Authentication", "The system shall securely authenticate registered users and issue session tokens.")
    add_bullet_item(doc, "FR-03: User Profile Management", "Users shall be able to update their name, avatar, bio, and contact information.")
    add_bullet_item(doc, "FR-04: Business Idea Pitch Submission", "The system shall provide an intuitive text input interface for entering business ideas, target city, and budget.")
    add_bullet_item(doc, "FR-05: AI Feasibility & Success Score Calculation", "The system shall calculate and display a Feasibility Score (0-100%) and Launch Readiness index.")
    add_bullet_item(doc, "FR-06: Financial & Breakeven Estimation", "The system shall estimate expected Year-1 Sales (PKR), market size (TAM/SOM), and Breakeven months.")
    add_bullet_item(doc, "FR-07: Automated Project Branding & Logo Generation", "The system shall generate a catchy project name and display a tailored vector logo matching the sector.")
    add_bullet_item(doc, "FR-08: Report History & Persistence", "The system shall save generated reports to the database and allow users to view their history under 'My Analyzed Ideas'.")
    add_bullet_item(doc, "FR-09: Financial Runway Simulation", "Users shall be able to adjust monthly revenue and burn rate sliders to model cash runway across 12-36 months.")
    add_bullet_item(doc, "FR-10: Contact Investors", "Users shall be able to transmit structured meeting requests and pitch messages to listed angel investors.")

    add_subheading_styled(doc, "10.2 Investor Module:")
    add_bullet_item(doc, "FR-11: Investor Registration & Profile Creation", "Investors shall be able to register their firm name, investor lead name, check size, and preferred sectors.")
    add_bullet_item(doc, "FR-12: One-Profile Constraint Enforcement", "The system shall enforce a strict one-profile limit per investor account, hiding duplicate registration options.")
    add_bullet_item(doc, "FR-13: Manage Investor Profile (Edit / Delete)", "Investors shall be able to update their investment details or delete their profile from the directory.")
    add_bullet_item(doc, "FR-14: High-Viability Deal Alerts", "The system shall automatically notify investors whenever an analyzed startup scores 75% or higher.")
    add_bullet_item(doc, "FR-15: Expandable Dossier View", "Investors shall be able to click on compact venture cards to expand full financial breakdowns and founder profiles.")
    add_bullet_item(doc, "FR-16: Receive Meeting Requests", "Investors shall be able to view and manage incoming meeting and pitch requests from founders.")

    add_subheading_styled(doc, "10.3 Team Member / Specialist Module:")
    add_bullet_item(doc, "FR-17: Talent Profile Registration", "Specialists (developers, designers, marketers) shall register their skills, experience level, and availability.")
    add_bullet_item(doc, "FR-18: One-Profile Constraint Enforcement", "The system shall enforce a strict one-profile limit per specialist, preventing duplicate cards.")
    add_bullet_item(doc, "FR-19: Manage Talent Profile (Edit / Delete)", "Team members shall be able to edit their skill tags or delete their profile from the directory.")
    add_bullet_item(doc, "FR-20: Automated Compatibility Match Badges", "The system shall automatically calculate compatibility scores (up to 95%) between a member's skills and active startup ideas.")
    add_bullet_item(doc, "FR-21: Talent Search & Skill Filtering", "Users shall be able to search and filter talent by specific skills (e.g., React, Python, UI Design).")

    add_subheading_styled(doc, "10.4 Admin & Core System Management:")
    add_bullet_item(doc, "FR-22: Role-Based Dashboard Routing", "The system shall automatically route authenticated users to their corresponding dashboard upon login.")
    add_bullet_item(doc, "FR-23: Startup Knowledge Base Management", "The system shall maintain and query the repository of 500 validated Pakistani startup case studies.")
    add_bullet_item(doc, "FR-24: LinkedIn-Style Sidebar Navigation", "The system shall display user avatar, full name, and role status in a prominent top-left sidebar drawer.")
    add_bullet_item(doc, "FR-25: Instant Logout & Session Clearing", "The system shall immediately clear session tokens and redirect to the login page upon sign-out.")

    # ==========================================
    # SECTION 11: NON-FUNCTIONAL REQUIREMENTS
    # ==========================================
    add_heading_styled(doc, "11. Non-Functional Requirements", level=1)
    
    nfrs = [
        ("Performance & Response Time", "Idea feasibility calculation and financial reports must be generated and rendered in under 3.5 seconds."),
        ("Reliability & Availability", "The system must operate continuously with graceful error handling so that invalid inputs do not crash the application."),
        ("Scalability", "The decoupled architecture (FastAPI backend + Next.js frontend) shall support concurrent user requests and database scaling."),
        ("Security & Privacy", "User passwords must be securely hashed using SHA-256; sensitive idea descriptions and contact data must be protected using database Row-Level Security."),
        ("Usability & Clean Design", "The user interface must be clean, modern, intuitive, and easy to use without requiring any training or manual."),
        ("Cross-Browser Compatibility", "The application must function seamlessly across all modern browsers (Google Chrome, Microsoft Edge, Firefox, Safari) and adapt to mobile and desktop screens.")
    ]
    for title, desc in nfrs:
        add_bullet_item(doc, title, desc)

    # ==========================================
    # SECTION 12: TOOLS / TECHNOLOGY
    # ==========================================
    add_heading_styled(doc, "12. Tools / Technology", level=1)
    
    add_subheading_styled(doc, "12.1 Hardware Requirements:")
    add_bullet_item(doc, "Personal Computer / Laptop", "Intel Core i3 / Core i5 or AMD Ryzen equivalent.")
    add_bullet_item(doc, "RAM", "4 GB RAM minimum (8 GB recommended).")
    add_bullet_item(doc, "Storage", "20 GB available SSD/HDD storage space.")
    add_bullet_item(doc, "Network", "Standard internet connection for database and API requests.")

    add_subheading_styled(doc, "12.2 Software Stack:")
    add_bullet_item(doc, "Operating System", "Windows 10 / 11 or Linux (Ubuntu).")
    add_bullet_item(doc, "Frontend Framework", "Next.js 14+ (React 19, TypeScript, Tailwind CSS, Lucide Icons).")
    add_bullet_item(doc, "Backend Framework", "FastAPI (Python 3.11, Uvicorn ASGI Server, Pydantic).")
    add_bullet_item(doc, "Database Management", "PostgreSQL (managed via Supabase with Row-Level Security).")
    add_bullet_item(doc, "Development Tools", "Visual Studio Code, Git, GitHub, Google Chrome, Postman.")

    # ==========================================
    # SECTION 13: EXPERTISE OF THE TEAM
    # ==========================================
    add_heading_styled(doc, "13. Expertise of the Team", level=1)
    add_body_p(doc, 
        "Our team has completed core departmental courses including Software Engineering (SE), Web Development, Database Management Systems (DBMS), and Artificial Intelligence (AI). We have strong hands-on experience in building full-stack web applications with Python and modern JavaScript frameworks. We have already developed and tested the core features of StartupOracle, and we are confident that we will successfully complete and defend this final project before the deadline.")

    # ==========================================
    # SECTION 14: MILESTONES
    # ==========================================
    add_heading_styled(doc, "14. Milestones", level=1)
    add_body_p(doc, "Table 1: Tentative schedule of different milestones (2026 Academic Calendar)")

    milestones_data = [
        ("Literature review / Proposal Defense", "08", "", "", "", "", "", "", ""),
        ("Data Collection & Dataset Curation", "10", "30", "", "", "", "", "", ""),
        ("Backend & Algorithm Implementation", "", "", "25", "------", "------", "", "", ""),
        ("Frontend & Portal Development", "", "", "", "", "------", "------", "17", ""),
        ("Result Compilation and Final Report Writing", "", "", "", "", "", "", "---17---", "---29---")
    ]

    tbl_m = doc.add_table(rows=len(milestones_data) + 1, cols=9)
    tbl_m.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_m.autofit = False

    w_m = [Inches(2.5)] + [Inches(0.48)] * 8
    for row in tbl_m.rows:
        for idx, w in enumerate(w_m):
            row.cells[idx].width = w

    headers_m = ["Timeline", "April", "May", "June", "July", "August", "September", "October", "November"]
    for idx, heading in enumerate(headers_m):
        c = tbl_m.rows[0].cells[idx]
        c.text = heading
        set_cell_background(c, "E2E8F0")
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        for r in p.runs:
            r.font.name = 'Times New Roman'
            r.bold = True
            r.font.size = Pt(11)
            r.font.color.rgb = RGBColor(0, 0, 0)

    for i, row_vals in enumerate(milestones_data):
        row = tbl_m.rows[i + 1]
        for col_idx, val in enumerate(row_vals):
            c = row.cells[col_idx]
            c.text = val
            p = c.paragraphs[0]
            if col_idx > 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for r in p.runs:
                r.font.name = 'Times New Roman'
                r.font.size = Pt(11)
                r.font.color.rgb = RGBColor(0, 0, 0)
                if col_idx == 0:
                    r.bold = True

    # ==========================================
    # REFERENCES
    # ==========================================
    add_heading_styled(doc, "References", level=1)
    
    refs = [
        "1. Ries, E. (2011). The Lean Startup: How Today's Entrepreneurs Use Continuous Innovation to Create Radically Successful Businesses. Crown Publishing Group.",
        "2. Blank, S. (2020). The Four Steps to the Epiphany: Successful Strategies for Products that Win. K&S Ranch.",
        "3. Osterwalder, A., & Pigneur, Y. (2010). Business Model Generation: A Handbook for Visionaries, Game Changers, and Challengers. John Wiley & Sons.",
        "4. Vaswani, A., et al. (2017). 'Attention is All You Need.' Conference on Neural Information Processing Systems (NeurIPS).",
        "5. State Bank of Pakistan (SBP). (2023). Report on Small and Medium Enterprises (SMEs) and Startups in Pakistan.",
        "6. FastAPI Documentation. (2024). High-Performance Python Web Framework. Available at: https://fastapi.tiangolo.com/",
        "7. Next.js Documentation. (2024). The React Framework for the Web. Available at: https://nextjs.org/docs",
        "8. Supabase Documentation. (2024). Open Source Firebase Alternative and PostgreSQL Database. Available at: https://supabase.com/docs"
    ]
    for r in refs:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(4)
        run = p.add_run(r)
        run.font.name = 'Times New Roman'
        run.font.size = Pt(12)
        run.font.color.rgb = RGBColor(0, 0, 0)

    # ==========================================
    # SIGNATURES
    # ==========================================
    add_heading_styled(doc, "Signatures:", level=1)

    sig_faculty = [
        "Dr. Sofia Kanwal",
        "Dr. Muhammad Kashif Khattak",
        "Dr. Shamaila Hayat",
        "Dr. Adnan Ahmad Rafiq",
        "Dr. Lubna Zafar",
        "Ms. Kanwal Mahmud",
        "Ms. Anam Naseer",
        "Ms. Fakhra Nazar",
        "Mr. Faheem Yaqoob",
        "Mr. Imran Farooq",
        "Dr. Irfan Javed"
    ]

    tbl_sig = doc.add_table(rows=len(sig_faculty), cols=2)
    tbl_sig.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_sig.autofit = False
    for row in tbl_sig.rows:
        row.cells[0].width = Inches(3.2)
        row.cells[1].width = Inches(3.2)

    for i, name in enumerate(sig_faculty):
        row = tbl_sig.rows[i]
        c0, c1 = row.cells[0], row.cells[1]
        c0.text = name
        c1.text = "_____________________________"
        for r in c0.paragraphs[0].runs:
            r.font.name = 'Times New Roman'
            r.font.size = Pt(12)
            r.bold = True
            r.font.color.rgb = RGBColor(0, 0, 0)
        c1.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.RIGHT
        for r in c1.paragraphs[0].runs:
            r.font.name = 'Times New Roman'
            r.font.size = Pt(12)
            r.font.color.rgb = RGBColor(0, 0, 0)

    # Save document
    out_dir = r"C:\startup-oracle\documentation"
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "StartupOracle_FYP_Proposal_Report.docx")
    doc.save(out_path)
    print(f"SUCCESS: Comprehensive proposal saved to: {out_path}")

if __name__ == "__main__":
    build_proposal_document()
