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
        : "text-gray-300 hover:bg-gray-800/70 hover:text-white"
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-gray-800/80 bg-gray-950/85 backdrop-blur-xl">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 md:px-8">
        <button
          type="button"
          onClick={() => goTo("/")}
          className="group flex items-center gap-2 cursor-pointer"
          aria-label="Go to home"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-900/30 ring-1 ring-blue-400/30">
            <span className="text-sm font-bold tracking-tight">P</span>
          </span>
          <span className="text-base font-semibold tracking-tight text-white">
            PlacementPrep <span className="text-blue-400">AI</span>
          </span>
        </button>

        <div className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => (
            <button
              key={link.path}
              type="button"
              onClick={() => goTo(link.path)}
              aria-current={isActive(link.path) ? "page" : undefined}
              className={linkClass(link.path)}
            >
              {link.label}
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-3 lg:flex">
          {!isLoaded ? (
            <div className="h-9 w-24 animate-pulse rounded-lg bg-gray-800" aria-hidden="true" />
          ) : isSignedIn ? (
            <div className="flex items-center gap-3">
              <UserButton
                appearance={{
                  elements: {
                    avatarBox:
                      "h-9 w-9 ring-2 ring-gray-700 hover:ring-blue-500 transition",
                  },
                }}
              />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <SignInButton mode="modal">
                <button className="px-4 py-2 text-sm font-medium text-gray-200 hover:text-white transition cursor-pointer">
                  Log in
                </button>
              </SignInButton>
              <SignUpButton mode="modal">
                <button className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer shadow-sm shadow-blue-900/30">
                  Sign up
                </button>
              </SignUpButton>
            </div>
          )}
        </div>

        <button
          type="button"
          className="lg:hidden inline-flex items-center justify-center rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-gray-200 hover:bg-gray-800 transition cursor-pointer"
          onClick={() => setMenuOpen((p) => !p)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
        >
          <span className="text-sm font-medium">{menuOpen ? "Close" : "Menu"}</span>
        </button>
      </nav>

      {menuOpen && (
        <div id="mobile-nav" className="border-t border-gray-800 bg-gray-950/98 px-4 py-4 lg:hidden">
          <div className="mx-auto flex max-w-7xl flex-col gap-1">
            {navLinks.map((link) => (
              <button
                key={link.path}
                type="button"
                onClick={() => goTo(link.path)}
                aria-current={isActive(link.path) ? "page" : undefined}
                className={`text-left ${linkClass(link.path)}`}
              >
                {link.label}
              </button>
            ))}

            <div className="mt-3 border-t border-gray-800 pt-3">
              {!isLoaded ? (
                <div className="h-10 w-full animate-pulse rounded-lg bg-gray-800" />
              ) : isSignedIn ? (
                <div className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-2">
                  <span className="text-sm text-gray-300">Account</span>
                  <UserButton
                    appearance={{
                      elements: {
                        avatarBox:
                          "h-9 w-9 ring-2 ring-gray-700 hover:ring-blue-500 transition",
                      },
                    }}
                  />
                </div>
              ) : (
                <div className="flex gap-2">
                  <SignInButton mode="modal">
                    <button className="flex-1 rounded-lg border border-gray-700 px-4 py-2.5 text-sm font-medium text-gray-200 hover:bg-gray-800 transition cursor-pointer">
                      Log in
                    </button>
                  </SignInButton>
                  <SignUpButton mode="modal">
                    <button className="flex-1 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer">
                      Sign up
                    </button>
                  </SignUpButton>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
