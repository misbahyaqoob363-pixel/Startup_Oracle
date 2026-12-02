import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import AppSidebar from "@/components/AppSidebar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "StartupOracle | AI Strategic Decision & Feasibility Platform",
  description: "AI-powered strategic decision simulator, feasibility analyzer, and investor matchmaking for startups",
};

const themeInit = `(function(){try{var t=localStorage.getItem('so-theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`h-full antialiased ${inter.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="min-h-full flex flex-col font-sans relative overflow-x-hidden" style={{ background: "var(--page-bg)", color: "var(--text)" }}>
        {/* Soft Procedural Floating Clouds Background Layer */}
        <div className="cloud-container">
          <div className="cloud-bubble cloud-1" />
          <div className="cloud-bubble cloud-2" />
          <div className="cloud-bubble cloud-3" />
          <div className="cloud-bubble cloud-4" />
        </div>

        {/* Application Content with Responsive Sidebar Shell */}
        <div className="relative z-10 flex-1 flex flex-col lg:flex-row min-h-screen">
          <AuthProvider>
            <Suspense fallback={null}>
              <AppSidebar />
            </Suspense>
            <div id="main-content-canvas" className="flex-1 flex flex-col min-w-0 lg:pl-64 transition-all duration-300 w-full items-center">
              {children}
            </div>
          </AuthProvider>
        </div>
      </body>
    </html>
  );
}
