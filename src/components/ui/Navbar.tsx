"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  SignInButton,
  SignUpButton,
  UserButton,
  useUser,
} from "@clerk/nextjs";

const navLinks = [
  { label: "Interview", path: "/interview/start" },
  { label: "Resume", path: "/resume" },
  { label: "JD Matches", path: "/history" },
  { label: "Roadmap", path: "/roadmap" },
  { label: "Mentor", path: "/mentor" },
  { label: "Cover Letter", path: "/cover-letter" },
  { label: "Dashboard", path: "/interview/dashboard" },
  { label: "Past Interviews", path: "/interview/history" },
];

export default function Navbar() {
  const { isSignedIn, isLoaded } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const goTo = (path: string) => {
    router.push(path);
    setMenuOpen(false);
  };

  const isActive = (path: string) => {
    if (path === "/") return pathname === "/";
    return pathname === path || pathname.startsWith(path + "/");
  };

  const linkClass = (path: string) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition cursor-pointer ${
      isActive(path)
        ? "bg-blue-600/15 text-blue-300"
        : "text-gray-300 hover:bg-gray-800 hover:text-white"
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-gray-800/80 bg-gray-950/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Logo */}
        <button
          onClick={() => goTo("/")}
          className="group flex items-center gap-2 cursor-pointer"
          aria-label="Go to home"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/20 border border-blue-500/40 text-blue-300 text-sm font-bold shadow-sm shadow-blue-900/30">
            P
          </span>
          <div className="leading-tight text-left">
            <div className="text-sm sm:text-base font-semibold text-white tracking-tight">
              PlacementPrep <span className="text-blue-400">AI</span>
            </div>
            <div className="hidden sm:block text-[11px] text-gray-500">
              Practice. Improve. Get hired.
            </div>
          </div>
        </button>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-1">
          {navLinks.map((link) =>
            isSignedIn ? (
              <button
                key={link.path}
                onClick={() => goTo(link.path)}
                className={linkClass(link.path)}
              >
                {link.label}
              </button>
            ) : (
              <SignInButton key={link.path} mode="modal">
                <button className={linkClass(link.path)}>{link.label}</button>
              </SignInButton>
            )
          )}
        </nav>

        {/* Desktop auth */}
        <div className="hidden lg:flex items-center gap-3">
          {!isLoaded ? (
            <div className="h-9 w-20 rounded-lg bg-gray-800 animate-pulse" />
          ) : !isSignedIn ? (
            <>
              <SignInButton mode="modal">
                <button className="px-4 py-2 text-sm font-medium text-gray-200 hover:text-white transition cursor-pointer">
                  Sign in
                </button>
              </SignInButton>
              <SignUpButton mode="modal">
                <button className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer shadow-sm shadow-blue-900/30">
                  Get started
                </button>
              </SignUpButton>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <span className="hidden xl:inline text-xs text-gray-500">
                Signed in
              </span>
              <UserButton />
            </div>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          className="lg:hidden inline-flex items-center justify-center rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-gray-200 hover:bg-gray-800 transition cursor-pointer"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
        >
          {menuOpen ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="lg:hidden border-t border-gray-800 bg-gray-950/98 px-4 py-4 sm:px-6">
          <nav className="flex flex-col gap-1">
            {navLinks.map((link) =>
              isSignedIn ? (
                <button
                  key={link.path}
                  onClick={() => goTo(link.path)}
                  className={`${linkClass(link.path)} text-left w-full`}
                >
                  {link.label}
                </button>
              ) : (
                <SignInButton key={link.path} mode="modal">
                  <button
                    onClick={() => setMenuOpen(false)}
                    className={`${linkClass(link.path)} text-left w-full`}
                  >
                    {link.label}
                  </button>
                </SignInButton>
              )
            )}
          </nav>

          <div className="mt-4 border-t border-gray-800 pt-4">
            {!isLoaded ? (
              <div className="h-10 w-28 rounded-lg bg-gray-800 animate-pulse" />
            ) : !isSignedIn ? (
              <div className="flex gap-3">
                <SignInButton mode="modal">
                  <button
                    onClick={() => setMenuOpen(false)}
                    className="flex-1 rounded-lg border border-gray-700 px-4 py-2.5 text-sm font-medium text-gray-200 hover:bg-gray-800 transition cursor-pointer"
                  >
                    Sign in
                  </button>
                </SignInButton>
                <SignUpButton mode="modal">
                  <button
                    onClick={() => setMenuOpen(false)}
                    className="flex-1 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
                  >
                    Get started
                  </button>
                </SignUpButton>
              </div>
            ) : (
              <div className="flex items-center gap-3 px-1">
                <UserButton />
                <span className="text-sm text-gray-400">Your account</span>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
